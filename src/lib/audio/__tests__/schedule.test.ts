import { describe, expect, it } from 'vitest';
import type { LeadSheet, Measure } from '../../../types';
import { buildSchedule, chordMidi } from '../schedule';
import { getVoicings } from '../../guitar';

const sheet = (measures: Measure[], beats = 4): LeadSheet => ({
  title: '',
  keySignature: 'C',
  timeSignature: { beats, noteValue: 4 },
  measures,
});
const bar = (id: string, ...chords: [string, number, boolean?][]): Measure => ({
  id,
  chords: chords.map(([name, beats, tie], i) => ({ id: `${id}${i}`, name, beats, voicingIndex: 0, ...(tie ? { tie } : {}) })),
});
/** The beats (at 60 BPM, whole seconds) on which a strum is played; a strum's notes are ~12ms apart. */
const strumTimes = (notes: { time: number }[]) => [...new Set(notes.map((n) => Math.round(n.time)))];

describe('buildSchedule', () => {
  it('puts beats at the tempo and accents the first click of each bar', () => {
    const s = buildSchedule(sheet([bar('a', ['C', 4]), bar('b', ['G', 4])]), { tempo: 120 });
    expect(s.beats.map((b) => b.time)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    expect(s.clicks.filter((c) => c.accent).map((c) => c.time)).toEqual([0, 2]);
    expect(s.end).toBe(4);
  });

  it('strums every beat by default, or once per chord', () => {
    const one = sheet([bar('a', ['C', 2], ['G', 2])]);
    expect(strumTimes(buildSchedule(one, { tempo: 60 }).notes)).toEqual([0, 1, 2, 3]);
    expect(strumTimes(buildSchedule(one, { tempo: 60, pattern: 'chord' }).notes)).toEqual([0, 2]);
  });

  it("doesn't restrum a chord held over the barline", () => {
    const held = sheet([bar('a', ['C', 4]), bar('b', ['C', 2, true], ['G', 2])]);
    expect(strumTimes(buildSchedule(held, { tempo: 60, pattern: 'chord' }).notes)).toEqual([0, 6]);
  });

  it('adds a bass note only on chord changes', () => {
    const s = buildSchedule(sheet([bar('a', ['C', 4])]), { tempo: 60, bass: true });
    const lowest = Math.min(...s.notes.map((n) => n.midi));
    expect(s.notes.filter((n) => n.midi === lowest).map((n) => n.time)).toEqual([0]);
  });

  it('follows the beat times of a recording and starts from an offset', () => {
    const beatTimes = [1, 1.6, 2.2, 2.8, 3.4];
    const s = buildSchedule(sheet([bar('a', ['C', 4]), bar('b', ['G', 4])]), { tempo: 100, beatTimes, offset: 1.2 });
    // Times are measured from the first beat (1s), then shifted back by the offset.
    expect(s.beats.map((b) => +b.time.toFixed(2))).toEqual([0, 0.6, 1.2, 1.8, 2.4, 3]);
    expect(s.beats[0]).toMatchObject({ measureIndex: 0, beatInMeasure: 2 });
  });
});

describe('chordMidi', () => {
  it('plays the selected voicing, counting custom shapes first', () => {
    const custom = [{ frets: [3, 2, 0, 0, 1, 0], fingers: [0, 0, 0, 0, 0, 0], barres: [], baseFret: 1, midi: [43, 47, 50, 55, 60, 64] }];
    expect(chordMidi('C', 0, custom)).toEqual([43, 47, 50, 55, 60, 64]);
    const firstBuiltIn = getVoicings('C', {})[0].position.midi;
    expect(chordMidi('C', 1, custom)).toEqual([...firstBuiltIn].sort((a, b) => a - b));
  });

  it('falls back to the first voicing for an index past the end, and is empty for unknown chords', () => {
    expect(chordMidi('C', 999)).toEqual(chordMidi('C', 0));
    expect(chordMidi('Xq7')).toEqual([]);
  });
});

describe('capo', () => {
  it('plays the capo shape raised by the capo, so it sounds the real chord', async () => {
    const { buildSchedule, chordMidi } = await import('../schedule');
    const bar = { id: 'b', chords: [{ id: 'c', name: 'Bb', beats: 1, voicingIndex: 0 }] };
    const sheet = { title: '', keySignature: 'Bb', timeSignature: { beats: 1, noteValue: 4 }, measures: [bar], capo: 3 };
    const notes = buildSchedule(sheet, { tempo: 60 }).notes.map((n) => n.midi);
    expect(notes).toEqual(chordMidi('G').map((m) => m + 3));
  });
});
