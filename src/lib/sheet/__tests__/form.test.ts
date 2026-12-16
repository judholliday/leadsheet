import { describe, expect, it } from 'vitest';
import type { Measure, MeasureForm } from '../../../types';
import { endingSpan, hasRepeats, playOrder, sanitizeForm, withForm } from '../form';
import { appendChords, insertChordInBar, relayout } from '../layout';
import { sanitizeLeadSheet } from '../validate';
import { buildSchedule } from '../../audio/schedule';

/** Bars with form markings; `null` for a plain bar. */
const bars = (...forms: (MeasureForm | null)[]): Measure[] =>
  forms.map((form, i) => ({ id: `m${i}`, chords: [], ...(form ?? {}) }));

/** Play order as 1-based bar numbers, which reads more like a score. */
const order = (measures: Measure[]) => playOrder(measures).map((i) => i + 1);

describe('playOrder', () => {
  it('plays straight through with no repeats', () => {
    expect(order(bars(null, null, null))).toEqual([1, 2, 3]);
  });

  it('repeats from the repeat start', () => {
    expect(order(bars(null, { repeatStart: true }, { repeatEnd: 2 }, null))).toEqual([1, 2, 3, 2, 3, 4]);
  });

  it('repeats from the start of the piece when there is no repeat start', () => {
    expect(order(bars(null, { repeatEnd: 2 }, null))).toEqual([1, 2, 1, 2, 3]);
  });

  it('plays a passage the number of times asked', () => {
    expect(order(bars({ repeatStart: true }, { repeatEnd: 3 }))).toEqual([1, 2, 1, 2, 1, 2]);
  });

  it('takes the first ending, then the second', () => {
    const sheet = bars({ repeatStart: true }, null, { ending: 1, repeatEnd: 2 }, { ending: 2 }, null);
    expect(order(sheet)).toEqual([1, 2, 3, 1, 2, 4, 5]);
  });

  it('handles endings several bars long', () => {
    const sheet = bars(null, { ending: 1 }, { ending: 1, repeatEnd: 2 }, { ending: 2 }, { ending: 2 }, null);
    expect(order(sheet)).toEqual([1, 2, 3, 1, 4, 5, 6]);
  });

  it('handles three endings', () => {
    const sheet = bars(null, { ending: 1, repeatEnd: 3 }, { ending: 2, repeatEnd: 3 }, { ending: 3 });
    expect(order(sheet)).toEqual([1, 2, 1, 3, 1, 4]);
  });

  it('a later repeat with no start goes back to just after the previous repeat', () => {
    const sheet = bars(null, { repeatEnd: 2 }, null, { repeatEnd: 2 });
    expect(order(sheet)).toEqual([1, 2, 1, 2, 3, 4, 3, 4]);
  });

  it('a repeat after endings goes back to the bar after the endings', () => {
    const sheet = bars(null, { ending: 1, repeatEnd: 2 }, { ending: 2 }, null, { repeatEnd: 2 });
    expect(order(sheet)).toEqual([1, 2, 1, 3, 4, 5, 4, 5]);
  });

  it('starts a second repeat at its own repeat start', () => {
    const sheet = bars({ repeatStart: true }, { repeatEnd: 2 }, { repeatStart: true }, { repeatEnd: 2 });
    expect(order(sheet)).toEqual([1, 2, 1, 2, 3, 4, 3, 4]);
  });

  it('skips an ending that no pass reaches instead of looping', () => {
    expect(order(bars(null, { ending: 3 }, null))).toEqual([1, 3]);
  });
});

describe('form markings', () => {
  it('cleans up values from a file', () => {
    expect(sanitizeForm({ section: '  Verse ', repeatStart: true, repeatEnd: 3, ending: 2 })).toEqual({
      section: 'Verse',
      repeatStart: true,
      repeatEnd: 3,
      ending: 2,
    });
    expect(sanitizeForm({ section: ' ', repeatStart: 'yes', repeatEnd: 1, ending: 9 })).toEqual({});
    expect(sanitizeForm({ repeatEnd: 50 })).toEqual({ repeatEnd: 8 });
  });

  it('sets and clears markings on a bar', () => {
    const bar: Measure = { id: 'a', chords: [], section: 'A', repeatEnd: 2 };
    expect(withForm(bar, { section: '', repeatStart: true })).toEqual({ id: 'a', chords: [], repeatStart: true, repeatEnd: 2 });
    expect(withForm(bar, { repeatEnd: undefined })).toEqual({ id: 'a', chords: [], section: 'A' });
  });

  it('knows when the form changes the playing order', () => {
    expect(hasRepeats(bars({ section: 'A' }, { repeatStart: true }))).toBe(false);
    expect(hasRepeats(bars(null, { repeatEnd: 2 }))).toBe(true);
    expect(hasRepeats(bars({ ending: 1 }))).toBe(true);
  });

  it('marks where ending brackets start, stop and close', () => {
    const sheet = bars(null, { ending: 1 }, { ending: 1, repeatEnd: 2 }, { ending: 2 });
    expect(endingSpan(sheet, 0)).toBeNull();
    expect(endingSpan(sheet, 1)).toEqual({ start: true, end: false, closed: false });
    expect(endingSpan(sheet, 2)).toEqual({ start: false, end: true, closed: true });
    expect(endingSpan(sheet, 3)).toEqual({ start: true, end: true, closed: false });
  });
});

describe('form markings through edits', () => {
  const chord = (name: string, beats: number) => ({ name, beats, voicingIndex: 0 });

  it('stay on their bar when chords move along', () => {
    let sheet = appendChords(bars(null), 4, [chord('C', 4), chord('G', 4)]);
    sheet[1] = withForm(sheet[1], { section: 'Chorus', repeatEnd: 2 });
    // Bar 1 is full, so F goes into bar 2 and G moves on to bar 3.
    sheet = insertChordInBar(sheet, 4, 0, chord('F', 4));
    expect(sheet.map((m) => m.chords[0]?.name)).toEqual(['C', 'F', 'G', undefined]);
    expect(sheet[1]).toMatchObject({ section: 'Chorus', repeatEnd: 2 });
    expect(sheet[2].section).toBeUndefined();
  });

  it('move with the music when the time signature changes', () => {
    // Four bars of 4/4 become eight bars of 2/4.
    const sheet = appendChords(bars(null, null, null, null), 4, [chord('C', 16)]);
    sheet[2] = withForm(sheet[2], { section: 'B', repeatStart: true });
    sheet[3] = withForm(sheet[3], { repeatEnd: 2 });
    const twoFour = relayout(sheet, 4, 2);
    expect(twoFour[4]).toMatchObject({ section: 'B', repeatStart: true });
    expect(twoFour[7]).toMatchObject({ repeatEnd: 2 });
    expect(twoFour.filter((m) => m.section || m.repeatStart || m.repeatEnd)).toHaveLength(2);
  });

  it('are read from a saved file', () => {
    const sheet = sanitizeLeadSheet({
      measures: [
        { chords: [{ name: 'C', beats: 4 }], section: 'Verse', repeatStart: true },
        { chords: [{ name: 'G', beats: 4 }], repeatEnd: 2, ending: 1, junk: 1 },
      ],
    });
    expect(sheet?.measures[0]).toMatchObject({ section: 'Verse', repeatStart: true });
    expect(sheet?.measures[1]).toMatchObject({ repeatEnd: 2, ending: 1 });
    expect(sheet?.measures[1]).not.toHaveProperty('junk');
  });
});

describe('playback follows the form', () => {
  const sheet = (measures: Measure[]) => ({
    title: '',
    keySignature: 'C',
    timeSignature: { beats: 4, noteValue: 4 },
    measures,
  });
  const bar = (name: string, form: MeasureForm = {}, tie = false): Measure => ({
    id: name,
    chords: [{ id: name, name, beats: 4, voicingIndex: 0, ...(tie ? { tie: true } : {}) }],
    ...form,
  });

  it('plays the bars in repeat order and takes longer', () => {
    const schedule = buildSchedule(sheet([bar('C'), bar('G', { ending: 1, repeatEnd: 2 }), bar('F', { ending: 2 })]), {
      tempo: 60,
    });
    const bars = schedule.beats.filter((b) => b.beatInMeasure === 0).map((b) => b.measureIndex);
    expect(bars).toEqual([0, 1, 0, 2]);
    expect(schedule.end).toBe(16);
  });

  it('strums a tied chord again after jumping back to it', () => {
    // The second bar continues C from the first; on the repeat it's reached by a jump.
    const measures = [bar('C'), { ...bar('C', { repeatStart: true, repeatEnd: 2 }, true), id: 'c2' }];
    const schedule = buildSchedule(sheet(measures), { tempo: 60, pattern: 'chord' });
    const strumTimes = [...new Set(schedule.notes.map((n) => Math.round(n.time)))];
    // Strummed at the start, not at bar 2 (a continuation), but again when the repeat jumps back.
    expect(strumTimes).toEqual([0, 8]);
  });
});
