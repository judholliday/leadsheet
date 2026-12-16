import { beforeEach, describe, expect, it } from 'vitest';
import { emptyLeadSheet, useLeadSheetStore } from '../leadSheetStore';
import { useSongStore } from '../songStore';
import { useHistoryStore } from '../historyStore';

const songs = () => useSongStore.getState();
const sheet = () => useLeadSheetStore.getState();
const titled = (title: string) => ({ ...emptyLeadSheet(), title });

// Switching songs stops playback, which uses browser timing functions.
globalThis.cancelAnimationFrame ??= () => {};

beforeEach(() => {
  useSongStore.setState({ songs: {}, currentId: null });
  sheet().resetLeadSheet();
  useHistoryStore.getState().clear();
});

describe('songs', () => {
  it('saves the open sheet into its song and switches between songs', () => {
    songs().saveCurrent(sheet().leadSheet);
    const first = songs().currentId!;
    sheet().setTitle('First');
    songs().saveCurrent(sheet().leadSheet);

    expect(songs().create(titled('Second'))).toBe(true);
    expect(sheet().leadSheet.title).toBe('Second');
    expect(Object.keys(songs().songs)).toHaveLength(2);

    songs().open(first);
    expect(sheet().leadSheet.title).toBe('First');
    // Undo can't reach into the other song
    expect(useHistoryStore.getState().past).toHaveLength(0);
  });

  it('deleting the open song opens the most recent other one, or a new empty one', () => {
    songs().create(titled('A'));
    const a = songs().currentId!;
    songs().create(titled('B'));
    songs().remove(songs().currentId!);
    expect(songs().currentId).toBe(a);
    expect(sheet().leadSheet.title).toBe('A');
    songs().remove(a);
    expect(Object.keys(songs().songs)).toHaveLength(1);
    expect(sheet().leadSheet.title).toBe('Untitled Lead Sheet');
  });

  it('refuses unusable sheets and copies songs', () => {
    expect(songs().create({ nope: true })).toBe(false);
    songs().create(titled('Tune'));
    songs().duplicate(songs().currentId!);
    expect(sheet().leadSheet.title).toBe('Tune (copy)');
  });
});
