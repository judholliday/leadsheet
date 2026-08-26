/**
 * Chromagram: how much of each of the twelve pitch classes is sounding.
 *
 * Every frequency bin is folded onto its pitch class regardless of octave, so
 * the result is a fingerprint of the harmony in the room rather than of any
 * particular voicing.
 */

export const PITCH_CLASS_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/**
 * Analysis range. Below this is mains hum and rumble; above it, harmonics and
 * cymbal hiss contribute more noise than pitch information.
 */
const MIN_HZ = 65; // C2
const MAX_HZ = 2100; // ~C7

/** Bins quieter than this contribute nothing, keeping the noise floor out. */
const FLOOR_DB = -85;

/**
 * Fold a dB spectrum onto twelve pitch classes. `out` is written in place and
 * normalized so the strongest class reads 1.
 */
export function computeChroma(spectrumDb: Float32Array, sampleRate: number, out: Float32Array): void {
  out.fill(0);
  const binHz = sampleRate / (spectrumDb.length * 2);
  if (!Number.isFinite(binHz) || binHz <= 0) return;

  const minBin = Math.max(1, Math.floor(MIN_HZ / binHz));
  const maxBin = Math.min(spectrumDb.length - 1, Math.ceil(MAX_HZ / binHz));

  for (let bin = minBin; bin <= maxBin; bin += 1) {
    const db = spectrumDb[bin];
    if (!Number.isFinite(db) || db < FLOOR_DB) continue;

    const frequency = bin * binHz;
    // Work in amplitude rather than dB so bins sum meaningfully.
    const magnitude = Math.pow(10, db / 20);
    const midi = 69 + 12 * Math.log2(frequency / 440);
    const pitchClass = ((Math.round(midi) % 12) + 12) % 12;
    out[pitchClass] += magnitude;
  }

  let peak = 0;
  for (let i = 0; i < 12; i += 1) if (out[i] > peak) peak = out[i];
  if (peak <= 0) return;
  for (let i = 0; i < 12; i += 1) out[i] /= peak;
}

/** Exponential smoothing, so the display settles instead of flickering. */
export function smoothChroma(target: Float32Array, current: Float32Array, factor: number): void {
  for (let i = 0; i < 12; i += 1) {
    current[i] += (target[i] - current[i]) * factor;
  }
}

export function strongestPitchClass(chroma: Float32Array): number {
  let best = 0;
  let bestValue = -Infinity;
  for (let i = 0; i < 12; i += 1) {
    if (chroma[i] > bestValue) {
      bestValue = chroma[i];
      best = i;
    }
  }
  return best;
}
