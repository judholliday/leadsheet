import { describe, expect, it } from 'vitest';
import { decodeShare, encodeShare } from '../share';

const shape = { frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3], baseFret: 1, barres: [], midi: [43, 47, 50, 55, 59, 67] };
const sheet = {
  title: 'Shared tune',
  keySignature: 'G',
  timeSignature: { beats: 3, noteValue: 4 },
  tempo: 90,
  capo: 2,
  measures: [
    { id: 'm1', section: 'Verse', repeatStart: true, chords: [{ id: 'a', name: 'G', beats: 3, voicingIndex: 0 }] },
    { id: 'm2', repeatEnd: 2, chords: [{ id: 'b', name: 'D/F#', beats: 2, voicingIndex: 0 }, { id: 'c', name: 'Em7', beats: 1, voicingIndex: 0 }] },
  ],
};

describe('share links', () => {
  it('round-trips a song with its form, capo and chosen shapes', async () => {
    const hash = await encodeShare(sheet, { F: 1, Unused: 2 }, { F: [shape], Other: [shape] });
    expect(hash).toMatch(/^#s=[A-Za-z0-9_-]+$/);
    const song = await decodeShare(hash);
    expect(song).not.toBeNull();
    const { sheet: out, selected, custom } = song!;
    expect(out.title).toBe('Shared tune');
    expect(out.capo).toBe(2);
    expect(out.tempo).toBe(90);
    expect(out.measures[0].section).toBe('Verse');
    expect(out.measures[1].repeatEnd).toBe(2);
    expect(out.measures.slice(0, 2).map((m) => m.chords.map((c) => `${c.name}${c.beats}`))).toEqual([['G3'], ['D/F#2', 'Em71']]);
    // With capo 2 in G, the G chord is played as an F shape: that choice travels, the rest doesn't.
    expect(selected).toEqual({ F: 1 });
    expect(Object.keys(custom)).toEqual(['F']);
  });

  it('refuses links that are not songs', async () => {
    expect(await decodeShare('#x=abc')).toBeNull();
    expect(await decodeShare('#s=not-really')).toBeNull();
  });

  it('keeps links short', async () => {
    const long = { ...sheet, measures: Array.from({ length: 32 }, (_, i) => ({ id: `m${i}`, chords: [{ id: `c${i}`, name: ['C', 'Am7', 'Fmaj7', 'G7'][i % 4], beats: 3, voicingIndex: 0 }] })) };
    const hash = await encodeShare(long, {}, {});
    expect(hash.length).toBeLessThan(600);
  });
});
