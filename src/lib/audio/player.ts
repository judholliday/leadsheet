/**
 * Web Audio playback of a lead sheet: strummed guitar voicings, optional
 * metronome click, and optionally the original recording underneath so you
 * can hear whether the detected chords match.
 */
import type { LeadSheet } from '../../types';
import type { ChordPosition } from '../guitar';
import { buildSchedule } from './schedule';
import type { BeatMarker } from './schedule';
import { noteEndTimes, pluck } from './guitarSynth';
import { getAudioContext } from './decode';

export interface PlayOptions {
  tempo: number;
  voicingState?: Record<string, number>;
  /** User-defined tab voicings, listed before the built-in ones. */
  customVoicings?: Record<string, ChordPosition[]>;
  chords?: boolean;
  metronome?: boolean;
  /** Play the source recording too, aligned with these beat times. */
  original?: { buffer: AudioBuffer; beatTimes: number[]; volume?: number };
  /** Start from this measure (0-based). */
  fromMeasure?: number;
  onPosition?: (pos: { measureIndex: number; beatInMeasure: number } | null) => void;
}

const noteBuffers = new Map<number, AudioBuffer>();

function noteBuffer(ctx: BaseAudioContext, midi: number): AudioBuffer {
  let b = noteBuffers.get(midi);
  if (b && b.sampleRate === ctx.sampleRate) return b;
  const data = pluck(midi, ctx.sampleRate);
  b = ctx.createBuffer(1, data.length, ctx.sampleRate);
  b.copyToChannel(data as Float32Array<ArrayBuffer>, 0);
  noteBuffers.set(midi, b);
  return b;
}

export class Player {
  private nodes: AudioScheduledSourceNode[] = [];
  private master: GainNode | null = null;
  private raf = 0;
  private stopTimer = 0;
  private onPosition: PlayOptions['onPosition'];
  /** Bumped by every play() and stop(), so a play() still starting up can tell it was cancelled. */
  private playToken = 0;

  get playing(): boolean {
    return this.master !== null;
  }

  async play(sheet: LeadSheet, options: PlayOptions): Promise<void> {
    this.stop();
    const token = ++this.playToken;
    const ctx = getAudioContext();
    await ctx.resume();
    // Stop (or another play) was pressed while the audio was starting.
    if (token !== this.playToken) return;
    this.onPosition = options.onPosition;

    const original = options.original;
    const beatTimes = original?.beatTimes;

    // Seconds from the sheet's first beat to where playback starts.
    const full = buildSchedule(sheet, { tempo: options.tempo, voicingState: options.voicingState, customVoicings: options.customVoicings, beatTimes, bass: true });
    // The first time that bar is played (bars can repeat).
    const fromMeasure = options.fromMeasure ?? 0;
    const offset = full.beats.find((b) => b.measureIndex === fromMeasure)?.time ?? 0;
    const schedule = buildSchedule(sheet, {
      tempo: options.tempo,
      voicingState: options.voicingState,
      customVoicings: options.customVoicings,
      beatTimes,
      bass: true,
      offset,
    });

    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    this.master = master;
    const start = ctx.currentTime + 0.1;

    if (options.chords !== false) {
      const ends = noteEndTimes(schedule);
      const bus = ctx.createGain();
      bus.gain.value = original ? 0.8 : 1;
      bus.connect(master);
      schedule.notes.forEach((ev, i) => {
        const src = ctx.createBufferSource();
        src.buffer = noteBuffer(ctx, ev.midi);
        const g = ctx.createGain();
        g.gain.value = ev.velocity * 0.3;
        src.connect(g).connect(bus);
        const t = start + ev.time;
        src.start(t);
        if (Number.isFinite(ends[i])) {
          g.gain.setTargetAtTime(0, start + ends[i], 0.015);
          src.stop(start + ends[i] + 0.2);
        }
        this.nodes.push(src);
      });
    }

    if (options.metronome) {
      for (const click of schedule.clicks) {
        const osc = ctx.createOscillator();
        osc.frequency.value = click.accent ? 1500 : 1000;
        const g = ctx.createGain();
        const t = start + click.time;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(click.accent ? 0.35 : 0.2, t + 0.002);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.connect(g).connect(master);
        osc.start(t);
        osc.stop(t + 0.06);
        this.nodes.push(osc);
      }
    }

    if (original && beatTimes?.length) {
      const src = ctx.createBufferSource();
      src.buffer = original.buffer;
      const g = ctx.createGain();
      g.gain.value = original.volume ?? 0.8;
      src.connect(g).connect(master);
      const audioStart = beatTimes[0] + offset;
      src.start(start, Math.max(0, audioStart));
      this.nodes.push(src);
    }

    const totalEnd = schedule.end + 0.3;
    this.trackPosition(start, schedule.beats, totalEnd);
    this.stopTimer = window.setTimeout(() => this.stop(), (totalEnd + 0.2) * 1000);
  }

  private trackPosition(start: number, beats: BeatMarker[], end: number) {
    const ctx = getAudioContext();
    let last = -1;
    const tick = () => {
      const t = ctx.currentTime - start;
      if (t > end) return;
      let i = last < 0 ? 0 : last;
      while (i + 1 < beats.length && beats[i + 1].time <= t) i++;
      if (t >= 0 && i !== last && beats[i]) {
        last = i;
        this.onPosition?.({ measureIndex: beats[i].measureIndex, beatInMeasure: beats[i].beatInMeasure });
      }
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    this.playToken++;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.stopTimer);
    for (const n of this.nodes) {
      try {
        n.stop();
      } catch {
        /* already stopped */
      }
    }
    this.nodes = [];
    if (this.master) {
      this.master.disconnect();
      this.master = null;
      this.onPosition?.(null);
    }
  }
}

/** One shared player, so starting one playback stops any other. */
export const player = new Player();
