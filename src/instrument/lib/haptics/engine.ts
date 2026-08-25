import { getPattern } from './patterns';
import type { HapticPattern } from './patterns';

export type RumbleSender = (controllerId: number, lowHz: number, highHz: number, amplitude: number) => void;

/** Scheduler resolution. Must be finer than the shortest step in a pattern. */
const TICK_MS = 8;

interface Timeline {
  pattern: HapticPattern;
  stepIndex: number;
  stepEndsAt: number;
  /** False until the current step's rumble command has gone to the hardware. */
  stepSent: boolean;
}

/**
 * Plays haptic patterns on controllers.
 *
 * Every rumble command is an HID output report, so this drives them from one
 * timer and only writes on step boundaries rather than every frame - firing
 * per-packet would flood the Bluetooth link and make the haptics lag behind
 * the playing they are meant to describe.
 */
export class HapticEngine {
  private send: RumbleSender;
  private timelines = new Map<number, Timeline>();
  private timer: number | null = null;
  private enabled = true;
  private intensity = 1;

  constructor(send: RumbleSender) {
    this.send = send;
  }

  start(): void {
    if (this.timer !== null) return;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    for (const controllerId of [...this.timelines.keys()]) this.cancel(controllerId);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      for (const controllerId of [...this.timelines.keys()]) this.cancel(controllerId);
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  /** Global scale on every cue, so the whole vocabulary softens together. */
  setIntensity(intensity: number): void {
    this.intensity = Math.max(0, Math.min(1, intensity));
  }

  /**
   * Start a cue on one controller. A cue in progress is only displaced by one
   * of equal or higher priority, so incidental ticks cannot swallow a
   * deliberate signal.
   */
  play(controllerId: number, patternId: string): void {
    if (!this.enabled) return;
    const pattern = getPattern(patternId);
    if (!pattern || pattern.steps.length === 0) return;

    const current = this.timelines.get(controllerId);
    if (current && current.pattern.priority > pattern.priority) return;

    this.timelines.set(controllerId, {
      pattern,
      stepIndex: 0,
      stepEndsAt: performance.now() + pattern.steps[0].durationMs,
      stepSent: false,
    });
  }

  cancel(controllerId: number): void {
    this.timelines.delete(controllerId);
    this.send(controllerId, 160, 320, 0);
  }

  private tick(): void {
    const now = performance.now();

    for (const [controllerId, timeline] of [...this.timelines]) {
      const step = timeline.pattern.steps[timeline.stepIndex];

      if (!timeline.stepSent) {
        this.send(controllerId, step.lowHz, step.highHz, step.amplitude * this.intensity);
        timeline.stepSent = true;
        continue;
      }

      if (now < timeline.stepEndsAt) continue;

      const nextIndex = timeline.stepIndex + 1;
      if (nextIndex >= timeline.pattern.steps.length) {
        this.timelines.delete(controllerId);
        this.send(controllerId, step.lowHz, step.highHz, 0);
        continue;
      }

      timeline.stepIndex = nextIndex;
      timeline.stepEndsAt = now + timeline.pattern.steps[nextIndex].durationMs;
      timeline.stepSent = false;
    }
  }
}
