import { describe, expect, it } from 'vitest';
import { semitonesBetween, transposeChord, transposeKey, transposeSheet } from '../transpose';

describe('transpose', () => {
  it('spells chords for the key they land in', () => {
    expect(transposeChord('C', 2, 'D')).toBe('D');
    expect(transposeChord('Am7', 1, 'Bb')).toBe('Bbm7');
    expect(transposeChord('Am7', 1, 'B')).toBe('A#m7');
    expect(transposeChord('C/E', 3, 'Eb')).toBe('Eb/G');
    expect(transposeChord('F#m7b5', -1, 'F')).toBe('Fm7b5');
    expect(transposeChord('Bbmaj7', 2, 'C')).toBe('Cmaj7');
  });

  it('keeps the suffix untouched', () => {
    expect(transposeChord('Gsus4', 5, 'C')).toBe('Csus4');
    expect(transposeChord('E7#9', -4, 'C')).toBe('C7#9');
    expect(transposeChord('Dbadd9', 1, 'D')).toBe('Dadd9');
  });

  it('moves keys and picks F# or Gb by what the sheet used', () => {
    expect(transposeKey('C', 7)).toBe('G');
    expect(transposeKey('C', -2)).toBe('Bb');
    expect(transposeKey('E', 2)).toBe('F#');
    expect(transposeKey('Ab', -2)).toBe('Gb');
    expect(transposeKey('B', 1)).toBe('C');
  });

  it('finds the shorter way between keys', () => {
    expect(semitonesBetween('C', 'G')).toBe(-5);
    expect(semitonesBetween('C', 'F')).toBe(5);
    expect(semitonesBetween('G', 'C')).toBe(5);
    expect(semitonesBetween('C', 'F#')).toBe(6);
  });

  it('transposes a whole sheet', () => {
    const sheet = {
      title: 't', keySignature: 'G', timeSignature: { beats: 4, noteValue: 4 },
      measures: [{ id: 'a', chords: [{ id: '1', name: 'G', beats: 4, voicingIndex: 2 }, { id: '2', name: 'D/F#', beats: 4, voicingIndex: 0, tie: true }] }],
    };
    const out = transposeSheet(sheet, -2);
    expect(out.keySignature).toBe('F');
    expect(out.measures[0].chords.map((c) => c.name)).toEqual(['F', 'C/E']);
    expect(out.measures[0].chords[1].tie).toBe(true);
  });
});

describe('capo shapes', () => {
  it('gives the shape to play with a capo', async () => {
    const { shapeName } = await import('../transpose');
    expect(shapeName('Bb', 3, 'Bb')).toBe('G');
    expect(shapeName('Ebmaj7', 3, 'Bb')).toBe('Cmaj7');
    expect(shapeName('F/A', 1, 'F')).toBe('E/G#');
    expect(shapeName('C', undefined, 'C')).toBe('C');
  });
});
