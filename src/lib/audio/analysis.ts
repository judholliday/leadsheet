/**
 * Chord, beat, meter and key detection from raw audio samples.
 *
 * Pipeline:
 *   1. Onset envelope (spectral flux)          -> tempo + beat times (dynamic-programming tracker)
 *   2. Semitone spectrum -> chroma per frame   -> chroma per beat
 *   3. Harmonic change + accents per beat      -> beats per bar and first downbeat
 *   4. Chord templates + Viterbi smoothing     -> one chord label per beat
 *   5. Key profiles                            -> key estimate
 *
 * Everything here is plain TypeScript with no browser APIs, so it runs in a
 * Web Worker and in unit tests alike.
 */
import { stft } from './fft';

export const ANALYSIS_SAMPLE_RATE = 22050;

export const PITCH_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const PITCH_NAMES_FLAT = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** Major key signatures as offered in the app's key selector, by tonic pitch class. */
export const KEY_SIGNATURE_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

export type ChordQuality = 'maj' | 'min' | '7' | 'maj7' | 'm7';

const QUALITY_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
};

const QUALITY_SUFFIX: Record<ChordQuality, string> = {
  maj: '',
  min: 'm',
  '7': '7',
  maj7: 'maj7',
  m7: 'm7',
};

/** Seventh chords explain triads too well; make them earn it. */
const QUALITY_PENALTY: Record<ChordQuality, number> = {
  maj: 0,
  min: 0,
  '7': 0.03,
  maj7: 0.03,
  m7: 0.03,
};

export interface BeatChord {
  /** -1 for "no chord" */
  root: number;
  quality: ChordQuality | null;
  /** How well the chosen chord matches the audio at this beat, roughly 0..1. */
  confidence: number;
}

export interface KeyEstimate {
  tonic: number;
  mode: 'major' | 'minor';
  /** The major key signature to display (relative major for minor keys). */
  signature: string;
  confidence: number;
}

export interface MeterEstimate {
  beatsPerBar: number;
  /** Index into beatTimes of the first downbeat. */
  downbeatIndex: number;
  confidence: number;
}

export interface BeatFeatures {
  /** 12-dim chroma per beat. */
  chroma: number[][];
  /** Onset strength at each beat. */
  accent: number[];
  /** Loudness per beat (relative). */
  energy: number[];
}

export interface AnalysisResult {
  duration: number;
  tempo: number;
  beatTimes: number[];
  meter: MeterEstimate;
  key: KeyEstimate;
  beatChords: BeatChord[];
  features: BeatFeatures;
  frames: FrameFeatures;
}

// ---------------------------------------------------------------------------
// Small helpers

function mean(a: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return a.length ? s / a.length : 0;
}

function std(a: ArrayLike<number>, m = mean(a)): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - m) ** 2;
  return a.length ? Math.sqrt(s / a.length) : 0;
}

function median(a: number[]): number {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

function zscore(a: number[]): number[] {
  const m = mean(a);
  const s = std(a, m) || 1;
  return a.map((v) => (v - m) / s);
}

function pearson(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const ma = mean(a);
  const mb = mean(b);
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  const den = Math.sqrt(da * db);
  return den > 1e-12 ? num / den : 0;
}

// ---------------------------------------------------------------------------
// 1. Onset envelope, tempo and beats

const ONSET_FFT = 1024;
const ONSET_HOP = 512;

function onsetEnvelope(samples: Float32Array): { env: Float64Array; rms: Float64Array } {
  const frames = stft(samples, ONSET_FFT, ONSET_HOP);
  const nBins = frames[0].length;
  const env = new Float64Array(frames.length);
  const rms = new Float64Array(frames.length);
  let prev = new Float64Array(nBins);
  for (let f = 0; f < frames.length; f++) {
    const cur = new Float64Array(nBins);
    let flux = 0;
    let energy = 0;
    for (let k = 1; k < nBins; k++) {
      const m = frames[f][k];
      energy += m * m;
      cur[k] = Math.log1p(1000 * m);
      const d = cur[k] - prev[k];
      if (d > 0) flux += d;
    }
    env[f] = flux;
    rms[f] = Math.sqrt(energy);
    prev = cur;
  }
  // Remove slow trend (local mean over ~1s) and keep the positive part.
  const win = 43;
  const out = new Float64Array(env.length);
  let acc = 0;
  const q: number[] = [];
  for (let i = 0; i < env.length; i++) {
    q.push(env[i]);
    acc += env[i];
    if (q.length > win) acc -= q.shift()!;
    const local = acc / q.length;
    out[i] = Math.max(0, env[i] - local);
  }
  const s = std(out) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= s;
  return { env: out, rms };
}

function estimateTempo(rawEnv: Float64Array, frameRate: number): number {
  const minLag = Math.floor((frameRate * 60) / 210);
  const maxLag = Math.ceil((frameRate * 60) / 45);
  // Smooth first: onset peaks are 1-2 frames wide and the beat period is rarely
  // a whole number of frames, so unsmoothed peaks drift apart at integer lags.
  const n = rawEnv.length;
  const env = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    let wsum = 0;
    for (let j = -4; j <= 4; j++) {
      if (i + j < 0 || i + j >= n) continue;
      const w = Math.exp(-0.5 * (j / 1.5) ** 2);
      s += rawEnv[i + j] * w;
      wsum += w;
    }
    env[i] = s / wsum;
  }
  const m = mean(env);
  const ac = new Float64Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += (env[i] - m) * (env[i + lag] - m);
    ac[lag] = s / (n - lag);
  }
  let bestLag = minLag;
  let best = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * frameRate) / lag;
    // Prior: tempos near 110 BPM are most common.
    const w = Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.9) ** 2);
    // Reward lags whose double is also periodic (bar-level structure).
    const lag2 = lag * 2 <= maxLag + 1 ? ac[lag * 2] : 0;
    const score = w * (ac[lag] + 0.25 * Math.max(0, lag2));
    if (score > best) {
      best = score;
      bestLag = lag;
    }
  }
  // Parabolic refinement.
  const a = ac[bestLag - 1];
  const b = ac[bestLag];
  const c = ac[bestLag + 1];
  const denom = a - 2 * b + c;
  const shift = Math.abs(denom) > 1e-12 ? (0.5 * (a - c)) / denom : 0;
  const lag = bestLag + Math.max(-0.5, Math.min(0.5, shift));
  return (60 * frameRate) / lag;
}

function trackBeats(env: Float64Array, period: number, tightness = 100): number[] {
  const n = env.length;
  // Light smoothing of the onset envelope.
  const local = new Float64Array(n);
  const radius = Math.max(1, Math.round(period / 16));
  for (let i = 0; i < n; i++) {
    let s = 0;
    let wsum = 0;
    for (let j = -radius; j <= radius; j++) {
      const k = i + j;
      if (k < 0 || k >= n) continue;
      const w = Math.exp(-0.5 * (j / (radius / 2 + 0.5)) ** 2);
      s += env[k] * w;
      wsum += w;
    }
    local[i] = s / wsum;
  }
  const cum = new Float64Array(n);
  const back = new Int32Array(n).fill(-1);
  const lo = Math.round(period / 2);
  const hi = Math.round(period * 2);
  for (let t = 0; t < n; t++) {
    let best = -Infinity;
    let bestP = -1;
    for (let p = t - hi; p <= t - lo; p++) {
      if (p < 0) continue;
      const score = cum[p] - tightness * Math.log((t - p) / period) ** 2;
      if (score > best) {
        best = score;
        bestP = p;
      }
    }
    if (bestP >= 0) {
      cum[t] = local[t] + best;
      back[t] = bestP;
    } else {
      cum[t] = local[t];
    }
  }
  // Last beat: the best-scoring frame within the final period.
  let t = n - 1;
  let best = -Infinity;
  for (let i = Math.max(0, n - Math.round(period)); i < n; i++) {
    if (cum[i] > best) {
      best = cum[i];
      t = i;
    }
  }
  const beats: number[] = [];
  while (t >= 0) {
    beats.push(t);
    t = back[t];
  }
  return beats.reverse();
}

/** Least-squares slope of beat time vs beat number, robust to frame rounding. */
function averageBeatInterval(beatTimes: number[]): number {
  const n = beatTimes.length;
  const xm = (n - 1) / 2;
  const ym = mean(beatTimes);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (i - xm) * (beatTimes[i] - ym);
    den += (i - xm) ** 2;
  }
  return num / den;
}

// ---------------------------------------------------------------------------
// 2. Chroma

const CHROMA_FFT = 8192;
const CHROMA_HOP = 2048;
const MIDI_LO = 40; // E2
const MIDI_HI = 96; // C7
const CHROMA_GAIN = 20;

function chromagram(samples: Float32Array, sampleRate: number): { chroma: Float64Array[]; times: number[] } {
  const frames = stft(samples, CHROMA_FFT, CHROMA_HOP);
  const nBins = frames[0].length;
  const binHz = sampleRate / CHROMA_FFT;
  // Map each FFT bin to a semitone (or skip it).
  const binMidi = new Int32Array(nBins).fill(-1);
  for (let k = 1; k < nBins; k++) {
    const f = k * binHz;
    const midi = Math.round(69 + 12 * Math.log2(f / 440));
    if (midi >= MIDI_LO && midi <= MIDI_HI) binMidi[k] = midi;
  }
  let globalMax = 1e-9;
  const semis: Float64Array[] = frames.map((frame) => {
    const s = new Float64Array(MIDI_HI + 1);
    // Only spectral peaks count: this keeps noise and window leakage out.
    let frameMax = 0;
    for (let k = 1; k < nBins; k++) if (binMidi[k] >= 0 && frame[k] > frameMax) frameMax = frame[k];
    const mags: number[] = [];
    for (let k = 1; k < nBins; k += 4) if (binMidi[k] >= 0) mags.push(frame[k]);
    const floor = Math.max(frameMax * 0.02, 6 * median(mags));
    for (let k = 2; k < nBins - 1; k++) {
      const m = binMidi[k];
      const v = frame[k];
      if (m >= 0 && v > floor && v >= frame[k - 1] && v > frame[k + 1]) s[m] += v * v;
    }
    for (let m = MIDI_LO; m <= MIDI_HI; m++) {
      s[m] = Math.sqrt(s[m]);
      if (s[m] > globalMax) globalMax = s[m];
    }
    return s;
  });
  const chroma = semis.map((s) => {
    const c = new Float64Array(12);
    for (let m = MIDI_LO; m <= MIDI_HI; m++) c[m % 12] += Math.log1p((CHROMA_GAIN * s[m]) / globalMax);
    return c;
  });
  const times = frames.map((_, i) => (i * CHROMA_HOP) / sampleRate);
  return { chroma, times };
}

function beatSyncChroma(
  chroma: Float64Array[],
  times: number[],
  beatTimes: number[],
  duration: number
): number[][] {
  const out: number[][] = [];
  const typical = beatTimes.length > 1 ? median(beatTimes.slice(1).map((t, i) => t - beatTimes[i])) : 0.5;
  let f = 0;
  for (let b = 0; b < beatTimes.length; b++) {
    const start = beatTimes[b];
    const end = b + 1 < beatTimes.length ? beatTimes[b + 1] : Math.min(duration, start + typical);
    const acc = new Array(12).fill(0);
    let count = 0;
    while (f < times.length && times[f] < start) f++;
    let g = f;
    while (g < times.length && times[g] < end) {
      for (let p = 0; p < 12; p++) acc[p] += chroma[g][p];
      count++;
      g++;
    }
    if (count === 0) {
      // Beat shorter than a chroma hop: use the nearest frame.
      const idx = Math.min(times.length - 1, Math.round(((start + end) / 2) / (times[1] - times[0] || 1)));
      for (let p = 0; p < 12; p++) acc[p] = chroma[idx][p];
      count = 1;
    }
    out.push(acc.map((v) => v / count));
  }
  return out;
}

// ---------------------------------------------------------------------------
// 3. Meter

export function estimateMeter(features: BeatFeatures, candidates: number[] = [3, 4]): MeterEstimate {
  const n = features.chroma.length;
  if (n < 8) return { beatsPerBar: candidates.includes(4) ? 4 : candidates[0], downbeatIndex: 0, confidence: 0 };
  const change = features.chroma.map((c, i) => (i === 0 ? 0 : 1 - pearson(features.chroma[i - 1], c)));
  const hz = zscore(change);
  const az = zscore(features.accent);
  const f = hz.map((v, i) => v + 0.5 * az[i]);

  const results = candidates.map((M) => {
    let bestPhase = 0;
    let bestContrast = -Infinity;
    for (let phase = 0; phase < M; phase++) {
      let on = 0;
      let onN = 0;
      let off = 0;
      let offN = 0;
      for (let i = 0; i < n; i++) {
        if ((((i - phase) % M) + M) % M === 0) {
          on += f[i];
          onN++;
        } else {
          off += f[i];
          offN++;
        }
      }
      const contrast = (onN ? on / onN : 0) - (offN ? off / offN : 0);
      if (contrast > bestContrast) {
        bestContrast = contrast;
        bestPhase = phase;
      }
    }
    return { M, phase: bestPhase, contrast: bestContrast };
  });
  // 4/4 is far more common: other meters must win clearly.
  const score = (r: { M: number; contrast: number }) => r.contrast * (r.M === 4 ? 1.15 : 1);
  results.sort((a, b) => score(b) - score(a));
  const [best, second] = results;
  const confidence = second
    ? Math.max(0, Math.min(1, (score(best) - score(second)) / (Math.abs(score(best)) + 1e-9)))
    : 1;
  return { beatsPerBar: best.M, downbeatIndex: best.phase, confidence };
}

/** Best downbeat position for a meter chosen by the user. */
export function meterFor(features: BeatFeatures, beatsPerBar: number): MeterEstimate {
  return estimateMeter(features, [beatsPerBar]);
}

// ---------------------------------------------------------------------------
// 4. Chords

interface ChordTemplate {
  root: number;
  quality: ChordQuality;
  vector: number[];
}

/** Harmonic series folded onto pitch classes: (semitone offset, weight). */
const HARMONICS: [number, number][] = [
  [0, 1],
  [12, 0.6],
  [19, 0.36],
  [24, 0.22],
  [28, 0.13],
  [31, 0.08],
  [34, 0.05],
];

function buildTemplates(): ChordTemplate[] {
  const templates: ChordTemplate[] = [];
  for (const quality of Object.keys(QUALITY_INTERVALS) as ChordQuality[]) {
    for (let root = 0; root < 12; root++) {
      const v = new Array(12).fill(0);
      for (const iv of QUALITY_INTERVALS[quality]) {
        for (const [off, w] of HARMONICS) v[(root + iv + off) % 12] += w;
      }
      templates.push({ root, quality, vector: v });
    }
  }
  return templates;
}

export const TEMPLATES = buildTemplates();
const NO_CHORD_SCORE = 0.25;

export function labelChords(features: BeatFeatures, meter: MeterEstimate): BeatChord[] {
  const n = features.chroma.length;
  if (n === 0) return [];
  const S = TEMPLATES.length + 1; // last state = no chord
  const quietThreshold = 0.08 * median(features.energy);

  const emission: Float64Array[] = features.chroma.map((c, i) => {
    const e = new Float64Array(S);
    const quiet = features.energy[i] < quietThreshold;
    for (let s = 0; s < TEMPLATES.length; s++) {
      const t = TEMPLATES[s];
      e[s] = quiet ? -1 : pearson(c, t.vector) - QUALITY_PENALTY[t.quality];
    }
    e[S - 1] = quiet ? 1 : NO_CHORD_SCORE;
    return e;
  });

  const M = meter.beatsPerBar;
  const switchCost = (i: number) => {
    const pos = (((i - meter.downbeatIndex) % M) + M) % M;
    if (pos === 0) return 0.12;
    if (M % 2 === 0 && pos === M / 2) return 0.2;
    return 0.55;
  };

  // Viterbi.
  let score = Float64Array.from(emission[0]);
  const back: Int32Array[] = [new Int32Array(S)];
  for (let i = 1; i < n; i++) {
    let bestPrev = 0;
    for (let s = 1; s < S; s++) if (score[s] > score[bestPrev]) bestPrev = s;
    const cost = switchCost(i);
    const next = new Float64Array(S);
    const bk = new Int32Array(S);
    for (let s = 0; s < S; s++) {
      const stay = score[s];
      const move = score[bestPrev] - cost;
      if (stay >= move) {
        next[s] = stay + emission[i][s];
        bk[s] = s;
      } else {
        next[s] = move + emission[i][s];
        bk[s] = bestPrev;
      }
    }
    score = next;
    back.push(bk);
  }
  let state = 0;
  for (let s = 1; s < S; s++) if (score[s] > score[state]) state = s;
  const path = new Array<number>(n);
  for (let i = n - 1; i >= 0; i--) {
    path[i] = state;
    state = back[i][state];
  }
  return path.map((s, i) => {
    if (s === S - 1) return { root: -1, quality: null, confidence: 0 };
    const t = TEMPLATES[s];
    return { root: t.root, quality: t.quality, confidence: Math.max(0, Math.min(1, emission[i][s])) };
  });
}

/** Spell a chord, using flats in flat keys and sharps otherwise. */
export function chordName(chord: BeatChord, keySignature: string): string | null {
  if (chord.root < 0 || !chord.quality) return null;
  const flatKeys = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'];
  const names = flatKeys.includes(keySignature) ? PITCH_NAMES_FLAT : PITCH_NAMES_SHARP;
  return names[chord.root] + QUALITY_SUFFIX[chord.quality];
}

// ---------------------------------------------------------------------------
// 5. Key

const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export function estimateKey(features: BeatFeatures, beatChords: BeatChord[] = [], startIndex = 0): KeyEstimate {
  const total = new Array(12).fill(0);
  features.chroma.forEach((c, i) => {
    const w = features.energy[i];
    for (let p = 0; p < 12; p++) total[p] += c[p] * w;
  });
  const scores: { tonic: number; mode: 'major' | 'minor'; r: number }[] = [];
  for (let tonic = 0; tonic < 12; tonic++) {
    const rot = (profile: number[]) => profile.map((_, p) => profile[(p - tonic + 12) % 12]);
    scores.push({ tonic, mode: 'major', r: pearson(total, rot(KK_MAJOR)) });
    scores.push({ tonic, mode: 'minor', r: pearson(total, rot(KK_MINOR)) });
  }
  // The detected chords say more than raw pitch profiles: score each key by
  // how many beats use chords from that key, how often its home chord comes
  // up, and whether the song starts/ends at home (or ends on V).
  const played = beatChords.slice(startIndex).filter((c) => c.root >= 0 && c.confidence > 0.5);
  const isMinorQ = (q: ChordQuality | null) => q === 'min' || q === 'm7';
  const ends = played.length ? [played[0], played[played.length - 1]] : [];
  for (const sc of scores) {
    sc.r *= 0.5;
    if (sc.mode === 'major') sc.r += 0.02;
    if (!played.length) continue;
    const majorTonic = sc.mode === 'major' ? sc.tonic : (sc.tonic + 3) % 12;
    let diatonic = 0;
    let home = 0;
    for (const c of played) {
      const deg = (c.root - majorTonic + 12) % 12;
      const minor = isMinorQ(c.quality);
      const inKey =
        (!minor && (deg === 0 || deg === 5 || deg === 7)) ||
        (minor && (deg === 2 || deg === 4 || deg === 9)) ||
        // Harmonic minor: major V in a minor key.
        (sc.mode === 'minor' && !minor && c.root === (sc.tonic + 7) % 12);
      if (inKey) diatonic++;
      if (c.root === sc.tonic && minor === (sc.mode === 'minor')) home++;
    }
    sc.r += diatonic / played.length + (0.3 * home) / played.length;
    for (const c of ends) {
      if (c.root === sc.tonic && isMinorQ(c.quality) === (sc.mode === 'minor')) sc.r += 0.08;
    }
    const last = ends[1];
    if (last && last.root === (sc.tonic + 7) % 12 && !isMinorQ(last.quality)) sc.r += 0.04;
  }
  scores.sort((a, b) => b.r - a.r);
  const best = scores[0];
  const signatureTonic = best.mode === 'major' ? best.tonic : (best.tonic + 3) % 12;
  return {
    tonic: best.tonic,
    mode: best.mode,
    signature: KEY_SIGNATURE_NAMES[signatureTonic],
    confidence: Math.max(0, Math.min(1, (best.r - scores[1].r) * 4)),
  };
}

export function keyLabel(key: KeyEstimate): string {
  const names = ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb'].includes(key.signature) ? PITCH_NAMES_FLAT : PITCH_NAMES_SHARP;
  return `${names[key.tonic]} ${key.mode}`;
}

// ---------------------------------------------------------------------------
// Entry point

export interface AnalyzeOptions {
  /** Report progress 0..1. */
  onProgress?: (fraction: number, stage: string) => void;
}

/** Frame-level features, kept so the beat grid can be redone cheaply. */
export interface FrameFeatures {
  duration: number;
  /** Onset envelope and loudness, `onsetRate` frames per second. */
  onset: number[];
  rms: number[];
  onsetRate: number;
  /** Chroma frames and their times in seconds. */
  chroma: number[][];
  chromaTimes: number[];
}

export function computeFrameFeatures(
  samples: Float32Array,
  sampleRate: number,
  progress: (fraction: number, stage: string) => void = () => {}
): FrameFeatures {
  progress(0.05, 'Finding the beat');
  const { env, rms } = onsetEnvelope(samples);
  progress(0.35, 'Listening for chords');
  const { chroma, times } = chromagram(samples, sampleRate);
  return {
    duration: samples.length / sampleRate,
    onset: Array.from(env),
    rms: Array.from(rms),
    onsetRate: sampleRate / ONSET_HOP,
    chroma: chroma.map((c) => Array.from(c)),
    chromaTimes: times,
  };
}

/** Beat times from the onset envelope, with silent/ringing ends trimmed. */
function findBeats(frames: FrameFeatures): number[] {
  const env = Float64Array.from(frames.onset);
  const rate = frames.onsetRate;
  const rawTempo = estimateTempo(env, rate);
  const period = (60 * rate) / rawTempo;
  const beatFrames = trackBeats(env, period);

  const loud = median(frames.rms.filter((v) => v > 0)) * 0.1;
  while (beatFrames.length && energyAt(frames, beatFrames[0], period) < loud) beatFrames.shift();
  while (beatFrames.length && energyAt(frames, beatFrames[beatFrames.length - 1], period) < loud) beatFrames.pop();
  // Drop trailing beats with no attack at all (a last chord ringing out).
  if (beatFrames.length > 8) {
    const typical = median(beatFrames.map((f) => accentAt(frames, f)));
    while (beatFrames.length > 8 && accentAt(frames, beatFrames[beatFrames.length - 1]) < 0.15 * typical) {
      beatFrames.pop();
    }
  }
  return beatFrames.map((f) => f / rate);
}

function energyAt(frames: FrameFeatures, frame: number, period: number): number {
  let s = 0;
  let c = 0;
  for (let i = Math.max(0, frame); i < Math.min(frames.rms.length, frame + period / 2); i++) {
    s += frames.rms[i];
    c++;
  }
  return c ? s / c : 0;
}

function accentAt(frames: FrameFeatures, f: number): number {
  let m = 0;
  for (let i = Math.max(0, f - 2); i <= Math.min(frames.onset.length - 1, f + 2); i++) m = Math.max(m, frames.onset[i]);
  return m;
}

/** Everything that follows from a beat grid: chroma per beat, meter, chords, key. */
export function analyzeWithBeats(frames: FrameFeatures, beatTimes: number[]): AnalysisResult {
  const rate = frames.onsetRate;
  const beatFrames = beatTimes.map((t) => Math.round(t * rate));
  const interval = beatTimes.length > 4 ? averageBeatInterval(beatTimes) : 0.5;
  const tempo = 60 / interval;
  const period = interval * rate;
  const chroma = beatTimes.length
    ? beatSyncChroma(
        frames.chroma.map((c) => Float64Array.from(c)),
        frames.chromaTimes,
        beatTimes,
        frames.duration
      )
    : [];
  const features: BeatFeatures = {
    chroma,
    accent: beatFrames.map((f) => accentAt(frames, f)),
    energy: beatFrames.map((f) => energyAt(frames, f, period)),
  };
  const meter = estimateMeter(features);
  const beatChords = labelChords(features, meter);
  const key = estimateKey(features, beatChords, meter.downbeatIndex);
  return { duration: frames.duration, tempo, beatTimes, meter, key, beatChords, features, frames };
}

/**
 * Fix a beat tracker octave error: factor 2 doubles the tempo (adds a beat
 * between each pair), factor 0.5 halves it (keeps every other beat, choosing
 * the stronger set).
 */
export function changeTempo(result: AnalysisResult, factor: 2 | 0.5): AnalysisResult {
  const bt = result.beatTimes;
  let next: number[];
  if (factor === 2) {
    next = [];
    for (let i = 0; i < bt.length; i++) {
      next.push(bt[i]);
      if (i + 1 < bt.length) next.push((bt[i] + bt[i + 1]) / 2);
    }
  } else {
    const strength = (phase: number) =>
      bt.reduce((s, t, i) => (i % 2 === phase ? s + accentAt(result.frames, Math.round(t * result.frames.onsetRate)) : s), 0);
    const phase = strength(0) >= strength(1) ? 0 : 1;
    next = bt.filter((_, i) => i % 2 === phase);
  }
  return analyzeWithBeats(result.frames, next);
}

/**
 * Analyse mono audio. For best results pass samples at ANALYSIS_SAMPLE_RATE (22050 Hz).
 */
export function analyzeAudio(samples: Float32Array, sampleRate: number, options: AnalyzeOptions = {}): AnalysisResult {
  const progress = options.onProgress ?? (() => {});
  const frames = computeFrameFeatures(samples, sampleRate, progress);
  progress(0.8, 'Working out the time signature');
  const result = analyzeWithBeats(frames, findBeats(frames));
  progress(1, 'Done');
  return result;
}
