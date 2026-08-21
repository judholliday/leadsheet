import type { ControllerSnapshot } from '../../types';

/**
 * A discrete musical event produced by playing a controller.
 *
 * Instruments deliberately split reading input from making sound: `read`
 * turns controller motion into these events, and `render` turns an event into
 * audio. Because the two halves are separate, a looper can record the events
 * and replay them through `render` later - which also means what gets recorded
 * is the performance, not audio, so quantization stays non-destructive and a
 * pattern can be replayed through a different instrument than it was played on.
 */
export interface InstrumentEvent {
  kind: 'noteOn' | 'noteOff' | 'hit';
  /** What sounds: a drum voice id, or a pitch label for melodic instruments. */
  voice: string;
  /** Pairs a noteOn with its noteOff. Unused for one-shot hits. */
  key: string;
  midi?: number;
  velocity: number;
  /** performance.now() when the player triggered it. */
  at: number;
  controllerId: number;
}

export interface Instrument {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  /** Whether this instrument reacts to motion, so the UI can hint at tuning. */
  readonly motionDriven: boolean;

  /** Turn one controller packet into discrete events. Owns its edge detection. */
  read(snapshot: ControllerSnapshot): InstrumentEvent[];

  /** Make an event audible. Also the looper's playback entry point. */
  render(event: InstrumentEvent): void;

  /** Continuous shaping (bend, filter, vibrato) that is not a discrete event. */
  applyContinuous?(snapshots: ControllerSnapshot[]): void;

  /** Silence everything currently sounding. */
  allOff(): void;

  /** Forget per-controller state when a controller goes away or is reassigned. */
  forget(controllerId: number): void;
}
