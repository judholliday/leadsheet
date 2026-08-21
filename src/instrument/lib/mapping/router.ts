import type { ControllerSnapshot } from '../../types';
import type { Instrument, InstrumentEvent } from '../instruments/types';

/** Spare buttons that cycle instruments: Home on the right, Capture on the left. */
const SWITCH_BUTTONS = ['home', 'capture'] as const;

export interface RoutedEvent {
  event: InstrumentEvent;
  instrumentId: string;
}

/**
 * Routes each controller's input to whichever instrument that hand is holding.
 *
 * Assignment is per controller rather than global, so one Joy-Con can play
 * drums while the other plays the synth.
 */
export class InstrumentRouter {
  private instruments: Instrument[] = [];
  private byId = new Map<string, Instrument>();
  private assignment = new Map<number, string>();
  private latest = new Map<number, ControllerSnapshot>();
  private prevSwitchDown = new Map<number, boolean>();

  private onEvent: ((routed: RoutedEvent) => void) | null = null;
  private onAssignmentChanged: ((controllerId: number, instrumentId: string, index: number) => void) | null = null;

  /** Subscribe to routing output. Replaces any previous handlers. */
  setHandlers(handlers: {
    /** Fires for every event played, live or otherwise. */
    onEvent?: (routed: RoutedEvent) => void;
    /** Fires when a controller changes instrument, for LEDs and UI. */
    onAssignmentChanged?: (controllerId: number, instrumentId: string, index: number) => void;
  }): void {
    this.onEvent = handlers.onEvent ?? null;
    this.onAssignmentChanged = handlers.onAssignmentChanged ?? null;
  }

  register(instrument: Instrument): void {
    if (this.byId.has(instrument.id)) return;
    this.instruments.push(instrument);
    this.byId.set(instrument.id, instrument);
  }

  list(): Instrument[] {
    return this.instruments;
  }

  get(id: string): Instrument | undefined {
    return this.byId.get(id);
  }

  /**
   * Default assignment when a controller first appears: left hand drums,
   * right hand melody, so a two-Joy-Con setup is immediately useful.
   */
  defaultFor(snapshot: ControllerSnapshot): string {
    if (snapshot.side === 'right') return 'melodic';
    return 'drumPads';
  }

  assignmentFor(controllerId: number): string | undefined {
    return this.assignment.get(controllerId);
  }

  assign(controllerId: number, instrumentId: string): void {
    if (!this.byId.has(instrumentId)) return;
    const previous = this.assignment.get(controllerId);
    if (previous === instrumentId) return;
    // Release anything the old instrument was holding for this hand.
    if (previous) this.byId.get(previous)?.forget(controllerId);
    this.assignment.set(controllerId, instrumentId);
    const index = this.instruments.findIndex((item) => item.id === instrumentId);
    this.onAssignmentChanged?.(controllerId, instrumentId, index);
  }

  cycle(controllerId: number, direction = 1): void {
    const current = this.assignment.get(controllerId);
    const index = this.instruments.findIndex((item) => item.id === current);
    const count = this.instruments.length;
    if (count === 0) return;
    const next = (((index + direction) % count) + count) % count;
    this.assign(controllerId, this.instruments[next].id);
  }

  process(snapshot: ControllerSnapshot): void {
    this.latest.set(snapshot.id, snapshot);

    if (!this.assignment.has(snapshot.id)) {
      this.assign(snapshot.id, this.defaultFor(snapshot));
    }

    // Cycle instruments on the rising edge of the spare button.
    const switchDown = SWITCH_BUTTONS.some((name) => snapshot.buttons[name]);
    if (switchDown && !this.prevSwitchDown.get(snapshot.id)) this.cycle(snapshot.id, 1);
    this.prevSwitchDown.set(snapshot.id, switchDown);

    const instrumentId = this.assignment.get(snapshot.id);
    const instrument = instrumentId ? this.byId.get(instrumentId) : undefined;
    if (!instrument || !instrumentId) return;

    for (const event of instrument.read(snapshot)) {
      instrument.render(event);
      this.onEvent?.({ event, instrumentId });
    }

    this.applyContinuous();
  }

  /** Give each instrument only the controllers currently assigned to it. */
  private applyContinuous(): void {
    for (const instrument of this.instruments) {
      if (!instrument.applyContinuous) continue;
      const owned: ControllerSnapshot[] = [];
      for (const [controllerId, snapshot] of this.latest) {
        if (this.assignment.get(controllerId) === instrument.id) owned.push(snapshot);
      }
      if (owned.length > 0) instrument.applyContinuous(owned);
    }
  }

  allOff(): void {
    for (const instrument of this.instruments) instrument.allOff();
  }

  forget(controllerId: number): void {
    const assigned = this.assignment.get(controllerId);
    if (assigned) this.byId.get(assigned)?.forget(controllerId);
    this.assignment.delete(controllerId);
    this.latest.delete(controllerId);
    this.prevSwitchDown.delete(controllerId);
  }

  reset(): void {
    this.allOff();
    this.latest.clear();
    this.prevSwitchDown.clear();
  }
}
