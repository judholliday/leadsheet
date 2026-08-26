/**
 * Tempo from listening.
 *
 * Onsets are found with spectral flux - the frame-to-frame rise in energy,
 * which spikes when something is struck - and the tempo is the lag at which
 * that onset envelope best correlates with itself.
 */

export interface TempoEstimate {
  bpm: number;
  /** 0-1. Below about 0.3 the estimate is not worth showing. */
  confidence: number;
}

export const MIN_BPM = 60;
export const MAX_BPM = 200;

/**
 * Only rises count. A drum hit is a sudden increase in energy; the decay
 * afterwards is not a second event.
 */
export function spectralFlux(current: Float32Array, previous: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < current.length; i += 1) {
    const now = Number.isFinite(current[i]) ? current[i] : -140;
    const before = Number.isFinite(previous[i]) ? previous[i] : -140;
    const rise = now - before;
    if (rise > 0) sum += rise;
  }
  return sum / current.length;
}

/**
 * Bias towards the middle of the range. Autocorrelation is equally happy at
 * half and double the real tempo, and this is the standard way to break that
 * tie towards where music actually sits.
 */
function tempoPrior(bpm: number): number {
  const octavesFrom120 = Math.log2(bpm / 120);
  return Math.exp(-0.5 * (octavesFrom120 / 0.55) ** 2);
}

export class TempoTracker {
  private envelope: Float32Array;
  private writeIndex = 0;
  private filled = 0;
  private sampleRate: number;

  /** @param sampleRate how many times per second `push` is called. */
  constructor(sampleRate: number, seconds = 10) {
    this.sampleRate = sampleRate;
    this.envelope = new Float32Array(Math.max(64, Math.round(sampleRate * seconds)));
  }

  reset(): void {
    this.envelope.fill(0);
    this.writeIndex = 0;
    this.filled = 0;
  }

  push(flux: number): void {
    this.envelope[this.writeIndex] = Number.isFinite(flux) ? flux : 0;
    this.writeIndex = (this.writeIndex + 1) % this.envelope.length;
    if (this.filled < this.envelope.length) this.filled += 1;
  }

  /** How much of the analysis window has been filled, 0-1. */
  get readiness(): number {
    return this.filled / this.envelope.length;
  }

  estimate(): TempoEstimate | null {
    const size = this.envelope.length;
    // Autocorrelation needs at least a few periods of the slowest tempo.
    if (this.filled < size * 0.5) return null;

    // Unwrap the ring buffer into chronological order.
    const signal = new Float32Array(size);
    for (let i = 0; i < size; i += 1) {
      signal[i] = this.envelope[(this.writeIndex + i) % size];
    }

    let mean = 0;
    for (let i = 0; i < size; i += 1) mean += signal[i];
    mean /= size;

    let energy = 0;
    for (let i = 0; i < size; i += 1) {
      signal[i] -= mean;
      energy += signal[i] * signal[i];
    }
    if (energy <= 1e-9) return null;

    const minLag = Math.max(2, Math.floor((60 / MAX_BPM) * this.sampleRate));
    const maxLag = Math.min(size - 2, Math.ceil((60 / MIN_BPM) * this.sampleRate));
    if (maxLag <= minLag) return null;

    let bestLag = 0;
    let bestScore = -Infinity;
    let bestRaw = 0;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
      let correlation = 0;
      for (let i = 0; i < size - lag; i += 1) correlation += signal[i] * signal[i + lag];
      // Normalize by overlap so long lags are not penalised for having fewer terms.
      const normalized = correlation / (energy * ((size - lag) / size));
      const bpm = (60 * this.sampleRate) / lag;
      const score = normalized * tempoPrior(bpm);
      if (score > bestScore) {
        bestScore = score;
        bestLag = lag;
        bestRaw = normalized;
      }
    }

    if (bestLag === 0) return null;
    return {
      bpm: (60 * this.sampleRate) / bestLag,
      confidence: Math.max(0, Math.min(1, bestRaw)),
    };
  }
}
