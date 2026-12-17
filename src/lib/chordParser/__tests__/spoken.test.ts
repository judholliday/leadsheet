import { describe, expect, it } from 'vitest';
import { parseSpokenChords } from '../spoken';

const chords = (text: string, beatsPerBar = 4) => parseSpokenChords(text, beatsPerBar).chords;

describe('parseSpokenChords', () => {
  it.each([
    ['C for two beats', [{ name: 'C', beats: 2 }]],
    ['C for 2 beats', [{ name: 'C', beats: 2 }]],
    ['C for 2', [{ name: 'C', beats: 2 }]],
    ['C two beats', [{ name: 'C', beats: 2 }]],
    ['C major, 2 beats.', [{ name: 'C', beats: 2 }]],
    ['C four beats', [{ name: 'C', beats: 4 }]],
    ['C for beats', [{ name: 'C', beats: 4 }]],
    ['C to beats', [{ name: 'C', beats: 2 }]],
    ['C 42 beats', [{ name: 'C', beats: 2 }]],
    ['G seven for one beat', [{ name: 'G7', beats: 1 }]],
    ['G 6 beats', [{ name: 'G', beats: 6 }]],
    ['G 6', [{ name: 'G6', beats: 4 }]],
    ['A minor seven for a bar', [{ name: 'Am7', beats: 4 }]],
    ['B flat major seventh for two bars', [{ name: 'Bbmaj7', beats: 8 }]],
    ['F sharp minor half a bar', [{ name: 'F#m', beats: 2 }]],
    ['two beats of E minor', [{ name: 'Em', beats: 2 }]],
    ['a bar of D', [{ name: 'D', beats: 4 }]],
    ['C over E for two beats', [{ name: 'C/E', beats: 2 }]],
    ['D slash F sharp', [{ name: 'D/F#', beats: 4 }]],
    ['see for two beats', [{ name: 'C', beats: 2 }]],
    ['Am7', [{ name: 'Am7', beats: 4 }]],
    ['a.m. for 2', [{ name: 'Am', beats: 2 }]],
  ])('%s', (text, expected) => {
    expect(chords(text)).toEqual(expected);
  });

  it('reads several chords in one breath', () => {
    expect(chords('C for two beats then G for two beats and A minor for a bar')).toEqual([
      { name: 'C', beats: 2 },
      { name: 'G', beats: 2 },
      { name: 'Am', beats: 4 },
    ]);
    expect(chords('G D E minor C')).toEqual(['G', 'D', 'Em', 'C'].map((name) => ({ name, beats: 4 })));
  });

  it('sizes a bar by the time signature', () => {
    expect(chords('C for a bar', 3)).toEqual([{ name: 'C', beats: 3 }]);
    expect(chords('C half a bar', 6)).toEqual([{ name: 'C', beats: 3 }]);
  });

  it('reports what it could not use', () => {
    expect(parseSpokenChords('hello there')).toMatchObject({ chords: [], unknown: ['hello', 'there'] });
    expect(parseSpokenChords('C for 40 beats').errors).toHaveLength(1);
  });
});
