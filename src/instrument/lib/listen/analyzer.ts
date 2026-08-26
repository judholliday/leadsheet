import type { AudioEngine } from '../audio/engine';
import { computeChroma, smoothChroma, strongestPitchClass } from './chroma';
import { TempoTracker, spectralFlux } from './tempo';
import type { TempoEstimate } from './tempo';

export interface MicDevice {
  deviceId: string;
  label: string;
}

export interface ListenState {
  chroma: number[];
  strongest: number;
  /** Input level, 0-1, for checking gain before trusting anything else. */
  level: number;
  tempo: TempoEstimate | null;
  /** How full the tempo analysis window is, 0-1. */
  readiness: number;
}

export const EMPTY_LISTEN_STATE: ListenState = {
  chroma: new Array(12).fill(0),
  strongest: 0,
  level: 0,
  tempo: null,
  readiness: 0,
};

/** Onset envelope sample rate, in Hz. Also the analysis poll rate. */
const POLL_HZ = 50;
/** UI updates are slower than analysis; nothing here needs 50fps React. */
const EMIT_HZ = 20;

/**
 * Listens to a microphone and reports what it hears: the pitch content as a
 * chromagram, and the tempo.
 *
 * Two analysers rather than one, because the two jobs want opposite windows.
 * Chroma needs a long window to resolve low notes - semitones near C2 are only
 * a few Hz apart - while onset detection needs a short one or transients smear
 * and the tempo washes out.
 */
export class ListenAnalyzer {
  private engine: AudioEngine;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private chromaAnalyser: AnalyserNode | null = null;
  private onsetAnalyser: AnalyserNode | null = null;

  private chromaSpectrum = new Float32Array(0);
  private onsetSpectrum = new Float32Array(0);
  private previousOnsetSpectrum = new Float32Array(0);
  private timeDomain = new Float32Array(0);

  private rawChroma = new Float32Array(12);
  private smoothedChroma = new Float32Array(12);
  private tempoTracker = new TempoTracker(POLL_HZ);
  private tempo: TempoEstimate | null = null;
  private levelPeak = 0;

  private pollTimer: number | null = null;
  private emitTimer: number | null = null;
  private framesSinceTempo = 0;

  private handler: ((state: ListenState) => void) | null = null;

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  }

  setHandler(handler: ((state: ListenState) => void) | null): void {
    this.handler = handler;
  }

  isActive(): boolean {
    return this.stream !== null;
  }

  /** Labels are only populated once permission has been granted at least once. */
  async listDevices(): Promise<MicDevice[]> {
    if (!ListenAnalyzer.isSupported()) return [];
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((device) => device.kind === 'audioinput')
      .map((device, index) => ({
        deviceId: device.deviceId,
        label: device.label || `Input ${index + 1}`,
      }));
  }

  async enable(deviceId?: string, echoCancellation = false): Promise<void> {
    if (!ListenAnalyzer.isSupported()) {
      throw new Error('This browser cannot open a microphone.');
    }
    this.disable();

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        deviceId: deviceId ? { exact: deviceId } : undefined,
        // Speech processing wrecks music: gain riding pumps the levels that
        // chroma reads, and noise suppression eats cymbals and sustained notes.
        echoCancellation,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });

    const ctx = this.engine.ctx;
    this.source = ctx.createMediaStreamSource(this.stream);

    this.chromaAnalyser = ctx.createAnalyser();
    this.chromaAnalyser.fftSize = 16384;
    this.chromaAnalyser.smoothingTimeConstant = 0.5;

    this.onsetAnalyser = ctx.createAnalyser();
    this.onsetAnalyser.fftSize = 1024;
    this.onsetAnalyser.smoothingTimeConstant = 0;

    // Deliberately not connected to the output: routing a live mic to the
    // speakers is a feedback loop.
    this.source.connect(this.chromaAnalyser);
    this.source.connect(this.onsetAnalyser);

    this.chromaSpectrum = new Float32Array(this.chromaAnalyser.frequencyBinCount);
    this.onsetSpectrum = new Float32Array(this.onsetAnalyser.frequencyBinCount);
    this.previousOnsetSpectrum = new Float32Array(this.onsetAnalyser.frequencyBinCount);
    this.previousOnsetSpectrum.fill(-140);
    this.timeDomain = new Float32Array(this.onsetAnalyser.fftSize);

    this.tempoTracker.reset();
    this.smoothedChroma.fill(0);
    this.tempo = null;
    this.levelPeak = 0;

    await this.engine.resume();

    this.pollTimer = window.setInterval(() => this.poll(), 1000 / POLL_HZ);
    this.emitTimer = window.setInterval(() => this.emit(), 1000 / EMIT_HZ);
  }

  disable(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.emitTimer !== null) {
      window.clearInterval(this.emitTimer);
      this.emitTimer = null;
    }
    this.source?.disconnect();
    this.source = null;
    this.chromaAnalyser = null;
    this.onsetAnalyser = null;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = null;
    this.tempo = null;
    this.levelPeak = 0;
    this.smoothedChroma.fill(0);
    this.handler?.({ ...EMPTY_LISTEN_STATE });
  }

  private poll(): void {
    const chromaAnalyser = this.chromaAnalyser;
    const onsetAnalyser = this.onsetAnalyser;
    if (!chromaAnalyser || !onsetAnalyser) return;

    chromaAnalyser.getFloatFrequencyData(this.chromaSpectrum);
    computeChroma(this.chromaSpectrum, this.engine.ctx.sampleRate, this.rawChroma);
    smoothChroma(this.rawChroma, this.smoothedChroma, 0.25);

    onsetAnalyser.getFloatFrequencyData(this.onsetSpectrum);
    this.tempoTracker.push(spectralFlux(this.onsetSpectrum, this.previousOnsetSpectrum));
    this.previousOnsetSpectrum.set(this.onsetSpectrum);

    // Re-estimating every frame would be wasted work; the envelope barely
    // changes in 20ms and the correlation is the expensive part.
    this.framesSinceTempo += 1;
    if (this.framesSinceTempo >= POLL_HZ) {
      this.framesSinceTempo = 0;
      this.tempo = this.tempoTracker.estimate();
    }
  }

  private emit(): void {
    const onsetAnalyser = this.onsetAnalyser;
    if (!onsetAnalyser || !this.handler) return;

    onsetAnalyser.getFloatTimeDomainData(this.timeDomain);
    let sumSquares = 0;
    for (let i = 0; i < this.timeDomain.length; i += 1) sumSquares += this.timeDomain[i] * this.timeDomain[i];
    const rms = Math.sqrt(sumSquares / this.timeDomain.length);

    // Peak-hold with decay, as on any level meter. Instantaneous RMS drops to
    // zero between notes, which would flash a "no signal" warning at someone
    // whose input is perfectly fine.
    // Scaled so normal playing sits mid-meter rather than pinned near zero.
    this.levelPeak = Math.max(Math.min(1, rms * 4), this.levelPeak * 0.9);

    this.handler({
      chroma: Array.from(this.smoothedChroma),
      strongest: strongestPitchClass(this.smoothedChroma),
      level: this.levelPeak,
      tempo: this.tempo,
      readiness: this.tempoTracker.readiness,
    });
  }
}
