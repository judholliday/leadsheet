export interface StrikeConfig {
  /** Motion energy, in g above rest, needed to begin a strike. */
  threshold: number;
  /** Minimum gap between strikes, in ms. Stops one swing reading as several. */
  refractoryMs: number;
  /** Motion energy that counts as a full-force hit. */
  ceiling: number;
}

export const DEFAULT_STRIKE_CONFIG: StrikeConfig = {
  threshold: 0.55,
  refractoryMs: 110,
  ceiling: 2.2,
};

export interface Strike {
  velocity: number;
  peak: number;
  at: number;
}

/**
 * Detects a drum strike from accelerometer motion.
 *
 * A real strike is a swing that stops abruptly, so the hit is the moment the
 * motion peaks and falls away rather than the moment it crosses a threshold.
 * Firing on the falling edge costs a few milliseconds of latency but means the
 * peak is known, which is what makes velocity track how hard you actually hit.
 */
export class StrikeDetector {
  private config: StrikeConfig;
  private rising = false;
  private peak = 0;
  private lastStrikeAt = -Infinity;

  constructor(config: StrikeConfig = DEFAULT_STRIKE_CONFIG) {
    this.config = config;
  }

  setConfig(config: StrikeConfig): void {
    this.config = config;
  }

  reset(): void {
    this.rising = false;
    this.peak = 0;
    this.lastStrikeAt = -Infinity;
  }

  /** Current motion energy, exposed so the UI can show a live meter for tuning. */
  static energy(accel: { x: number; y: number; z: number }): number {
    // Subtract gravity so a still controller sits at zero however it is held.
    return Math.abs(Math.hypot(accel.x, accel.y, accel.z) - 1);
  }

  update(accel: { x: number; y: number; z: number }, now: number): Strike | null {
    const energy = StrikeDetector.energy(accel);
    const { threshold, refractoryMs, ceiling } = this.config;

    if (energy >= threshold) {
      this.rising = true;
      if (energy > this.peak) this.peak = energy;
      return null;
    }

    // Falling below a fraction of the threshold marks the end of the swing.
    if (this.rising && energy < threshold * 0.6) {
      const peak = this.peak;
      this.rising = false;
      this.peak = 0;

      if (now - this.lastStrikeAt < refractoryMs) return null;
      this.lastStrikeAt = now;

      const velocity = Math.max(0.2, Math.min(1, (peak - threshold) / (ceiling - threshold)));
      return { velocity, peak, at: now };
    }

    return null;
  }
}
