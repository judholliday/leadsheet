import { describe, expect, it } from 'vitest';
import { getVoicings, mergeVoicings, toPosition } from '../voicingStore';

const shape = (frets: number[], baseFret = 1) => ({ frets, fingers: [0, 0, 0, 0, 0, 0], baseFret, barres: [], midi: [] });
const A = shape([0, 3, 2, 0, 1, 0]);
const B = shape([1, 3, 3, 2, 1, 1], 8);
const C = shape([-1, 3, 5, 5, 5, 3]);

describe('mergeVoicings', () => {
  it('adds the file shapes to yours without duplicates', () => {
    const r = mergeVoicings({ selected: {}, custom: { C: [A, B] } }, {}, { C: [C, A] });
    expect(r.custom.C).toEqual([C, A, B]);
  });

  it('selects the shape the file chose, wherever it ends up', () => {
    const r = mergeVoicings({ selected: {}, custom: { C: [A] } }, { C: 1 }, { C: [C, B] });
    // file chose B (its index 1); merged list is [C, B, A]
    expect(getVoicings('C', r.custom)[r.selected.C].position).toEqual(B);
  });

  it('keeps your own choice pointing at the same shape when the list grows', () => {
    const r = mergeVoicings({ selected: { C: 0 }, custom: { C: [A] } }, {}, { C: [C] });
    expect(getVoicings('C', r.custom)[r.selected.C].position).toEqual(A);
  });

  it('ignores junk in files', () => {
    const r = mergeVoicings({ selected: { G: 2 }, custom: {} }, { C: 'x', D: -1 }, { C: [{ frets: [1, 2] }, 'nope'], E: 5 });
    expect(r).toEqual({ selected: { G: 2 }, custom: {} });
    expect(toPosition({ frets: [0, 0, 0, 0, 0, 0], baseFret: 99 })?.baseFret).toBe(24);
  });
});
