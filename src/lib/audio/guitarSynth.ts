/**
 * Plucked-string synthesis (Karplus-Strong) for chord playback and demo audio.
 * Pure functions on Float32Arrays so it works with Web Audio and in tests.
 */
import type { Schedule } from './schedule';

export function midiToHz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

const noteCache = new Map<string, Float32Array>();

/** A single plucked note, `seconds` long, peak around 0.5. Deterministic per pitch. */
export function pluck(midi: number, sampleRate: number, seconds = 2.5): Float32Array {
  const key = `${midi}:${sampleRate}:${seconds}`;
  const cached = noteCache.get(key);
  if (cached) return cached;
  const len = Math.floor(sampleRate * seconds);
  const out = new Float32Array(len);
  const period = sampleRate / midiToHz(midi);
  const n = Math.max(2, Math.floor(period));
  const frac = period - n;
  const buf = new Float32Array(n + 1);
  // Seeded noise burst, low-passed a little for a softer pick.
  let seed = midi * 9301 + 49297;
  let prev = 0;
  for (let i = 0; i <= n; i++) {
    seed = (seed * 9301 + 49297) % 233280;
    const r = seed / 233280 - 0.5;
    prev = 0.5 * prev + 0.5 * r;
    buf[i] = prev;
  }
  // Decay: lower strings ring longer.
  const decay = Math.min(0.9985, 0.996 + 0.0025 * Math.max(0, (76 - midi) / 36));
  let idx = 0;
  let last = 0;
  for (let i = 0; i < len; i++) {
    const a = buf[idx];
    const b = buf[(idx + 1) % (n + 1)];
    const sample = a + frac * (b - a);
    out[i] = sample;
    const nextVal = decay * 0.5 * (sample + last);
    last = sample;
    buf[idx] = nextVal;
    idx = (idx + 1) % (n + 1);
  }
  // Normalise and fade the tail.
  let peak = 1e-9;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i]));
  const fade = Math.floor(sampleRate * 0.05);
  for (let i = 0; i < len; i++) {
    out[i] = (out[i] / peak) * 0.5;
    if (i > len - fade) out[i] *= (len - i) / fade;
  }
  noteCache.set(key, out);
  return out;
}

/** Mix a schedule's notes into a mono buffer (used for the built-in demo songs). */
export function renderSchedule(schedule: Schedule, sampleRate: number, tail = 2): Float32Array {
  const len = Math.ceil((schedule.end + tail) * sampleRate);
  const out = new Float32Array(len);
  const ends = noteEndTimes(schedule);
  schedule.notes.forEach((ev, idx) => {
    const note = pluck(ev.midi, sampleRate);
    const start = Math.floor(ev.time * sampleRate);
    const stop = Math.min(note.length, Math.floor((ends[idx] - ev.time) * sampleRate));
    const fade = Math.floor(sampleRate * 0.03);
    for (let i = 0; i < stop + fade && i < note.length && start + i < len; i++) {
      const g = i < stop ? 1 : 1 - (i - stop) / fade;
      out[start + i] += note[i] * ev.velocity * 0.25 * g;
    }
  });
  let peak = 1e-9;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(out[i]));
  if (peak > 0.95) for (let i = 0; i < len; i++) out[i] *= 0.95 / peak;
  return out;
}

/**
 * When each note should stop. A new strum (or a re-plucked pitch) damps the
 * strings that were ringing, as a guitarist's strumming hand does; a note
 * that is never followed rings out.
 */
export function noteEndTimes(schedule: Schedule): number[] {
  const STRUM_GAP = 0.06;
  const times = schedule.notes.map((n) => n.time).sort((a, b) => a - b);
  return schedule.notes.map((ev) => {
    // First note that starts a later strum.
    let lo = 0;
    let hi = times.length;
    const target = ev.time + STRUM_GAP;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] <= target) lo = mid + 1;
      else hi = mid;
    }
    return lo < times.length ? times[lo] : Infinity;
  });
}
