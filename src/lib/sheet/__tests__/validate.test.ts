import { describe, expect, it } from 'vitest';
import { sanitizeLeadSheet } from '../validate';

describe('sanitizeLeadSheet', () => {
  it('refuses things that are not lead sheets', () => {
    expect(sanitizeLeadSheet(null)).toBeNull();
    expect(sanitizeLeadSheet('hello')).toBeNull();
    expect(sanitizeLeadSheet({ measures: 'no' })).toBeNull();
    expect(sanitizeLeadSheet({ measures: [{ chords: [{ name: '', beats: 4 }] }] })).toBeNull();
    expect(sanitizeLeadSheet({ measures: [{ chords: [{ name: 'C', beats: 0 }] }] })).toBeNull();
    expect(sanitizeLeadSheet({ measures: [{ chords: 'C' }] })).toBeNull();
  });

  it('fills in what older files left out', () => {
    const sheet = sanitizeLeadSheet({ measures: [] })!;
    expect(sheet.title).toBe('Untitled Lead Sheet');
    expect(sheet.keySignature).toBe('C');
    expect(sheet.timeSignature).toEqual({ beats: 4, noteValue: 4 });
    expect(sheet.tempo).toBeUndefined();
    expect(sheet.measures).toHaveLength(1);
  });

  it('drops a key, time signature or tempo the app cannot use', () => {
    const sheet = sanitizeLeadSheet({
      keySignature: 'H',
      timeSignature: { beats: 5, noteValue: 4 },
      tempo: 1000,
      measures: [],
    })!;
    expect(sheet.keySignature).toBe('C');
    expect(sheet.timeSignature).toEqual({ beats: 4, noteValue: 4 });
    expect(sheet.tempo).toBeUndefined();
    expect(sanitizeLeadSheet({ tempo: 90, measures: [] })!.tempo).toBe(90);
  });

  it('tidies chords: trims names, rounds beats, keeps ids, defaults the voicing', () => {
    const sheet = sanitizeLeadSheet({
      measures: [{ id: 'bar1', chords: [{ id: 'c1', name: ' Am7 ', beats: 2.4, voicingIndex: 'x' }] }],
    })!;
    expect(sheet.measures[0].id).toBe('bar1');
    expect(sheet.measures[0].chords[0]).toEqual({ id: 'c1', name: 'Am7', beats: 2, voicingIndex: 0 });
  });

  it('carries an overfull bar into the next one instead of keeping it too long', () => {
    const sheet = sanitizeLeadSheet({ measures: [{ chords: [{ name: 'C', beats: 6 }] }] })!;
    expect(sheet.measures.map((m) => m.chords.map((c) => `${c.name}${c.beats}${c.tie ? '~' : ''}`))).toEqual([
      ['C4'],
      ['C2~'],
    ]);
  });
});
