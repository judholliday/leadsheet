import { describe, expect, it } from 'vitest';
import { getSelectedPosition, getVoicings, type ChordPosition } from '..';

const shape = (frets: number[]): ChordPosition => ({ frets, fingers: [0, 0, 0, 0, 0, 0], barres: [], baseFret: 1, midi: [] });

describe('chord-shape list', () => {
  it('lists custom shapes first, then the library ranked by playability', () => {
    const mine = shape([3, 3, 2, 0, 1, 0]);
    const list = getVoicings('C', { C: [mine] });
    expect(list[0]).toEqual({ position: mine, customIndex: 0 });
    const builtIn = list.slice(1);
    expect(builtIn.length).toBeGreaterThan(1);
    expect(builtIn.every((v) => v.customIndex === null)).toBe(true);
    const baseFrets = builtIn.map((v) => v.position.baseFret);
    expect(baseFrets).toEqual([...baseFrets].sort((a, b) => a - b));
  });

  it('gives the same built-in list each time', () => {
    expect(getVoicings('Am', {}).map((v) => v.position)).toEqual(getVoicings('Am', {}).map((v) => v.position));
  });

  it('returns the selected shape, the first when the selection is out of range, or null', () => {
    const list = getVoicings('G', {});
    expect(getSelectedPosition('G', { G: 1 }, {})).toBe(list[1].position);
    expect(getSelectedPosition('G', { G: 99 }, {})).toBe(list[0].position);
    expect(getSelectedPosition('G', {}, {})).toBe(list[0].position);
    expect(getSelectedPosition('Xq7', {}, {})).toBeNull();
  });
});
