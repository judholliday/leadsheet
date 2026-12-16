/**
 * Turn a lead sheet into timed note events (strums + clicks), shared by live
 * playback and by offline rendering of demo audio.
 */
import type { LeadSheet } from '../../types';
import { getSelectedPosition, type ChordPosition } from '../guitar';
import { shapeName } from '../sheet/transpose';
import { playOrder } from '../sheet/form';

export interface NoteEvent {
  time: number;
  midi: number;
  velocity: number;
}

export interface ClickEvent {
  time: number;
  accent: boolean;
}

export interface BeatMarker {
  time: number;
  measureIndex: number;
  beatInMeasure: number;
}

export interface Schedule {
  notes: NoteEvent[];
  clicks: ClickEvent[];
  beats: BeatMarker[];
  /** Time the last beat ends. */
  end: number;
}

export interface ScheduleOptions {
  tempo: number;
  voicingState?: Record<string, number>;
  /** User-defined tab voicings; selection indexes count these first (as in voicingStore). */
  customVoicings?: Record<string, ChordPosition[]>;
  /**
   * Explicit audio times for each beat of the sheet (from analysis), so chords
   * line up with the original recording. Beats past the end are extrapolated.
   */
  beatTimes?: number[];
  /** Start this many seconds after the first beat time (default 0). */
  offset?: number;
  /** Strum pattern: 'beat' strums every beat, 'chord' strums once per chord change. */
  pattern?: 'beat' | 'chord';
  /** Add a low root note on chord changes. */
  bass?: boolean;
}

/** MIDI notes (low to high) for the chosen guitar voicing of a chord. */
export function chordMidi(name: string, voicingIndex = 0, custom: ChordPosition[] = []): number[] {
  const pos = getSelectedPosition(name, { [name]: voicingIndex }, { [name]: custom });
  if (!pos) return [];
  return [...pos.midi].sort((a, b) => a - b);
}

export function buildSchedule(sheet: LeadSheet, options: ScheduleOptions): Schedule {
  const spb = 60 / options.tempo;
  const given = options.beatTimes ?? [];
  const typical =
    given.length > 1 ? (given[given.length - 1] - given[0]) / (given.length - 1) : spb;
  const beatTime = (k: number): number => {
    if (given.length === 0) return k * spb;
    if (k < given.length) return given[k];
    return given[given.length - 1] + (k - given.length + 1) * typical;
  };
  const t0 = given.length ? given[0] : 0;

  const notes: NoteEvent[] = [];
  const clicks: ClickEvent[] = [];
  const beats: BeatMarker[] = [];
  const perBar = sheet.timeSignature.beats;
  let k = 0;

  // Bars in the order they're played, following repeats and endings.
  let previous = -1;
  for (const measureIndex of playOrder(sheet.measures)) {
    const measure = sheet.measures[measureIndex];
    // After a jump (back to a repeat, or past an ending) a tie piece has
    // nothing to continue, so it's played as a new chord.
    const continues = previous === measureIndex - 1;
    previous = measureIndex;
    let beatInMeasure = 0;
    for (const chord of measure.chords) {
      // With a capo the chosen shape is played, raised by the capo.
      const shape = shapeName(chord.name, sheet.capo, sheet.keySignature);
      const voicing = options.voicingState?.[shape] ?? chord.voicingIndex ?? 0;
      const capo = sheet.capo ?? 0;
      const midi = chordMidi(shape, voicing, options.customVoicings?.[shape]).map((m) => m + capo);
      for (let b = 0; b < chord.beats && beatInMeasure < perBar; b++) {
        const time = beatTime(k + beatInMeasure) - t0;
        // A tie piece continues the chord from the previous bar: no new strum accent or bass note.
        const isChange = b === 0 && (!chord.tie || (!continues && beatInMeasure === 0));
        const isDownbeat = beatInMeasure === 0;
        if (midi.length && (options.pattern !== 'chord' || isChange)) {
          // Downstrum: low to high, ~12ms apart; accents on changes and downbeats.
          const vel = isChange ? 0.9 : isDownbeat ? 0.75 : 0.55;
          midi.forEach((m, i) => notes.push({ time: time + i * 0.012, midi: m, velocity: vel }));
        }
        if (options.bass && isChange && midi.length) {
          notes.push({ time, midi: midi[0] - 12 >= 28 ? midi[0] - 12 : midi[0], velocity: 0.8 });
        }
        beatInMeasure++;
      }
    }
    for (let b = 0; b < perBar; b++) {
      const time = beatTime(k + b) - t0;
      clicks.push({ time, accent: b === 0 });
      beats.push({ time, measureIndex, beatInMeasure: b });
    }
    k += perBar;
  }

  const offset = options.offset ?? 0;
  const shift = <T extends { time: number }>(arr: T[]) =>
    arr.filter((e) => e.time >= offset - 1e-6).map((e) => ({ ...e, time: e.time - offset }));
  return {
    notes: shift(notes),
    clicks: shift(clicks),
    beats: shift(beats),
    end: beatTime(k) - t0 - offset,
  };
}
