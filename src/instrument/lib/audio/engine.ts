/**
 * Shared audio graph. Every instrument renders into this one context and
 * master bus, so switching instruments never opens a second AudioContext
 * (browsers cap how many a page may hold, and each adds output latency).
 */
export class AudioEngine {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  private limiter: DynamicsCompressorNode;
  private noise: AudioBuffer | null = null;

  constructor() {
    // `interactive` asks for the smallest buffer the browser will give us,
    // which is what keeps hit-to-sound latency playable.
    this.ctx = new AudioContext({ latencyHint: 'interactive' });

    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;

    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -8;
    this.limiter.knee.value = 6;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.15;

    this.master.connect(this.limiter);
    this.limiter.connect(this.ctx.destination);
  }

  get now(): number {
    return this.ctx.currentTime;
  }

  async resume(): Promise<void> {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  setVolume(value: number): void {
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), this.ctx.currentTime, 0.02);
  }

  /**
   * White noise, generated once and shared. Drum voices restart cheap buffer
   * sources from it rather than each filling their own.
   */
  noiseBuffer(): AudioBuffer {
    if (!this.noise) {
      const length = Math.floor(this.ctx.sampleRate * 2);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noise = buffer;
    }
    return this.noise;
  }

  async dispose(): Promise<void> {
    await this.ctx.close();
  }
}
