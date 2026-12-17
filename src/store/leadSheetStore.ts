import { create } from 'zustand';
import type { LeadSheet, ChordEntry, MeasureForm, TimeSignature } from '../types';
import {
  appendChords,
  createEmptyMeasure,
  insertChordInBar,
  relayout,
  removeChordFromSheet,
  updateChordInSheet,
} from '../lib/sheet/layout';
import { sanitizeLeadSheet } from '../lib/sheet/validate';
import { withForm } from '../lib/sheet/form';
import { KEY_SIGNATURES } from '../lib/chordParser';
import { transposeSheet } from '../lib/sheet/transpose';

interface LeadSheetState {
  leadSheet: LeadSheet;
  transcript: string;

  // Actions
  setTitle: (title: string) => void;
  setKeySignature: (key: string) => void;
  /** Move every chord and the key by semitones; with a key, move to that key. */
  transpose: (semitones: number, targetKey?: string) => void;
  /** 0 for no capo. */
  setCapo: (capo: number) => void;
  setTimeSignature: (timeSignature: TimeSignature) => void;
  setTempo: (tempo: number) => void;
  /** Add chords after the last chord of the sheet. */
  addChords: (chords: Omit<ChordEntry, 'id'>[]) => void;
  /** Add a chord after the chords in one bar, moving later chords along if needed. */
  insertChord: (measureIndex: number, chord: Omit<ChordEntry, 'id'>) => void;
  /** Change a chord; `beats` is its full length, including any tie pieces. */
  updateChord: (measureIndex: number, chordId: string, updates: Partial<ChordEntry>) => void;
  removeChord: (measureIndex: number, chordId: string) => void;
  addMeasure: () => void;
  removeMeasure: (measureIndex: number) => void;
  /** Set or clear a bar's section label, repeat signs or ending. */
  setMeasureForm: (measureIndex: number, updates: Partial<MeasureForm>) => void;
  /** Lyrics for every bar, one line each from the first bar; adds bars for extra lines. */
  setAllLyrics: (lines: string[]) => void;
  setTranscript: (transcript: string) => void;
  /** Returns false (and changes nothing) if the sheet isn't usable. */
  loadLeadSheet: (leadSheet: unknown) => boolean;
  resetLeadSheet: () => void;
}

const initialLeadSheet: LeadSheet = {
  title: 'Untitled Lead Sheet',
  keySignature: 'C',
  timeSignature: { beats: 4, noteValue: 4 },
  tempo: 100,
  measures: [createEmptyMeasure()],
};

export const DEFAULT_TEMPO = 100;

/** A fresh, empty sheet. */
export function emptyLeadSheet(): LeadSheet {
  return { ...initialLeadSheet, measures: [createEmptyMeasure()] };
}

export const AUTOSAVE_KEY = 'leadsheet-autosave';

/**
 * Read the autosaved sheet synchronously so the first render already has it.
 * Loading it in an effect instead let the autosave effect overwrite it with
 * the empty sheet first (every reload under React StrictMode).
 */
function readAutosave(): LeadSheet {
  if (typeof localStorage === 'undefined') return initialLeadSheet;
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) {
      const sheet = sanitizeLeadSheet(JSON.parse(saved));
      if (sheet) return sheet;
    }
  } catch (error) {
    console.error('Failed to load autosave:', error);
  }
  return initialLeadSheet;
}

export const useLeadSheetStore = create<LeadSheetState>((set) => ({
  leadSheet: readAutosave(),
  transcript: '',

  setTitle: (title) =>
    set((state) => ({
      leadSheet: { ...state.leadSheet, title },
    })),

  setKeySignature: (keySignature) =>
    set((state) =>
      // The staff can only draw these keys; anything else would break the page.
      KEY_SIGNATURES.includes(keySignature) ? { leadSheet: { ...state.leadSheet, keySignature } } : state
    ),

  setCapo: (capo) =>
    set((state) => {
      const { capo: _old, ...rest } = state.leadSheet;
      void _old;
      return { leadSheet: capo >= 1 && capo <= 11 ? { ...rest, capo } : rest };
    }),

  transpose: (semitones, targetKey) =>
    set((state) => {
      if (semitones === 0 && (!targetKey || targetKey === state.leadSheet.keySignature)) return state;
      if (targetKey && !KEY_SIGNATURES.includes(targetKey)) return state;
      return { leadSheet: transposeSheet(state.leadSheet, semitones, targetKey) };
    }),

  setTimeSignature: (timeSignature) =>
    set((state) => {
      const { leadSheet } = state;
      if (timeSignature.beats === leadSheet.timeSignature.beats) {
        return { leadSheet: { ...leadSheet, timeSignature } };
      }
      // Re-cut the bars so each chord keeps its length in beats.
      const measures = relayout(leadSheet.measures, leadSheet.timeSignature.beats, timeSignature.beats);
      return { leadSheet: { ...leadSheet, timeSignature, measures } };
    }),

  setTempo: (tempo) =>
    set((state) => ({
      leadSheet: { ...state.leadSheet, tempo },
    })),

  addChords: (chords) =>
    set(({ leadSheet }) => ({
      leadSheet: { ...leadSheet, measures: appendChords(leadSheet.measures, leadSheet.timeSignature.beats, chords) },
    })),

  insertChord: (measureIndex, chord) =>
    set(({ leadSheet }) => ({
      leadSheet: {
        ...leadSheet,
        measures: insertChordInBar(leadSheet.measures, leadSheet.timeSignature.beats, measureIndex, chord),
      },
    })),

  updateChord: (_measureIndex, chordId, updates) =>
    set(({ leadSheet }) => ({
      leadSheet: {
        ...leadSheet,
        measures: updateChordInSheet(leadSheet.measures, leadSheet.timeSignature.beats, chordId, updates),
      },
    })),

  removeChord: (_measureIndex, chordId) =>
    set(({ leadSheet }) => ({
      leadSheet: {
        ...leadSheet,
        measures: removeChordFromSheet(leadSheet.measures, leadSheet.timeSignature.beats, chordId),
      },
    })),

  addMeasure: () =>
    set((state) => ({
      leadSheet: {
        ...state.leadSheet,
        measures: [...state.leadSheet.measures, createEmptyMeasure()],
      },
    })),

  removeMeasure: (measureIndex) =>
    set((state) => {
      if (state.leadSheet.measures.length <= 1) return state;
      const { beats } = state.leadSheet.timeSignature;
      const rest = state.leadSheet.measures.filter((_, i) => i !== measureIndex);
      // Re-cut so a chord held over from the deleted bar doesn't leave a stray tie.
      const measures = relayout(rest, beats, beats, true);
      return { leadSheet: { ...state.leadSheet, measures } };
    }),

  setMeasureForm: (measureIndex, updates) =>
    set((state) => {
      const measure = state.leadSheet.measures[measureIndex];
      if (!measure) return state;
      const measures = [...state.leadSheet.measures];
      measures[measureIndex] = withForm(measure, updates);
      return { leadSheet: { ...state.leadSheet, measures } };
    }),

  setAllLyrics: (lines) =>
    set((state) => {
      const trimmed = [...lines];
      while (trimmed.length && !trimmed[trimmed.length - 1].trim()) trimmed.pop();
      const measures = [...state.leadSheet.measures];
      while (measures.length < trimmed.length) measures.push(createEmptyMeasure());
      return {
        leadSheet: {
          ...state.leadSheet,
          measures: measures.map((m, i) => withForm(m, { lyrics: trimmed[i] ?? '' })),
        },
      };
    }),

  setTranscript: (transcript) =>
    set({ transcript }),

  loadLeadSheet: (data) => {
    const leadSheet = sanitizeLeadSheet(data);
    if (!leadSheet) return false;
    set({ leadSheet, transcript: '' });
    return true;
  },

  resetLeadSheet: () =>
    set({
      leadSheet: {
        ...initialLeadSheet,
        measures: [createEmptyMeasure()],
      },
      transcript: '',
    }),
}));
