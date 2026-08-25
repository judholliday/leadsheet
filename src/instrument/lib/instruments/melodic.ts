import { EMPTY_BUTTONS } from '../../types';
import type { ButtonName, ButtonState, ControllerSnapshot, JoyConSide } from '../../types';
import type { PolySynth } from '../audio/synth';
import { SCALES, degreeToSemitone, midiToName } from '../music/scales';
import { CircleSelector, DEFAULT_CIRCLE_SELECTOR, indexForSemitone, positionForIndex } from '../music/circleOfFifths';
import type { CircleChange, CircleMode, CirclePosition } from '../music/circleOfFifths';
import type { Instrument, InstrumentEvent } from './types';

export type TiltAxis = 'beta' | 'gamma';

export interface MelodicConfig {
  rootSemitone: number;
  scaleId: string;
  /** Octave of the root in scientific pitch notation. 4 puts the root at C4. */
  baseOctave: number;
  bendRange: number;
  velocityFromShake: boolean;
  minVelocity: number;
  fixedVelocity: number;
  stickToBend: boolean;
  stickToCutoff: boolean;
  tiltToVibrato: boolean;
  tiltAxis: TiltAxis;
  /** Hold the stick click to steer the stick around the circle of fifths. */
  keySelectorEnabled: boolean;
  keySelectorMode: CircleMode;
}

export const DEFAULT_MELODIC: MelodicConfig = {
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
  keySelectorEnabled: true,
  keySelectorMode: 'absolute',
};

/**
 * Face buttons in ascending order. Both sides walk the same way around the
 * button diamond (bottom, left, top, right) so fingering transfers between
 * the two Joy-Cons.
 */
export const DEGREE_BUTTONS: Record<JoyConSide, ButtonName[]> = {
  left: ['down', 'left', 'up', 'right'],
  right: ['b', 'y', 'x', 'a'],
  unknown: ['down', 'left', 'up', 'right'],
};

/** Held sideways, SR falls under the finger; L/R work in a grip. */
export const SHIFT_BUTTONS: ButtonName[] = ['sr', 'l', 'r'];
export const SUSTAIN_BUTTONS: ButtonName[] = ['sl', 'zl', 'zr'];

export const REGISTER_SHIFT = 4;
const MAX_OCTAVE_SHIFT = 3;
const MAX_VIBRATO_CENTS = 55;

export function anyPressed(buttons: ButtonState, names: ButtonName[]): boolean {
  return names.some((name) => buttons[name]);
}

/** Resolve a scale degree to a MIDI note. Exported so the UI can show the keymap. */
export function computeDegreeMidi(config: MelodicConfig, degree: number, octaveShift = 0): number {
  const scale = (SCALES.find((item) => item.id === config.scaleId) ?? SCALES[0]).semitones;
  // MIDI octaves sit one above scientific pitch notation, hence baseOctave + 1.
  const root = 12 * (config.baseOctave + 1) + config.rootSemitone;
  return root + octaveShift * 12 + degreeToSemitone(scale, degree);
}

interface ControllerRuntime {
  prevButtons: ButtonState;
  octaveShift: number;
}

export class MelodicInstrument implements Instrument {
  readonly id = 'melodic';
  readonly label = 'Melodic synth';
  readonly description = 'Face buttons play scale degrees; stick bends, tilt adds vibrato.';
  readonly motionDriven = false;

  private synth: PolySynth;
  private config: MelodicConfig = { ...DEFAULT_MELODIC };
  private runtime = new Map<number, ControllerRuntime>();
  private sustainActive = false;
  private circle = new CircleSelector();

  /** Mirrors continuous shaping outward, so MIDI can follow the same gestures. */
  private onContinuous: ((bend: number, cutoffScale: number, modCents: number) => void) | null = null;

  setContinuousListener(listener: ((bend: number, cutoffScale: number, modCents: number) => void) | null): void {
    this.onContinuous = listener;
  }

  constructor(synth: PolySynth) {
    this.synth = synth;
  }

  setConfig(config: MelodicConfig): void {
    // Keep the circle in step when the root is changed from the UI instead.
    if (config.rootSemitone !== this.config.rootSemitone) {
      this.circle.setIndex(indexForSemitone(config.rootSemitone));
    }
    this.config = config;
  }

  /** Fires on every step around the circle, and again on release. */
  private onKeyChange: ((controllerId: number, change: CircleChange, position: CirclePosition) => void) | null = null;

  setKeyChangeListener(
    listener: ((controllerId: number, change: CircleChange, position: CirclePosition) => void) | null,
  ): void {
    this.onKeyChange = listener;
  }

  isSelectingKey(): boolean {
    return this.circle.isEngaged();
  }

  getOctaveShift(controllerId: number): number {
    return this.runtime.get(controllerId)?.octaveShift ?? 0;
  }

  private velocityFor(snapshot: ControllerSnapshot): number {
    if (!this.config.velocityFromShake) return this.config.fixedVelocity;
    const floor = this.config.minVelocity;
    return Math.min(1, floor + snapshot.shake * (1 - floor));
  }

  read(snapshot: ControllerSnapshot): InstrumentEvent[] {
    let state = this.runtime.get(snapshot.id);
    if (!state) {
      state = { prevButtons: { ...EMPTY_BUTTONS }, octaveShift: 0 };
      this.runtime.set(snapshot.id, state);
    }

    const events: InstrumentEvent[] = [];
    const { buttons } = snapshot;
    const prev = state.prevButtons;

    // Holding the stick click turns the stick into a key selector. Gating it
    // behind a button keeps pitch bend available the rest of the time.
    if (this.config.keySelectorEnabled) {
      const change = this.circle.update(snapshot.stick, buttons.stick, {
        ...DEFAULT_CIRCLE_SELECTOR,
        mode: this.config.keySelectorMode,
      });
      if (change) {
        const position = positionForIndex(change.index);
        // Applied here as well as reported, so the very next note is in the
        // new key rather than waiting for a render to come back around.
        this.config = { ...this.config, rootSemitone: position.semitone };
        this.onKeyChange?.(snapshot.id, change, position);
      }
    }

    // Octave shift on the rising edge only, so holding does not run away.
    if (buttons.minus && !prev.minus) state.octaveShift = Math.max(-MAX_OCTAVE_SHIFT, state.octaveShift - 1);
    if (buttons.plus && !prev.plus) state.octaveShift = Math.min(MAX_OCTAVE_SHIFT, state.octaveShift + 1);

    // Sustain is a live control rather than a recorded event.
    const wantsSustain = anyPressed(buttons, SUSTAIN_BUTTONS);
    if (wantsSustain !== this.sustainActive) {
      this.sustainActive = wantsSustain;
      this.synth.setSustain(wantsSustain);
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
        const midi = computeDegreeMidi(this.config, degree, state.octaveShift);
        events.push({
          kind: 'noteOn',
          voice: midiToName(midi),
          key,
          midi,
          velocity: this.velocityFor(snapshot),
          at: snapshot.updatedAt,
          controllerId: snapshot.id,
        });
      } else if (!isDown && wasDown) {
        events.push({
          kind: 'noteOff',
          voice: '',
          key,
          velocity: 0,
          at: snapshot.updatedAt,
          controllerId: snapshot.id,
        });
      }
    }

    state.prevButtons = { ...buttons };
    return events;
  }

  render(event: InstrumentEvent): void {
    if (event.kind === 'noteOn' && event.midi !== undefined) {
      this.synth.noteOn(event.key, event.midi, event.velocity);
    } else if (event.kind === 'noteOff') {
      this.synth.noteOff(event.key);
    }
  }

  /** Continuous controls are shared: the most decisive gesture wins. */
  applyContinuous(snapshots: ControllerSnapshot[]): void {
    let bendInput = 0;
    let cutoffInput = 0;
    let tilt = 0;

    // While the stick is picking a key it must not also bend pitch.
    const selecting = this.circle.isEngaged();

    for (const snapshot of snapshots) {
      if (selecting) break;
      if (Math.abs(snapshot.stick.x) > Math.abs(bendInput)) bendInput = snapshot.stick.x;
      if (Math.abs(snapshot.stick.y) > Math.abs(cutoffInput)) cutoffInput = snapshot.stick.y;
      const axis = Math.abs(snapshot.orientation[this.config.tiltAxis]);
      if (axis > tilt) tilt = axis;
    }

    const bend = this.config.stickToBend ? bendInput * this.config.bendRange : 0;
    // Stick up brightens, stick down darkens, centre is unity gain.
    const cutoffScale = this.config.stickToCutoff ? Math.pow(4, cutoffInput) : 1;
    const modCents = this.config.tiltToVibrato ? Math.min(1, tilt / 60) * MAX_VIBRATO_CENTS : 0;

    this.synth.setBend(bend);
    this.synth.setCutoffScale(cutoffScale);
    this.synth.setModulation(modCents);
    this.onContinuous?.(bend, cutoffScale, modCents);
  }

  allOff(): void {
    this.synth.allNotesOff();
  }

  forget(controllerId: number): void {
    for (const button of DEGREE_BUTTONS.left.concat(DEGREE_BUTTONS.right)) {
      this.synth.noteOff(`${controllerId}:${button}`);
    }
    this.runtime.delete(controllerId);
    this.circle.reset();
  }
}
