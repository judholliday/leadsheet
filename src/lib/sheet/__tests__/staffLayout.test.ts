import { describe, expect, it } from 'vitest';
import type { Measure } from '../../../types';
import { barsPerLineFor, fitLabel, headerWidth, layoutStaff, staggered } from '../staffLayout';

const chord = (name: string, beats: number, tie = false) => ({ id: name + beats, name, beats, voicingIndex: 0, ...(tie ? { tie } : {}) });
const size = { width: 800, space: 10, barsPerLine: 4 };

describe('layoutStaff', () => {
  it('lays bars out in lines, the first of each line after the clef, key and time', () => {
    const bars = layoutStaff(Array.from({ length: 6 }, (_, i) => ({ id: `${i}`, chords: [] })), 4, 'D', size);
    expect(bars.map((b) => b.line)).toEqual([0, 0, 0, 0, 1, 1]);
    expect(bars[4]).toMatchObject({ isLineStart: true, x: 0, startX: headerWidth('D', 10) });
    expect(bars[5]).toMatchObject({ isLineEnd: true, isLast: true });
    expect(bars[3].isLineEnd).toBe(true);
  });

  it('places chords on their beats and draws a slash for each beat with a chord', () => {
    const [bar] = layoutStaff([{ id: 'a', chords: [chord('C', 1), chord('G', 2)] }], 4, 'C', size);
    expect(bar.chords.map((c) => c.x - bar.contentX)).toEqual([0, bar.beatWidth]);
    expect(bar.slashX).toHaveLength(3);
    expect(bar.slashX[0]).toBeCloseTo(bar.contentX + bar.beatWidth / 2);
  });

  it('makes room inside the bar for repeat signs', () => {
    const plain: Measure = { id: 'a', chords: [] };
    const repeated: Measure = { id: 'b', chords: [], repeatStart: true, repeatEnd: 2 };
    const [a, b] = layoutStaff([plain, repeated], 4, 'C', { ...size, barsPerLine: 2 });
    const [, b2] = layoutStaff([plain, plain], 4, 'C', { ...size, barsPerLine: 2 });
    expect(b.contentX).toBeGreaterThan(b2.contentX);
    expect(b.beatWidth).toBeLessThan(b2.beatWidth);
    expect(b.contentX + 4 * b.beatWidth).toBeLessThan(b.x + b.width);
    expect(a.beatWidth).toBe(b2.beatWidth);
  });
});

describe('barsPerLineFor', () => {
  it('fits up to four bars, fewer on narrow screens, and never none', () => {
    expect(barsPerLineFor(900, 4, 'C', 9)).toBe(4);
    expect(barsPerLineFor(340, 4, 'C', 9)).toBeLessThan(4);
    expect(barsPerLineFor(100, 4, 'C', 9)).toBe(1);
  });
});

describe('chord labels', () => {
  it('shrinks a label to fit, and turns a held-over chord that still does not fit into a dash', () => {
    expect(fitLabel(chord('C', 4), 100, [15, 12], 0.6)).toEqual({ text: 'C', size: 15, fits: true });
    expect(fitLabel(chord('Cmaj7', 1), 40, [15, 12], 0.6)).toMatchObject({ size: 12, fits: true });
    expect(fitLabel(chord('Cmaj7#11', 1, true), 10, [15, 12], 0.6)).toEqual({ text: '–', size: 15, fits: true });
    expect(fitLabel(chord('Cmaj7#11', 1), 10, [15, 12], 0.6).fits).toBe(false);
  });

  it('lifts every other label only in a crowded bar', () => {
    const fits = { text: 'C', size: 12, fits: true };
    const crowded = { ...fits, fits: false };
    expect(staggered([fits, fits, fits])).toEqual([false, false, false]);
    expect(staggered([fits, crowded, fits])).toEqual([false, true, false]);
  });
});
