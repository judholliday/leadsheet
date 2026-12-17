import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLeadSheetStore } from '../../../store/leadSheetStore';
import { useHistoryStore } from '../../../store/historyStore';
import { sanitizeLeadSheet } from '../validate';
import { wrapText } from '../staffLayout';
import { decodeShare, encodeShare } from '../../share';
import { relayout } from '../layout';

const sheet = () => useLeadSheetStore.getState();
const lyrics = () => sheet().leadSheet.measures.map((m) => m.lyrics);

describe('lyrics', () => {
  beforeEach(() => {
    sheet().resetLeadSheet();
    useHistoryStore.getState().clear();
  });
  afterEach(() => vi.useRealTimers());

  it('sets every bar from lines, adding bars for extra lines and clearing the rest', () => {
    sheet().addChords([{ name: 'C', beats: 4, voicingIndex: 0 }, { name: 'G', beats: 4, voicingIndex: 0 }]);
    const bars = sheet().leadSheet.measures.length;
    sheet().setAllLyrics(['one', '', 'three', 'four', 'five', '', '']);
    expect(lyrics().slice(0, 5)).toEqual(['one', undefined, 'three', 'four', 'five']);
    expect(sheet().leadSheet.measures.length).toBe(Math.max(bars, 5));
    sheet().setAllLyrics(['only']);
    expect(lyrics().filter(Boolean)).toEqual(['only']);
  });

  it('typing a bar of lyrics is one undo step', () => {
    vi.useFakeTimers();
    for (const text of ['A', 'Am', 'Amaz', 'Amazing']) {
      sheet().setMeasureForm(0, { lyrics: text });
      vi.advanceTimersByTime(100);
    }
    expect(lyrics()[0]).toBe('Amazing');
    useHistoryStore.getState().undo();
    expect(lyrics()[0]).toBeUndefined();
  });

  it('are kept when loading a file, tidied, and stay with their bar when the time changes', () => {
    const loaded = sanitizeLeadSheet({
      measures: [
        { chords: [{ name: 'C', beats: 4 }], lyrics: '  Amazing   grace ' },
        { chords: [{ name: 'F', beats: 4 }], lyrics: 42 },
      ],
    })!;
    expect(loaded.measures.slice(0, 2).map((m) => m.lyrics)).toEqual(['Amazing grace', undefined]);
    expect(relayout(loaded.measures, 4, 3)[0].lyrics).toBe('Amazing grace');
    // Shorter bars to longer: two bars' words can end up on one bar, and both are kept.
    const four = [0, 1, 2, 3].map((i) => ({ id: `m${i}`, chords: [], lyrics: `w${i}` }));
    expect(relayout(four, 3, 4).map((m) => m.lyrics).filter(Boolean).join(' ')).toBe('w0 w1 w2 w3');
  });

  it('travel in share links', async () => {
    const shared = { ...sheet().leadSheet, measures: [{ id: 'm', lyrics: 'how sweet the sound', chords: [] }] };
    const song = await decodeShare(await encodeShare(shared, {}, {}));
    expect(song?.sheet.measures[0].lyrics).toBe('how sweet the sound');
  });
});

describe('wrapText', () => {
  it('breaks at spaces and marks what is cut', () => {
    expect(wrapText('how sweet the sound', 10, 2)).toEqual(['how sweet', 'the sound']);
    expect(wrapText('that saved a wretch like me', 10, 2)).toEqual(['that saved', 'a wretch…']);
    expect(wrapText('short', 10, 2)).toEqual(['short']);
    expect(wrapText('unbreakablewordhere', 8, 1)).toEqual(['unbreak…']);
  });
});
