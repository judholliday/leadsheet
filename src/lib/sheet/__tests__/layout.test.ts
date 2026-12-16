import { describe, expect, it } from 'vitest';
import type { Measure } from '../../../types';
import {
  appendChords,
  fullChordBeats,
  insertChordInBar,
  relayout,
  removeChordFromSheet,
  updateChordInSheet,
} from '../layout';

/** Bars as strings: "C4 G2~" where ~ marks a tie piece. */
const show = (measures: Measure[]) =>
  measures.map((m) => m.chords.map((c) => `${c.name}${c.beats}${c.tie ? '~' : ''}`).join(' '));

const chord = (name: string, beats: number) => ({ name, beats, voicingIndex: 0 });
const empty: Measure[] = [{ id: 'm0', chords: [] }];
const add = (measures: Measure[], ...list: [string, number][]) =>
  appendChords(measures, 4, list.map(([n, b]) => chord(n, b)));

describe('appendChords', () => {
  it('fills bars and leaves an empty bar to add to', () => {
    expect(show(add(empty, ['C', 2], ['G', 2], ['Am', 4]))).toEqual(['C2 G2', 'Am4', '']);
  });

  it('continues a chord over the barline instead of overfilling the bar', () => {
    expect(show(add(empty, ['C', 3], ['G', 4]))).toEqual(['C3 G1', 'G3~']);
    expect(show(add(empty, ['C', 10]))).toEqual(['C4', 'C4~', 'C2~']);
  });

  it('adds after the last chord even when empty bars were added', () => {
    const sheet = add([...empty, { id: 'm1', chords: [] }, { id: 'm2', chords: [] }], ['C', 4]);
    expect(show(add(sheet, ['G', 4]))).toEqual(['C4', 'G4', '']);
  });
});

describe('insertChordInBar', () => {
  it('uses the empty beats of the bar', () => {
    const sheet = add(empty, ['C', 2]);
    const next = add(sheet, ['G', 4]); // C2 G2 | G2~
    const gapped = removeChordFromSheet(next, 4, next[0].chords[1].id); // C2 _2 | _
    expect(show(insertChordInBar(gapped, 4, 0, chord('F', 2)))).toEqual(['C2 F2', '']);
  });

  it('moves later chords along when the bar is full', () => {
    const sheet = add(empty, ['C', 4], ['Am', 4]);
    expect(show(insertChordInBar(sheet, 4, 0, chord('F', 4)))).toEqual(['C4', 'F4', 'Am4', '']);
  });

  it('splits a chord that runs on past the bar', () => {
    const sheet = add(empty, ['C', 3], ['G7', 4], ['Am', 4]); // C3 G7 1 | G7 3~ Am1 | Am3~
    expect(show(insertChordInBar(sheet, 4, 0, chord('F', 2)))).toEqual(['C3 G71', 'F2 G72', 'G71~ Am3', 'Am1~']);
  });

  it('adds to an empty bar after a gap', () => {
    const sheet = add([...empty, { id: 'm1', chords: [] }, { id: 'm2', chords: [] }], ['C', 4]);
    expect(show(insertChordInBar(sheet, 4, 2, chord('G', 2)))).toEqual(['C4', '', 'G2']);
  });
});

describe('updateChordInSheet and removeChordFromSheet', () => {
  it('lengthening a chord uses the gap after it, then moves later chords', () => {
    const sheet = add(empty, ['C', 2], ['G', 2], ['Am', 4]);
    const gapped = removeChordFromSheet(sheet, 4, sheet[0].chords[1].id); // C2 _2 | Am4
    expect(show(updateChordInSheet(gapped, 4, gapped[0].chords[0].id, { beats: 4 }))).toEqual(['C4', 'Am4', '']);
    expect(show(updateChordInSheet(gapped, 4, gapped[0].chords[0].id, { beats: 6 }))).toEqual(['C4', 'C2~ Am2', 'Am2~']);
  });

  it('shortening or removing a chord leaves a gap instead of pulling chords back', () => {
    const sheet = add(empty, ['C', 4], ['Am', 4]);
    expect(show(updateChordInSheet(sheet, 4, sheet[0].chords[0].id, { beats: 2 }))).toEqual(['C2', 'Am4', '']);
    expect(show(removeChordFromSheet(sheet, 4, sheet[0].chords[0].id))).toEqual(['', 'Am4', '']);
  });

  it('edits a tied chord as one chord', () => {
    const sheet = add(empty, ['C', 6], ['G', 2]); // C4 | C2~ G2
    expect(fullChordBeats(sheet, 0, sheet[0].chords[0].id)).toBe(6);
    expect(show(updateChordInSheet(sheet, 4, sheet[0].chords[0].id, { name: 'F' }))).toEqual(['F4', 'F2~ G2', '']);
    expect(show(removeChordFromSheet(sheet, 4, sheet[0].chords[0].id))).toEqual(['', 'G2', '']);
  });
});

describe('relayout', () => {
  it('re-cuts bars for a new time signature, keeping each chord’s length', () => {
    const sheet = add(empty, ['C', 4], ['Am', 4]);
    expect(show(relayout(sheet, 4, 3))).toEqual(['C3', 'C1~ Am2', 'Am2~']);
  });

  it('repairs overfull bars from older sheets', () => {
    const old: Measure[] = [{ id: 'a', chords: [{ id: 'x', ...chord('C', 3) }, { id: 'y', ...chord('G', 4) }] }];
    expect(show(relayout(old, 4, 4))).toEqual(['C3 G1', 'G3~']);
  });
});
