import { midiToFrequency } from '../music/scales';

export interface SynthParams {
  waveform: OscillatorType;
  /** Detune spread between the two oscillators, in cents. */
  spread: number;
  attack: number;
  decay: number;
  sustain: number;
  release: number;
  /** Base lowpass cutoff in Hz before modulation. */
  cutoff: number;
  resonance: number;
  /** Extra cutoff in Hz opened by the filter envelope at note onset. */
  filterEnvAmount: number;
  volume: number;
}

export const DEFAULT_SYNTH_PARAMS: SynthParams = {
  waveform: 'sawtooth',
  spread: 12,
  attack: 0.008,
  decay: 0.18,
  sustain: 0.65,
  release: 0.28,
  cutoff: 1800,
  resonance: 6,
  filterEnvAmount: 2600,
  volume: 0.75,
};

export interface SynthPreset {
  id: string;
  label: string;
  description: string;
  params: SynthParams;
}

export const PRESETS: SynthPreset[] = [
  {
    id: 'pluck',
    label: 'Pluck',
    description: 'Short and percussive. Good for fast button runs.',
    params: { ...DEFAULT_SYNTH_PARAMS, waveform: 'sawtooth', attack: 0.004, decay: 0.22, sustain: 0.0, release: 0.18 },
  },
  {
    id: 'pad',
    label: 'Pad',
    description: 'Slow swell that rewards holding notes and tilting.',
    params: {
      ...DEFAULT_SYNTH_PARAMS,
      waveform: 'sawtooth',
      spread: 24,
      attack: 0.35,
      decay: 0.6,
      sustain: 0.8,
      release: 1.2,
      cutoff: 900,
      filterEnvAmount: 1400,
    },
  },
  {
    id: 'lead',
    label: 'Lead',
    description: 'Bright and sustained. Tilt for vibrato.',
    params: { ...DEFAULT_SYNTH_PARAMS, waveform: 'square', spread: 8, attack: 0.01, sustain: 0.85, release: 0.2, cutoff: 2600 },
  },
  {
    id: 'bass',
    label: 'Bass',
    description: 'Round low end. Pairs well with a low octave setting.',
    params: {
      ...DEFAULT_SYNTH_PARAMS,
      waveform: 'triangle',
      spread: 4,
      attack: 0.006,
      decay: 0.3,
      sustain: 0.7,
      release: 0.15,
      cutoff: 700,
      resonance: 3,
      filterEnvAmount: 900,
    },
  },
  {
    id: 'bell',
    label: 'Bell',
    description: 'Glassy and ringing, with a long tail.',
    params: {
      ...DEFAULT_SYNTH_PARAMS,
      waveform: 'sine',
      spread: 36,
      attack: 0.002,
      decay: 1.1,
      sustain: 0.15,
      release: 0.9,
      cutoff: 4200,
      resonance: 2,
      filterEnvAmount: 1200,
    },
  },
];

const MAX_VOICES = 12;

/** One sounding note: two detuned oscillators through a filter and a VCA. */
class Voice {
  readonly ctx: AudioContext;
  readonly osc1: OscillatorNode;
  readonly osc2: OscillatorNode;
  readonly filter: BiquadFilterNode;
  readonly amp: GainNode;
  readonly startedAt: number;
  private released = false;

  constructor(ctx: AudioContext, destination: AudioNode, vibrato: GainNode, params: SynthParams, midi: number, velocity: number) {
    this.ctx = ctx;
    this.startedAt = ctx.currentTime;

    const frequency = midiToFrequency(midi);
    const now = ctx.currentTime;

    this.osc1 = ctx.createOscillator();
    this.osc2 = ctx.createOscillator();
    this.osc1.type = params.waveform;
    this.osc2.type = params.waveform;
    this.osc1.frequency.value = frequency;
    this.osc2.frequency.value = frequency;
    this.osc1.detune.value = -params.spread / 2;
    this.osc2.detune.value = params.spread / 2;

    // The shared vibrato LFO sums into each oscillator's detune parameter,
    // so tilt-driven modulation rides on top of the static spread.
    vibrato.connect(this.osc1.detune);
    vibrato.connect(this.osc2.detune);

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.Q.value = params.resonance;

    // Velocity opens the filter as well as raising level, which is what makes
    // a hard shake read as "harder" rather than merely louder.
    const peakCutoff = Math.min(18000, params.cutoff + params.filterEnvAmount * velocity);
    this.filter.frequency.setValueAtTime(peakCutoff, now);
    this.filter.frequency.exponentialRampToValueAtTime(Math.max(60, params.cutoff), now + params.decay + 0.01);

    this.amp = ctx.createGain();
    const peak = Math.max(0.0001, velocity);
    this.amp.gain.setValueAtTime(0.0001, now);
    this.amp.gain.exponentialRampToValueAtTime(peak, now + Math.max(0.002, params.attack));
    this.amp.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, peak * params.sustain),
      now + Math.max(0.002, params.attack) + params.decay,
    );

    this.osc1.connect(this.filter);
    this.osc2.connect(this.filter);
    this.filter.connect(this.amp);
    this.amp.connect(destination);

    this.osc1.start(now);
    this.osc2.start(now);
  }

  setBend(cents: number, spread: number): void {
    this.osc1.detune.setTargetAtTime(cents - spread / 2, this.ctx.currentTime, 0.01);
    this.osc2.detune.setTargetAtTime(cents + spread / 2, this.ctx.currentTime, 0.01);
  }

  setCutoff(hz: number): void {
    this.filter.frequency.setTargetAtTime(Math.max(60, Math.min(18000, hz)), this.ctx.currentTime, 0.02);
  }

  stop(release: number): void {
    if (this.released) return;
    this.released = true;
    const now = this.ctx.currentTime;
    const endAt = now + Math.max(0.02, release);
    this.amp.gain.cancelScheduledValues(now);
    // Anchor at the current value so the release starts from wherever the
    // envelope actually is, not from the last scheduled point.
    this.amp.gain.setValueAtTime(Math.max(0.0001, this.amp.gain.value), now);
    this.amp.gain.exponentialRampToValueAtTime(0.0001, endAt);
    this.osc1.stop(endAt + 0.02);
    this.osc2.stop(endAt + 0.02);
    this.osc1.onended = () => this.dispose();
  }

  private dispose(): void {
    this.osc1.disconnect();
    this.osc2.disconnect();
    this.filter.disconnect();
    this.amp.disconnect();
  }
}

/**
 * Polyphonic synthesizer. Voices are keyed by an arbitrary string so the
 * mapping layer can address them by controller and button.
 */
export class PolySynth {
  private ctx: AudioContext;
  private master: GainNode;
  private limiter: DynamicsCompressorNode;
  private vibratoOsc: OscillatorNode;
  private vibratoDepth: GainNode;
  private voices = new Map<string, Voice>();
  private sustained = new Set<string>();
  private params: SynthParams = { ...DEFAULT_SYNTH_PARAMS };
  private bendCents = 0;
  private cutoffScale = 1;
  private sustainOn = false;

  constructor() {
    // `interactive` asks the browser for the smallest buffer it will give us,
    // which is what keeps button-to-sound latency playable.
    this.ctx = new AudioContext({ latencyHint: 'interactive' });

    this.master = this.ctx.createGain();
    this.master.gain.value = this.params.volume;

    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.15;

    this.master.connect(this.limiter);
    this.limiter.connect(this.ctx.destination);

    this.vibratoOsc = this.ctx.createOscillator();
    this.vibratoOsc.frequency.value = 5.5;
    this.vibratoDepth = this.ctx.createGain();
    this.vibratoDepth.gain.value = 0;
    this.vibratoOsc.connect(this.vibratoDepth);
    this.vibratoOsc.start();
  }

  get context(): AudioContext {
    return this.ctx;
  }

  get activeVoiceCount(): number {
    return this.voices.size;
  }

  /** Browsers start the context suspended until a user gesture resumes it. */
  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  setParams(params: SynthParams): void {
    this.params = params;
    this.master.gain.setTargetAtTime(params.volume, this.ctx.currentTime, 0.02);
  }

  getParams(): SynthParams {
    return this.params;
  }

  noteOn(key: string, midi: number, velocity: number): void {
    this.noteOff(key, true);

    if (this.voices.size >= MAX_VOICES) {
      // Steal the longest-running voice so held chords give way to new input.
      let oldestKey: string | null = null;
      let oldestAt = Infinity;
      for (const [candidate, voice] of this.voices) {
        if (voice.startedAt < oldestAt) {
          oldestAt = voice.startedAt;
          oldestKey = candidate;
        }
      }
      if (oldestKey) this.noteOff(oldestKey, true);
    }

    const voice = new Voice(this.ctx, this.master, this.vibratoDepth, this.params, midi, velocity);
    voice.setBend(this.bendCents, this.params.spread);
    this.voices.set(key, voice);
    this.sustained.delete(key);
  }

  noteOff(key: string, force = false): void {
    if (this.sustainOn && !force) {
      // Remember it so releasing sustain also releases this note.
      if (this.voices.has(key)) this.sustained.add(key);
      return;
    }
    const voice = this.voices.get(key);
    if (!voice) return;
    voice.stop(this.params.release);
    this.voices.delete(key);
    this.sustained.delete(key);
  }

  setSustain(on: boolean): void {
    this.sustainOn = on;
    if (!on) {
      for (const key of [...this.sustained]) this.noteOff(key, true);
      this.sustained.clear();
    }
  }

  /** Pitch bend in semitones, applied to every sounding voice. */
  setBend(semitones: number): void {
    this.bendCents = semitones * 100;
    for (const voice of this.voices.values()) voice.setBend(this.bendCents, this.params.spread);
  }

  /** Multiplier on the base cutoff, driven by stick and tilt. */
  setCutoffScale(scale: number): void {
    this.cutoffScale = Math.max(0.1, Math.min(8, scale));
    const target = this.params.cutoff * this.cutoffScale;
    for (const voice of this.voices.values()) voice.setCutoff(target);
  }

  /** Vibrato depth in cents. */
  setModulation(cents: number): void {
    this.vibratoDepth.gain.setTargetAtTime(Math.max(0, cents), this.ctx.currentTime, 0.05);
  }

  allNotesOff(): void {
    for (const key of [...this.voices.keys()]) this.noteOff(key, true);
  }

  async dispose(): Promise<void> {
    this.allNotesOff();
    this.vibratoOsc.stop();
    await this.ctx.close();
  }
}
