/**
 * Song form: section labels, repeats and numbered endings on bars, and the
 * order the bars are played in when the repeats are followed.
 */
import type { Measure, MeasureForm } from '../../types';

export const MAX_REPEAT_TIMES = 8;
export const MAX_ENDING = 4;
export const MAX_SECTION_LENGTH = 40;
export const MAX_LYRICS_LENGTH = 200;

export const SECTION_SUGGESTIONS = ['Intro', 'Verse', 'Pre-Chorus', 'Chorus', 'Bridge', 'Solo', 'Outro', 'A', 'B', 'C'];

const FORM_KEYS = ['section', 'repeatStart', 'repeatEnd', 'ending', 'lyrics'] as const;

/** Just the form markings of a bar (no id or chords), leaving out unset ones. */
export function formOf(measure: Measure | undefined): MeasureForm {
  const form: MeasureForm = {};
  if (!measure) return form;
  if (measure.section) form.section = measure.section;
  if (measure.repeatStart) form.repeatStart = true;
  if (measure.repeatEnd) form.repeatEnd = measure.repeatEnd;
  if (measure.ending) form.ending = measure.ending;
  if (measure.lyrics) form.lyrics = measure.lyrics;
  return form;
}

/**
 * Clean up form markings from a file or from the editor. Returns only valid
 * values; anything else is dropped.
 */
export function sanitizeForm(data: Record<string, unknown>): MeasureForm {
  const form: MeasureForm = {};
  if (typeof data.section === 'string') {
    const section = data.section.trim().slice(0, MAX_SECTION_LENGTH);
    if (section) form.section = section;
  }
  if (data.repeatStart === true) form.repeatStart = true;
  const times = Number(data.repeatEnd);
  if (Number.isInteger(times) && times >= 2) form.repeatEnd = Math.min(times, MAX_REPEAT_TIMES);
  const ending = Number(data.ending);
  if (Number.isInteger(ending) && ending >= 1 && ending <= MAX_ENDING) form.ending = ending;
  if (typeof data.lyrics === 'string') {
    const lyrics = data.lyrics.replace(/\s+/g, ' ').trim().slice(0, MAX_LYRICS_LENGTH);
    if (lyrics) form.lyrics = lyrics;
  }
  return form;
}

/** A bar with its form markings changed. `undefined`/false/'' removes one. */
export function withForm(measure: Measure, updates: Partial<MeasureForm>): Measure {
  const merged: Record<string, unknown> = { ...formOf(measure), ...updates };
  const next: Measure = { id: measure.id, chords: measure.chords, ...sanitizeForm(merged) };
  return next;
}

/** Whether any repeat or ending changes the order bars are played in. */
export function hasRepeats(measures: Measure[]): boolean {
  return measures.some((m) => m.repeatEnd || m.ending);
}

/** Whether the bar has any form marking at all. */
export function hasForm(measure: Measure): boolean {
  return FORM_KEYS.some((key) => measure[key]);
}

/**
 * The order bars are played in, as bar indexes, following repeats and endings.
 *
 * A repeat end (:|) goes back to the latest repeat start (|:), or to the start
 * of the piece or the bar after the previous repeat if there is none, until the
 * passage has been played `repeatEnd` times. A bar under ending N is played only
 * on pass N of the repeat it belongs to. Nested repeats aren't supported.
 */
export function playOrder(measures: Measure[]): number[] {
  const order: number[] = [];
  let start = 0;
  let pass = 1;
  let i = 0;
  /** Whether we got to bar `i` by going back for a repeat. */
  let jumped = false;
  // Every jump back increases `pass`, which is capped, so this always ends;
  // the limit is a safety net against a mistake in the rules above.
  const limit = measures.length * (MAX_REPEAT_TIMES + 1) + 1;

  while (i < measures.length && order.length < limit) {
    const bar = measures[i];

    if (!jumped) {
      if (bar.repeatStart) {
        // A new repeat begins.
        start = i;
        pass = 1;
      } else if (!bar.ending && measures[i - 1]?.ending) {
        // Past the last ending: the repeat it belonged to is over.
        start = i;
        pass = 1;
      }
    }
    jumped = false;

    if (bar.ending && bar.ending !== pass) {
      i++;
      continue;
    }

    order.push(i);

    if (bar.repeatEnd && pass < bar.repeatEnd) {
      pass++;
      i = start;
      jumped = true;
      continue;
    }
    if (bar.repeatEnd && !bar.ending) {
      // Repeat finished; a later :| with no |: goes back to the bar after this.
      start = i + 1;
      pass = 1;
    }
    i++;
  }
  return order;
}

/** For drawing an ending's bracket: where each run of bars under one ending starts and stops. */
export function endingSpan(measures: Measure[], index: number): { start: boolean; end: boolean; closed: boolean } | null {
  const ending = measures[index]?.ending;
  if (!ending) return null;
  const start = measures[index - 1]?.ending !== ending;
  const end = measures[index + 1]?.ending !== ending;
  // An ending that repeats back is closed with a hook at its end; the last ending is left open.
  return { start, end, closed: end && !!measures[index].repeatEnd };
}
