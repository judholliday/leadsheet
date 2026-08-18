import { EMPTY_BUTTONS } from '../../types';
import type { ButtonName, ButtonState, ControllerSnapshot, JoyConSide } from '../../types';
import { SCALES, degreeToSemitone } from '../music/scales';

/**
 * Anything that can make sound in response to the mapping. Both the built-in
 * Web Audio synth and the Web MIDI bridge implement this, so the mapping
 * layer never needs to know which is active.
 */
export interface SoundSink {
  noteOn(key: string, midi: number, velocity: number): void;
  noteOff(key: string): void;
  setBend(semitones: number): void;
  setCutoffScale(scale: number): void;
  setModulation(cents: number): void;
  setSustain(on: boolean): void;
}

export type TiltAxis = 'beta' | 'gamma';

export interface MappingConfig {
  rootSemitone: number;
  scaleId: string;
  /** Octave of the root, in scientific pitch notation. 4 puts the root at C4. */
  baseOctave: number;
  bendRange: number;
  /** Derive note velocity from how hard the controller was moving. */
  velocityFromShake: boolean;
  /** Velocity floor, so a gentle press is still audible. */
  minVelocity: number;
  /** Velocity used when shake-velocity is disabled. */
  fixedVelocity: number;
  stickToBend: boolean;
  stickToCutoff: boolean;
  tiltToVibrato: boolean;
  tiltAxis: TiltAxis;
  /** Buzz the controller on every note. */
  rumble: boolean;
}

export const DEFAULT_MAPPING: MappingConfig = {
  rootSemitone: 0,
  scaleId: 'major',
  baseOctave: 4,
  bendRange: 2,
  velocityFromShake: true,
  minVelocity: 0.35,
  fixedVelocity: 0.8,
  stickToBend: true,
  stickToCutoff: true,
  tiltToVibrato: true,
  tiltAxis: 'beta',
  rumble: true,
};

/**
 * Face buttons in ascending scale-degree order. Both sides walk the same way
 * around the button diamond (bottom, left, top, right) so muscle memory
 * transfers between the two Joy-Cons.
 */
export const DEGREE_BUTTONS: Record<JoyConSide, ButtonName[]> = {
  left: ['down', 'left', 'up', 'right'],
  right: ['b', 'y', 'x', 'a'],
  unknown: ['down', 'left', 'up', 'right'],
};

/** Held sideways, SL/SR fall under the fingers; L/R work in a grip. */
const SHIFT_BUTTONS: ButtonName[] = ['sr', 'l', 'r'];
const SUSTAIN_BUTTONS: ButtonName[] = ['sl', 'zl', 'zr'];

/** How many degrees the register-shift button jumps. */
export const REGISTER_SHIFT = 4;

const MAX_OCTAVE_SHIFT = 3;
const MAX_VIBRATO_CENTS = 55;

/**
 * Resolve a scale degree to a MIDI note under a given configuration. Exported
 * so the UI can show the live keymap without duplicating the pitch maths.
 * MIDI octaves sit one above scientific pitch notation, hence `baseOctave + 1`.
 */
export function computeDegreeMidi(config: MappingConfig, degree: number, octaveShift = 0): number {
  const scale = (SCALES.find((item) => item.id === config.scaleId) ?? SCALES[0]).semitones;
  const root = 12 * (config.baseOctave + 1) + config.rootSemitone;
  return root + octaveShift * 12 + degreeToSemitone(scale, degree);
}

export interface NoteEvent {
  controllerId: number;
  button: ButtonName;
  midi: number;
  velocity: number;
  degree: number;
  at: number;
}

interface ControllerRuntime {
  prevButtons: ButtonState;
  octaveShift: number;
}

function anyPressed(buttons: ButtonState, names: ButtonName[]): boolean {
  return names.some((name) => buttons[name]);
}

export class MappingEngine {
  private config: MappingConfig = { ...DEFAULT_MAPPING };
  private sinks: SoundSink[] = [];
  private runtime = new Map<number, ControllerRuntime>();
  private latest = new Map<number, ControllerSnapshot>();
  private sustainActive = false;

  /** Fired on every note-on, for UI feedback and haptics. */
  onNote: ((event: NoteEvent) => void) | null = null;

  setConfig(config: MappingConfig): void {
    this.config = config;
  }

  getConfig(): MappingConfig {
    return this.config;
  }

  setSinks(sinks: SoundSink[]): void {
    this.sinks = sinks;
  }

  getOctaveShift(controllerId: number): number {
    return this.runtime.get(controllerId)?.octaveShift ?? 0;
  }

  reset(): void {
    this.runtime.clear();
    this.latest.clear();
    this.sustainActive = false;
  }

  forget(controllerId: number): void {
    const state = this.runtime.get(controllerId);
    if (state) {
      // Release anything this controller was holding before it disappears.
      for (const button of DEGREE_BUTTONS.left.concat(DEGREE_BUTTONS.right)) {
        this.emitNoteOff(`${controllerId}:${button}`);
      }
    }
    this.runtime.delete(controllerId);
    this.latest.delete(controllerId);
  }

  private emitNoteOn(key: string, midi: number, velocity: number): void {
    for (const sink of this.sinks) sink.noteOn(key, midi, velocity);
  }

  private emitNoteOff(key: string): void {
    for (const sink of this.sinks) sink.noteOff(key);
  }

  private degreeToMidi(degree: number, octaveShift: number): number {
    return computeDegreeMidi(this.config, degree, octaveShift);
  }

  private velocityFor(snapshot: ControllerSnapshot): number {
    if (!this.config.velocityFromShake) return this.config.fixedVelocity;
    const floor = this.config.minVelocity;
    return Math.min(1, floor + snapshot.shake * (1 - floor));
  }

  /**
   * Continuous controls are shared across every connected controller, so the
   * most decisive gesture wins rather than the most recent packet.
   */
  private applyContinuous(): void {
    let bendInput = 0;
    let cutoffInput = 0;
    let tilt = 0;

    for (const snapshot of this.latest.values()) {
      if (Math.abs(snapshot.stick.x) > Math.abs(bendInput)) bendInput = snapshot.stick.x;
      if (Math.abs(snapshot.stick.y) > Math.abs(cutoffInput)) cutoffInput = snapshot.stick.y;
      const axis = Math.abs(snapshot.orientation[this.config.tiltAxis]);
      if (axis > tilt) tilt = axis;
    }

    const bend = this.config.stickToBend ? bendInput * this.config.bendRange : 0;
    // Stick up brightens, stick down darkens, centre is unity gain.
    const cutoffScale = this.config.stickToCutoff ? Math.pow(4, cutoffInput) : 1;
    const vibrato = this.config.tiltToVibrato ? Math.min(1, tilt / 60) * MAX_VIBRATO_CENTS : 0;

    for (const sink of this.sinks) {
      sink.setBend(bend);
      sink.setCutoffScale(cutoffScale);
      sink.setModulation(vibrato);
    }
  }

  /** Feed one normalized packet. Safe to call at full controller rate. */
  process(snapshot: ControllerSnapshot): void {
    let state = this.runtime.get(snapshot.id);
    if (!state) {
      state = { prevButtons: { ...EMPTY_BUTTONS }, octaveShift: 0 };
      this.runtime.set(snapshot.id, state);
    }

    this.latest.set(snapshot.id, snapshot);

    const { buttons } = snapshot;
    const prev = state.prevButtons;

    // Octave shift on the rising edge only, so holding does not run away.
    if (buttons.minus && !prev.minus) state.octaveShift = Math.max(-MAX_OCTAVE_SHIFT, state.octaveShift - 1);
    if (buttons.plus && !prev.plus) state.octaveShift = Math.min(MAX_OCTAVE_SHIFT, state.octaveShift + 1);

    // Sustain is global: any controller can hold the pedal down.
    const wantsSustain = [...this.latest.values()].some((snap) => anyPressed(snap.buttons, SUSTAIN_BUTTONS));
    if (wantsSustain !== this.sustainActive) {
      this.sustainActive = wantsSustain;
      for (const sink of this.sinks) sink.setSustain(wantsSustain);
    }

    const shifted = anyPressed(buttons, SHIFT_BUTTONS);
    const degreeButtons = DEGREE_BUTTONS[snapshot.side];

    for (let index = 0; index < degreeButtons.length; index += 1) {
      const button = degreeButtons[index];
      const key = `${snapshot.id}:${button}`;
      const isDown = buttons[button];
      const wasDown = prev[button];

      if (isDown && !wasDown) {
        const degree = index + (shifted ? REGISTER_SHIFT : 0);
        const midi = this.degreeToMidi(degree, state.octaveShift);
        const velocity = this.velocityFor(snapshot);
        this.emitNoteOn(key, midi, velocity);
        this.onNote?.({
          controllerId: snapshot.id,
          button,
          midi,
          velocity,
          degree,
          at: snapshot.updatedAt,
        });
      } else if (!isDown && wasDown) {
        this.emitNoteOff(key);
      }
    }

    state.prevButtons = { ...buttons };
    this.applyContinuous();
  }
}
