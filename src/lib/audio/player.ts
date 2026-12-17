/**
 * Web Audio playback of a lead sheet: strummed guitar voicings, optional
 * metronome click, and optionally the original recording underneath so you
 * can hear whether the detected chords match.
 */
import type { LeadSheet } from '../../types';
import { loadChordLibrary, type ChordPosition } from '../guitar';
import { buildSchedule } from './schedule';
import type { BeatMarker, Schedule } from './schedule';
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
  /** One bar of clicks before the music starts. */
  countIn?: boolean;
  /** Play these bars (0-based, inclusive) over and over until stopped. */
  loop?: { from: number; to: number };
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
    // Chords sound as their guitar shapes, which come from the library.
    await Promise.all([ctx.resume(), loadChordLibrary().catch(() => {})]);
    // Stop (or another play) was pressed while the audio was starting.
    if (token !== this.playToken) return;
    this.onPosition = options.onPosition;

    // A loop plays just its bars, over and over; the recording can't follow it.
    const loop = options.loop;
    const playSheet = loop ? { ...sheet, measures: sheet.measures.slice(loop.from, loop.to + 1) } : sheet;
    const barOffset = loop ? loop.from : 0;
    const original = loop ? undefined : options.original;
    const beatTimes = original?.beatTimes;
    const scheduleOptions = {
      tempo: options.tempo,
      voicingState: options.voicingState,
      customVoicings: options.customVoicings,
      beatTimes,
      bass: true,
    };

    // Seconds from the sheet's first beat to where playback starts: the first
    // time that bar is played (bars can repeat).
    const fromMeasure = loop ? 0 : (options.fromMeasure ?? 0);
    const full = buildSchedule(playSheet, scheduleOptions);
    const offset = full.beats.find((b) => b.measureIndex === fromMeasure)?.time ?? 0;
    const schedule = offset ? buildSchedule(playSheet, { ...scheduleOptions, offset }) : full;

    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);
    this.master = master;

    // One bar of clicks before the music, at the playing tempo.
    const beatLength =
      beatTimes && beatTimes.length > 1 ? (beatTimes[beatTimes.length - 1] - beatTimes[0]) / (beatTimes.length - 1) : 60 / options.tempo;
    const countIn = options.countIn ? sheet.timeSignature.beats * beatLength : 0;
    const start = ctx.currentTime + 0.1 + countIn;
    for (let b = 0; options.countIn && b < sheet.timeSignature.beats; b++) {
      this.click(ctx, master, start - countIn + b * beatLength, b === 0);
    }

    // Ringing chords are cut at the end of a loop pass.
    const passLength = schedule.end;
    this.schedulePass(ctx, master, schedule, start, options, loop ? passLength : null, !!original);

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

    this.trackPosition(start, schedule.beats, loop ? passLength : null, barOffset, schedule.end + 0.3);

    if (loop && passLength > 0.2) {
      // Queue each pass a little before the previous one ends, until Stop.
      const lead = Math.min(1, passLength / 2);
      let next = start + passLength;
      const queue = () => {
        if (token !== this.playToken) return; // stopped or restarted
        this.schedulePass(ctx, master, schedule, next, options, passLength, false);
        next += passLength;
        this.stopTimer = window.setTimeout(queue, Math.max(0, next - lead - ctx.currentTime) * 1000);
      };
      this.stopTimer = window.setTimeout(queue, Math.max(0, next - lead - ctx.currentTime) * 1000);
    } else {
      this.stopTimer = window.setTimeout(() => this.stop(), (start - ctx.currentTime + schedule.end + 0.5) * 1000);
    }
  }

  /** The chords (and metronome) of one schedule, starting at `start`. */
  private schedulePass(
    ctx: AudioContext,
    master: GainNode,
    schedule: Schedule,
    start: number,
    options: PlayOptions,
    cutAt: number | null,
    underRecording: boolean
  ) {
    if (options.chords !== false) {
      const ends = noteEndTimes(schedule);
      const bus = ctx.createGain();
      bus.gain.value = underRecording ? 0.8 : 1;
      bus.connect(master);
      schedule.notes.forEach((ev, i) => {
        const src = ctx.createBufferSource();
        src.buffer = noteBuffer(ctx, ev.midi);
        const g = ctx.createGain();
        g.gain.value = ev.velocity * 0.3;
        src.connect(g).connect(bus);
        src.start(start + ev.time);
        const end = Number.isFinite(ends[i]) ? ends[i] : cutAt;
        if (end !== null) {
          g.gain.setTargetAtTime(0, start + end, 0.015);
          src.stop(start + end + 0.2);
        }
        this.nodes.push(src);
      });
    }
    if (options.metronome) {
      for (const click of schedule.clicks) this.click(ctx, master, start + click.time, click.accent);
    }
  }

  private click(ctx: AudioContext, master: GainNode, t: number, accent: boolean) {
    const osc = ctx.createOscillator();
    osc.frequency.value = accent ? 1500 : 1000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(accent ? 0.35 : 0.2, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.06);
    this.nodes.push(osc);
  }

  /** Report the bar and beat being played; with a loop, `passLength` wraps the time. */
  private trackPosition(start: number, beats: BeatMarker[], passLength: number | null, barOffset: number, end: number) {
    const ctx = getAudioContext();
    let last = -1;
    const tick = () => {
      let t = ctx.currentTime - start;
      if (passLength === null && t > end) return;
      if (passLength !== null && t >= 0) t %= passLength;
      let i = -1;
      while (i + 1 < beats.length && beats[i + 1].time <= t) i++;
      if (t >= 0 && i >= 0 && i !== last) {
        last = i;
        this.onPosition?.({ measureIndex: beats[i].measureIndex + barOffset, beatInMeasure: beats[i].beatInMeasure });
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
