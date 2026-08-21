import { EMPTY_BUTTONS } from '../../types';
import type { ButtonState, ControllerSnapshot } from '../../types';
import type { DrumKit, DrumVoiceId } from '../audio/drumKit';
import { DEFAULT_STRIKE_CONFIG, StrikeDetector } from '../gesture/strikeDetector';
import type { StrikeConfig } from '../gesture/strikeDetector';
import { SHIFT_BUTTONS, anyPressed } from './melodic';
import type { Instrument, InstrumentEvent } from './types';

export interface AirDrumConfig extends StrikeConfig {
  /** Voices across the swing arc, left to right. */
  zones: DrumVoiceId[];
  /** Voices across the same arc while the shift button is held. */
  shiftedZones: DrumVoiceId[];
  /** Angular width of each zone in degrees. Wider means less precision needed. */
  zoneWidth: number;
}

export const DEFAULT_AIR_DRUMS: AirDrumConfig = {
  ...DEFAULT_STRIKE_CONFIG,
  zones: ['closedHat', 'snare', 'kick', 'tomLow'],
  shiftedZones: ['openHat', 'clap', 'tomHigh', 'rim'],
  zoneWidth: 30,
};

/**
 * Which zone a roll angle falls into. Pure, so the UI can show a live zone
 * readout while tuning without reaching into the instrument instance.
 */
export function zoneIndexFor(gamma: number, zoneCount: number, zoneWidth: number): number {
  const span = zoneWidth * 2;
  const normalized = Math.max(-1, Math.min(1, gamma / span));
  const index = Math.floor(((normalized + 1) / 2) * zoneCount);
  return Math.max(0, Math.min(zoneCount - 1, index));
}

/**
 * Air drumming: strike downward to trigger, and where you are pointing picks
 * the drum. Roll angle across the swing arc selects the zone, which is what
 * lets one controller cover a kit without any buttons.
 */
export class AirDrumsInstrument implements Instrument {
  readonly id = 'airDrums';
  readonly label = 'Air drums';
  readonly description = 'Strike downward to hit. Roll left and right to pick the drum.';
  readonly motionDriven = true;

  private kit: DrumKit;
  private config: AirDrumConfig = { ...DEFAULT_AIR_DRUMS };
  private detectors = new Map<number, StrikeDetector>();
  private prev = new Map<number, ButtonState>();

  constructor(kit: DrumKit) {
    this.kit = kit;
  }

  setConfig(config: AirDrumConfig): void {
    this.config = config;
    for (const detector of this.detectors.values()) detector.setConfig(config);
  }

  getConfig(): AirDrumConfig {
    return this.config;
  }

  zoneFor(gamma: number): number {
    return zoneIndexFor(gamma, this.config.zones.length, this.config.zoneWidth);
  }

  voiceFor(snapshot: ControllerSnapshot): DrumVoiceId {
    const shifted = anyPressed(snapshot.buttons, SHIFT_BUTTONS);
    const layout = shifted ? this.config.shiftedZones : this.config.zones;
    return layout[this.zoneFor(snapshot.orientation.gamma)] ?? layout[0];
  }

  read(snapshot: ControllerSnapshot): InstrumentEvent[] {
    let detector = this.detectors.get(snapshot.id);
    if (!detector) {
      detector = new StrikeDetector(this.config);
      this.detectors.set(snapshot.id, detector);
    }

    // The zone is read at the moment of the strike, so aiming mid-swing works.
    const strike = detector.update(snapshot.accel, snapshot.updatedAt);
    this.prev.set(snapshot.id, { ...(snapshot.buttons ?? EMPTY_BUTTONS) });
    if (!strike) return [];

    return [
      {
        kind: 'hit',
        voice: this.voiceFor(snapshot),
        key: `${snapshot.id}:air`,
        velocity: strike.velocity,
        at: strike.at,
        controllerId: snapshot.id,
      },
    ];
  }

  render(event: InstrumentEvent): void {
    if (event.kind !== 'hit') return;
    this.kit.trigger(event.voice as DrumVoiceId, event.velocity);
  }

  allOff(): void {
    this.kit.allOff();
  }

  forget(controllerId: number): void {
    this.detectors.delete(controllerId);
    this.prev.delete(controllerId);
  }
}
