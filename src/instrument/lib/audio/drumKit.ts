import type { AudioEngine } from './engine';

export type DrumVoiceId =
  | 'kick'
  | 'snare'
  | 'closedHat'
  | 'openHat'
  | 'tomLow'
  | 'tomHigh'
  | 'clap'
  | 'rim';

export interface DrumVoiceDef {
  id: DrumVoiceId;
  label: string;
  /** Short label for pad faces, where space is tight. */
  short: string;
}

export const DRUM_VOICES: DrumVoiceDef[] = [
  { id: 'kick', label: 'Kick', short: 'KICK' },
  { id: 'snare', label: 'Snare', short: 'SNR' },
  { id: 'closedHat', label: 'Closed hat', short: 'HAT' },
  { id: 'openHat', label: 'Open hat', short: 'OPEN' },
  { id: 'tomLow', label: 'Low tom', short: 'TOM1' },
  { id: 'tomHigh', label: 'High tom', short: 'TOM2' },
  { id: 'clap', label: 'Clap', short: 'CLAP' },
  { id: 'rim', label: 'Rim', short: 'RIM' },
];

/**
 * Synthesized drum kit in the 808 lineage: oscillators with pitch drops for
 * the skins, filtered noise for the metal.
 *
 * Each voice can be replaced by a sample at runtime via `setSample` - the
 * trigger path checks for a buffer first and falls back to synthesis, so
 * adding sample support later is a UI change rather than a rewrite here.
 */
export class DrumKit {
  private engine: AudioEngine;
  private bus: GainNode;
  private samples = new Map<DrumVoiceId, AudioBuffer>();
  private levels = new Map<DrumVoiceId, number>();
  /** Live open-hat gain nodes, so a closed hat can choke them like real hats. */
  private openHatVoices: GainNode[] = [];

  constructor(engine: AudioEngine) {
    this.engine = engine;
    this.bus = engine.ctx.createGain();
    this.bus.gain.value = 1;
    this.bus.connect(engine.master);
  }

  setSample(voice: DrumVoiceId, buffer: AudioBuffer | null): void {
    if (buffer) this.samples.set(voice, buffer);
    else this.samples.delete(voice);
  }

  hasSample(voice: DrumVoiceId): boolean {
    return this.samples.has(voice);
  }

  setLevel(voice: DrumVoiceId, level: number): void {
    this.levels.set(voice, Math.max(0, Math.min(2, level)));
  }

  getLevel(voice: DrumVoiceId): number {
    return this.levels.get(voice) ?? 1;
  }

  private noiseSource(duration: number, when: number): AudioBufferSourceNode {
    const source = this.engine.ctx.createBufferSource();
    source.buffer = this.engine.noiseBuffer();
    // Start at a random offset so repeated hits are not bit-identical.
    source.start(when, Math.random() * 1.5, duration);
    return source;
  }

  private envelope(peak: number, decay: number, when: number, hold = 0): GainNode {
    const gain = this.engine.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.0001, peak), when);
    if (hold > 0) gain.gain.setValueAtTime(Math.max(0.0001, peak), when + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + hold + decay);
    return gain;
  }

  /** Fire a voice. `when` defaults to now; the looper will pass scheduled times. */
  trigger(voice: DrumVoiceId, velocity: number, when?: number): void {
    const ctx = this.engine.ctx;
    const at = when ?? ctx.currentTime;
    const level = Math.max(0.0001, Math.min(1, velocity)) * this.getLevel(voice);

    const sample = this.samples.get(voice);
    if (sample) {
      const source = ctx.createBufferSource();
      source.buffer = sample;
      const gain = ctx.createGain();
      gain.gain.value = level;
      source.connect(gain);
      gain.connect(this.bus);
      source.start(at);
      return;
    }

    switch (voice) {
      case 'kick':
        this.synthKick(level, at);
        break;
      case 'snare':
        this.synthSnare(level, at);
        break;
      case 'closedHat':
        this.synthHat(level, at, 0.045, true);
        break;
      case 'openHat':
        this.synthHat(level, at, 0.38, false);
        break;
      case 'tomLow':
        this.synthTom(level, at, 180, 70);
        break;
      case 'tomHigh':
        this.synthTom(level, at, 320, 140);
        break;
      case 'clap':
        this.synthClap(level, at);
        break;
      case 'rim':
        this.synthRim(level, at);
        break;
    }
  }

  private synthKick(level: number, at: number): void {
    const ctx = this.engine.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(150, at);
    osc.frequency.exponentialRampToValueAtTime(45, at + 0.11);

    const gain = this.envelope(level, 0.4, at);
    osc.connect(gain);
    gain.connect(this.bus);
    osc.start(at);
    osc.stop(at + 0.45);

    // A short click gives the beater its attack, which pure sine lacks.
    const click = this.noiseSource(0.02, at);
    const clickFilter = ctx.createBiquadFilter();
    clickFilter.type = 'highpass';
    clickFilter.frequency.value = 1200;
    const clickGain = this.envelope(level * 0.5, 0.02, at);
    click.connect(clickFilter);
    clickFilter.connect(clickGain);
    clickGain.connect(this.bus);
  }

  private synthSnare(level: number, at: number): void {
    const ctx = this.engine.ctx;

    const noise = this.noiseSource(0.25, at);
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1800;
    bandpass.Q.value = 0.7;
    const noiseGain = this.envelope(level, 0.18, at);
    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(this.bus);

    // The tonal part is what stops it sounding like a burst of static.
    const tone = ctx.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(190, at);
    tone.frequency.exponentialRampToValueAtTime(120, at + 0.1);
    const toneGain = this.envelope(level * 0.6, 0.09, at);
    tone.connect(toneGain);
    toneGain.connect(this.bus);
    tone.start(at);
    tone.stop(at + 0.15);
  }

  private synthHat(level: number, at: number, decay: number, choke: boolean): void {
    const ctx = this.engine.ctx;

    if (choke) {
      // A closed hat silences any ringing open hat, as on a real kit.
      for (const openGain of this.openHatVoices) {
        openGain.gain.cancelScheduledValues(at);
        openGain.gain.setValueAtTime(Math.max(0.0001, openGain.gain.value), at);
        openGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.02);
      }
      this.openHatVoices = [];
    }

    const noise = this.noiseSource(decay + 0.05, at);
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 7000;
    const gain = this.envelope(level * 0.7, decay, at);
    noise.connect(highpass);
    highpass.connect(gain);
    gain.connect(this.bus);

    if (!choke) {
      this.openHatVoices.push(gain);
      // Drop the reference once it has rung out, so the choke list stays short.
      window.setTimeout(
        () => {
          this.openHatVoices = this.openHatVoices.filter((item) => item !== gain);
        },
        (decay + 0.1) * 1000,
      );
    }
  }

  private synthTom(level: number, at: number, startHz: number, endHz: number): void {
    const ctx = this.engine.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, at);
    osc.frequency.exponentialRampToValueAtTime(endHz, at + 0.2);
    const gain = this.envelope(level, 0.32, at);
    osc.connect(gain);
    gain.connect(this.bus);
    osc.start(at);
    osc.stop(at + 0.36);
  }

  private synthClap(level: number, at: number): void {
    const ctx = this.engine.ctx;
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1100;
    bandpass.Q.value = 1.2;
    bandpass.connect(this.bus);

    // Three quick slaps plus a longer tail is what reads as "hands" rather
    // than a single noise hit.
    for (const offset of [0, 0.011, 0.023]) {
      const burst = this.noiseSource(0.02, at + offset);
      const gain = this.envelope(level * 0.8, 0.018, at + offset);
      burst.connect(gain);
      gain.connect(bandpass);
    }
    const tail = this.noiseSource(0.18, at + 0.032);
    const tailGain = this.envelope(level * 0.6, 0.14, at + 0.032);
    tail.connect(tailGain);
    tailGain.connect(bandpass);
  }

  private synthRim(level: number, at: number): void {
    const ctx = this.engine.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, at);
    const oscGain = this.envelope(level * 0.5, 0.03, at);
    osc.connect(oscGain);
    oscGain.connect(this.bus);
    osc.start(at);
    osc.stop(at + 0.05);

    const noise = this.noiseSource(0.04, at);
    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 2400;
    bandpass.Q.value = 2;
    const noiseGain = this.envelope(level * 0.7, 0.028, at);
    noise.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(this.bus);
  }

  allOff(): void {
    this.openHatVoices = [];
  }
}
