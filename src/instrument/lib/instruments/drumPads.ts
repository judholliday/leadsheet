import { EMPTY_BUTTONS } from '../../types';
import type { ButtonState, ControllerSnapshot } from '../../types';
import type { DrumKit, DrumVoiceId } from '../audio/drumKit';
import { DEGREE_BUTTONS, SHIFT_BUTTONS, anyPressed } from './melodic';
import type { Instrument, InstrumentEvent } from './types';

export interface DrumPadConfig {
  /** Voices under the four face buttons. */
  pads: DrumVoiceId[];
  /** Voices under the same buttons while the shift button is held. */
  shiftedPads: DrumVoiceId[];
  velocityFromShake: boolean;
  minVelocity: number;
  fixedVelocity: number;
}

export const DEFAULT_DRUM_PADS: DrumPadConfig = {
  pads: ['kick', 'snare', 'closedHat', 'openHat'],
  shiftedPads: ['tomLow', 'tomHigh', 'clap', 'rim'],
  velocityFromShake: true,
  minVelocity: 0.45,
  fixedVelocity: 0.85,
};

/**
 * Drum pads on the face buttons. Uses the same four buttons and shift button
 * as the melodic instrument, so switching between them keeps the fingering.
 */
export class DrumPadsInstrument implements Instrument {
  readonly id = 'drumPads';
  readonly label = 'Drum pads';
  readonly description = 'Face buttons are drum pads. Flick as you press to hit harder.';
  readonly motionDriven = false;

  private kit: DrumKit;
  private config: DrumPadConfig = { ...DEFAULT_DRUM_PADS };
  private prev = new Map<number, ButtonState>();

  constructor(kit: DrumKit) {
    this.kit = kit;
  }

  setConfig(config: DrumPadConfig): void {
    this.config = config;
  }

  getConfig(): DrumPadConfig {
    return this.config;
  }

  private velocityFor(snapshot: ControllerSnapshot): number {
    if (!this.config.velocityFromShake) return this.config.fixedVelocity;
    const floor = this.config.minVelocity;
    return Math.min(1, floor + snapshot.shake * (1 - floor));
  }

  read(snapshot: ControllerSnapshot): InstrumentEvent[] {
    const prev = this.prev.get(snapshot.id) ?? { ...EMPTY_BUTTONS };
    const events: InstrumentEvent[] = [];
    const shifted = anyPressed(snapshot.buttons, SHIFT_BUTTONS);
    const layout = shifted ? this.config.shiftedPads : this.config.pads;
    const buttons = DEGREE_BUTTONS[snapshot.side];

    for (let index = 0; index < buttons.length; index += 1) {
      const button = buttons[index];
      // Drums are one-shots: only the press matters, never the release.
      if (snapshot.buttons[button] && !prev[button]) {
        const voice = layout[index];
        if (!voice) continue;
        events.push({
          kind: 'hit',
          voice,
          key: `${snapshot.id}:${button}`,
          velocity: this.velocityFor(snapshot),
          at: snapshot.updatedAt,
          controllerId: snapshot.id,
        });
      }
    }

    this.prev.set(snapshot.id, { ...snapshot.buttons });
    return events;
  }

  render(event: InstrumentEvent): void {
    if (event.kind !== 'hit') return;
    this.kit.trigger(event.voice as DrumVoiceId, event.velocity);
  }

  allOff(): void {
    this.kit.allOff();
  }

  forget(controllerId: number): void {
    this.prev.delete(controllerId);
  }
}
