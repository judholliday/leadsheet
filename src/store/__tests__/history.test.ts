import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLeadSheetStore } from '../leadSheetStore';
import { useHistoryStore } from '../historyStore';

const sheet = () => useLeadSheetStore.getState();
const history = () => useHistoryStore.getState();
const chords = () => sheet().leadSheet.measures.flatMap((m) => m.chords.filter((c) => !c.tie).map((c) => c.name));
const add = (name: string) => sheet().addChords([{ name, beats: 4, voicingIndex: 0 }]);

beforeEach(() => {
  sheet().resetLeadSheet();
  history().clear();
});

describe('undo and redo', () => {
  it('undoes and redoes chord edits one at a time', () => {
    add('C');
    add('G');
    expect(chords()).toEqual(['C', 'G']);
    history().undo();
    expect(chords()).toEqual(['C']);
    history().undo();
    expect(chords()).toEqual([]);
    history().redo();
    history().redo();
    expect(chords()).toEqual(['C', 'G']);
  });

  it('a new edit after undo drops the redo steps', () => {
    add('C');
    add('G');
    history().undo();
    add('F');
    expect(history().future).toHaveLength(0);
    expect(chords()).toEqual(['C', 'F']);
  });

  it('can undo New, a time signature change and a replaced sheet', () => {
    add('C');
    sheet().setTimeSignature({ beats: 3, noteValue: 4 });
    sheet().resetLeadSheet();
    expect(chords()).toEqual([]);
    history().undo();
    expect(sheet().leadSheet.timeSignature.beats).toBe(3);
    history().undo();
    expect(sheet().leadSheet.timeSignature.beats).toBe(4);
    expect(chords()).toEqual(['C']);

    sheet().loadLeadSheet({ title: 'Detected', measures: [{ chords: [{ name: 'Am', beats: 4 }] }] });
    expect(chords()).toEqual(['Am']);
    history().undo();
    expect(chords()).toEqual(['C']);
  });

  it('groups typing in the title into one step', () => {
    vi.useFakeTimers();
    try {
      for (const t of ['M', 'My', 'My S', 'My Song']) {
        sheet().setTitle(t);
        vi.advanceTimersByTime(200);
      }
      vi.advanceTimersByTime(2000);
      sheet().setTitle('My Song 2');
      history().undo();
      expect(sheet().leadSheet.title).toBe('My Song');
      history().undo();
      expect(sheet().leadSheet.title).toBe('Untitled Lead Sheet');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ignores things that are not part of the sheet', () => {
    sheet().setTranscript('hello');
    expect(history().past).toHaveLength(0);
  });
});

describe('undo for song form', () => {
  beforeEach(() => {
    sheet().resetLeadSheet();
    history().clear();
  });

  it('typing a section label is one undo step, other form changes are one each', () => {
    vi.useFakeTimers();
    sheet().setMeasureForm(0, { section: 'V' });
    vi.advanceTimersByTime(100);
    sheet().setMeasureForm(0, { section: 'Ve' });
    vi.advanceTimersByTime(100);
    sheet().setMeasureForm(0, { section: 'Verse' });
    sheet().setMeasureForm(0, { repeatStart: true });
    vi.useRealTimers();

    expect(sheet().leadSheet.measures[0]).toMatchObject({ section: 'Verse', repeatStart: true });
    history().undo();
    expect(sheet().leadSheet.measures[0].repeatStart).toBeUndefined();
    expect(sheet().leadSheet.measures[0].section).toBe('Verse');
    history().undo();
    expect(sheet().leadSheet.measures[0].section).toBeUndefined();
  });
});

describe('deleting a bar', () => {
  beforeEach(() => {
    sheet().resetLeadSheet();
    history().clear();
  });

  it('removes the bar, moves later bars back, and can be undone', () => {
    add('C');
    add('G');
    add('F');
    sheet().setMeasureForm(2, { section: 'Bridge' });
    sheet().removeMeasure(1);
    expect(chords()).toEqual(['C', 'F']);
    expect(sheet().leadSheet.measures[1].section).toBe('Bridge');
    history().undo();
    expect(chords()).toEqual(['C', 'G', 'F']);
  });

  it('turns a held-over piece into a chord when its first bar is deleted', () => {
    sheet().addChords([{ name: 'C', beats: 8, voicingIndex: 0 }]);
    sheet().removeMeasure(0);
    const first = sheet().leadSheet.measures[0].chords[0];
    expect(first).toMatchObject({ name: 'C', beats: 4 });
    expect(first.tie).toBeUndefined();
  });
});
