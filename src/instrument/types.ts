/**
 * Normalized controller model.
 *
 * The joy-con-webhid packets are raw and inconsistent (stick axes and
 * orientation arrive as strings, button sets differ per side). Everything
 * downstream of `normalizePacket` works against these types instead.
 */

export type JoyConSide = 'left' | 'right' | 'unknown';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Buttons we care about, unified across both Joy-Cons. */
export interface ButtonState {
  // Left Joy-Con face (d-pad)
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  // Right Joy-Con face
  x: boolean;
  y: boolean;
  a: boolean;
  b: boolean;
  // Shoulders
  l: boolean;
  zl: boolean;
  r: boolean;
  zr: boolean;
  // Rail buttons (exposed when held sideways)
  sl: boolean;
  sr: boolean;
  // Menu
  minus: boolean;
  plus: boolean;
  home: boolean;
  capture: boolean;
  stick: boolean;
}

export const EMPTY_BUTTONS: ButtonState = {
  up: false,
  down: false,
  left: false,
  right: false,
  x: false,
  y: false,
  a: false,
  b: false,
  l: false,
  zl: false,
  r: false,
  zr: false,
  sl: false,
  sr: false,
  minus: false,
  plus: false,
  home: false,
  capture: false,
  stick: false,
};

export interface ControllerSnapshot {
  id: number;
  side: JoyConSide;
  productName: string;
  battery: string | null;
  buttons: ButtonState;
  /** Analog stick, normalized to roughly -1..1 on both axes. */
  stick: { x: number; y: number };
  /** Accelerometer in g. At rest one axis reads ~1. */
  accel: Vec3;
  /** Gyroscope in degrees per second. */
  gyro: Vec3;
  /** Fused orientation in degrees, from the library's Madgwick filter. */
  orientation: { alpha: number; beta: number; gamma: number };
  /**
   * Motion energy, 0..1. Derived from how far total acceleration departs
   * from the 1g resting magnitude, so a still controller reads ~0 and a
   * sharp flick reads ~1. This is what drives note velocity.
   */
  shake: number;
  updatedAt: number;
}

export type ButtonName = keyof ButtonState;
