import { EMPTY_BUTTONS } from '../../types';
import type { ButtonState, ControllerSnapshot, JoyConSide, Vec3 } from '../../types';

/**
 * The Joy-Con reports several fields as strings ("0.53", "-12.4"). Parse
 * defensively: a malformed field should degrade to 0 rather than poison the
 * audio path with NaN.
 */
function num(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(String(value));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function readVec3(source: unknown): Vec3 {
  const v = (source ?? {}) as Record<string, unknown>;
  return { x: num(v.x), y: num(v.y), z: num(v.z) };
}

export function sideFromProductName(productName: string): JoyConSide {
  const name = productName.toLowerCase();
  if (name.includes('(l)') || name.includes('left')) return 'left';
  if (name.includes('(r)') || name.includes('right')) return 'right';
  return 'unknown';
}

function readButtons(source: unknown): ButtonState {
  const raw = (source ?? {}) as Record<string, unknown>;
  const next: ButtonState = { ...EMPTY_BUTTONS };
  for (const key of Object.keys(next) as (keyof ButtonState)[]) {
    if (key === 'stick') continue;
    next[key] = raw[key] === true;
  }
  // Either side's stick click maps onto the same logical button.
  next.stick = raw.leftStick === true || raw.rightStick === true;
  return next;
}

/**
 * Stick values arrive as strings already scaled to roughly -1..1, but the
 * hardware rests a few percent off centre. Deadzone it so a resting stick
 * does not bend pitch continuously.
 */
const STICK_DEADZONE = 0.15;

function applyDeadzone(value: number): number {
  if (Math.abs(value) < STICK_DEADZONE) return 0;
  const sign = Math.sign(value);
  const scaled = (Math.abs(value) - STICK_DEADZONE) / (1 - STICK_DEADZONE);
  return sign * Math.min(1, scaled);
}

function readStick(packet: Record<string, unknown>, side: JoyConSide): { x: number; y: number } {
  // Left/right specific fields appear in standard full mode; `analogStick` is
  // the simple-HID fallback. Prefer whichever the current mode populated.
  const preferred = side === 'right' ? packet.analogStickRight : packet.analogStickLeft;
  const source = (preferred ?? packet.analogStickLeft ?? packet.analogStickRight ?? packet.analogStick ?? {}) as Record<
    string,
    unknown
  >;
  return {
    x: applyDeadzone(num(source.horizontal)),
    y: applyDeadzone(num(source.vertical)),
  };
}

/** Full-scale deflection for the shake signal, in g above the 1g rest state. */
const SHAKE_CEILING = 1.6;

function computeShake(accel: Vec3): number {
  const magnitude = Math.hypot(accel.x, accel.y, accel.z);
  // Subtract gravity so a stationary controller sits at zero regardless of
  // which way up it is being held.
  const excess = Math.abs(magnitude - 1);
  return Math.min(1, excess / SHAKE_CEILING);
}

export function normalizePacket(
  packet: Record<string, unknown>,
  meta: { id: number; productName: string; side: JoyConSide },
): ControllerSnapshot {
  const accel = readVec3(packet.actualAccelerometer);
  const gyroSource = (packet.actualGyroscope ?? {}) as Record<string, unknown>;
  const orientationSource = (packet.actualOrientation ?? {}) as Record<string, unknown>;
  const battery = (packet.batteryLevel ?? null) as { level?: string } | null;

  return {
    id: meta.id,
    side: meta.side,
    productName: meta.productName,
    battery: battery?.level ?? null,
    buttons: readButtons(packet.buttonStatus),
    stick: readStick(packet, meta.side),
    accel,
    gyro: readVec3(gyroSource.dps),
    orientation: {
      alpha: num(orientationSource.alpha),
      beta: num(orientationSource.beta),
      gamma: num(orientationSource.gamma),
    },
    shake: computeShake(accel),
    updatedAt: performance.now(),
  };
}

/** Nintendo product IDs. Side detection from these is more reliable than the name. */
const PRODUCT_JOYCON_LEFT = 0x2006;
const PRODUCT_JOYCON_RIGHT = 0x2007;

export function sideFromDevice(device: HIDDevice): JoyConSide {
  if (device.productId === PRODUCT_JOYCON_LEFT) return 'left';
  if (device.productId === PRODUCT_JOYCON_RIGHT) return 'right';
  return sideFromProductName(device.productName ?? '');
}
