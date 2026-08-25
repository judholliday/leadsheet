/**
 * The circle of fifths as a control surface.
 *
 * Laid out clockwise from C, each step is a fifth up and one more sharp (or
 * one fewer flat). That makes the circle the natural shape for a thumbstick:
 * neighbouring keys are the closely related ones, so small movements are small
 * musical moves, and the whole key space is one flick away.
 */

export type KeyKind = 'natural' | 'sharp' | 'flat';

export interface CirclePosition {
  /** 0-11 clockwise from C. */
  index: number;
  /** Pitch class, 0 = C. */
  semitone: number;
  name: string;
  /** How many sharps or flats the key signature carries. */
  accidentals: number;
  kind: KeyKind;
}

export const CIRCLE_OF_FIFTHS: CirclePosition[] = [
  { index: 0, semitone: 0, name: 'C', accidentals: 0, kind: 'natural' },
  { index: 1, semitone: 7, name: 'G', accidentals: 1, kind: 'sharp' },
  { index: 2, semitone: 2, name: 'D', accidentals: 2, kind: 'sharp' },
  { index: 3, semitone: 9, name: 'A', accidentals: 3, kind: 'sharp' },
  { index: 4, semitone: 4, name: 'E', accidentals: 4, kind: 'sharp' },
  { index: 5, semitone: 11, name: 'B', accidentals: 5, kind: 'sharp' },
  { index: 6, semitone: 6, name: 'F#', accidentals: 6, kind: 'sharp' },
  { index: 7, semitone: 1, name: 'Db', accidentals: 5, kind: 'flat' },
  { index: 8, semitone: 8, name: 'Ab', accidentals: 4, kind: 'flat' },
  { index: 9, semitone: 3, name: 'Eb', accidentals: 3, kind: 'flat' },
  { index: 10, semitone: 10, name: 'Bb', accidentals: 2, kind: 'flat' },
  { index: 11, semitone: 5, name: 'F', accidentals: 1, kind: 'flat' },
];

export const CIRCLE_SIZE = CIRCLE_OF_FIFTHS.length;
const DEGREES_PER_STEP = 360 / CIRCLE_SIZE;

export function positionForIndex(index: number): CirclePosition {
  return CIRCLE_OF_FIFTHS[((index % CIRCLE_SIZE) + CIRCLE_SIZE) % CIRCLE_SIZE];
}

export function indexForSemitone(semitone: number): number {
  const found = CIRCLE_OF_FIFTHS.find((item) => item.semitone === ((semitone % 12) + 12) % 12);
  return found?.index ?? 0;
}

/**
 * Continuous position on the circle for a stick direction, in steps rather
 * than segments, so callers can apply their own hysteresis. Twelve o'clock is
 * C and it runs clockwise.
 */
export function stickToPosition(x: number, y: number): number {
  const degrees = (Math.atan2(x, y) * 180) / Math.PI;
  const normalized = (degrees + 360) % 360;
  return normalized / DEGREES_PER_STEP;
}

/** Shortest signed distance between two positions on the circle, in steps. */
export function circleDistance(from: number, to: number): number {
  let delta = to - from;
  while (delta > CIRCLE_SIZE / 2) delta -= CIRCLE_SIZE;
  while (delta < -CIRCLE_SIZE / 2) delta += CIRCLE_SIZE;
  return delta;
}

export type CircleMode = 'absolute' | 'relative';

export interface CircleSelectorConfig {
  /**
   * `absolute` points the stick at a key like a clock face, so any key is one
   * movement away. `relative` steps one fifth per flick, which is slower to
   * cross the circle but far harder to overshoot.
   */
  mode: CircleMode;
  /** Stick deflection required before the selector responds at all. */
  engageMagnitude: number;
}

export const DEFAULT_CIRCLE_SELECTOR: CircleSelectorConfig = {
  mode: 'absolute',
  engageMagnitude: 0.5,
};

/**
 * How far past a segment boundary the stick must travel before the selection
 * follows, as a fraction of one step. Without this, holding the stick near a
 * boundary chatters between two keys.
 */
const HYSTERESIS = 0.6;

/** Flick thresholds for relative mode, with a gap so one flick is one step. */
const RELATIVE_TRIGGER = 0.6;
const RELATIVE_REARM = 0.3;

export interface CircleChange {
  index: number;
  /** +1 clockwise (sharpwards), -1 anticlockwise (flatwards), 0 on release. */
  direction: number;
  /** True when the player let go, which is the moment to confirm the choice. */
  released: boolean;
}

/**
 * Stateful stick-to-circle control. Reports only when the selection actually
 * moves, so callers can drive a haptic detent off each step.
 */
export class CircleSelector {
  private index = 0;
  private engaged = false;
  private armed = true;

  getIndex(): number {
    return this.index;
  }

  setIndex(index: number): void {
    this.index = ((index % CIRCLE_SIZE) + CIRCLE_SIZE) % CIRCLE_SIZE;
  }

  isEngaged(): boolean {
    return this.engaged;
  }

  reset(): void {
    this.engaged = false;
    this.armed = true;
  }

  /**
   * Feed the stick each frame. `held` gates the whole control, so the stick
   * keeps its normal job until the player asks for the circle.
   */
  update(stick: { x: number; y: number }, held: boolean, config: CircleSelectorConfig): CircleChange | null {
    if (!held) {
      if (!this.engaged) return null;
      // Letting go is the cue to confirm what was landed on.
      this.engaged = false;
      this.armed = true;
      return { index: this.index, direction: 0, released: true };
    }

    this.engaged = true;
    const magnitude = Math.hypot(stick.x, stick.y);

    if (config.mode === 'relative') {
      if (Math.abs(stick.x) < RELATIVE_REARM) this.armed = true;
      if (!this.armed || Math.abs(stick.x) < RELATIVE_TRIGGER) return null;
      this.armed = false;
      const direction = stick.x > 0 ? 1 : -1;
      this.setIndex(this.index + direction);
      return { index: this.index, direction, released: false };
    }

    if (magnitude < config.engageMagnitude) return null;

    const target = stickToPosition(stick.x, stick.y);
    const delta = circleDistance(this.index, target);
    if (Math.abs(delta) < HYSTERESIS) return null;

    const previous = this.index;
    this.setIndex(Math.round(target));
    if (this.index === previous) return null;
    return { index: this.index, direction: Math.sign(circleDistance(previous, this.index)), released: false };
  }
}
