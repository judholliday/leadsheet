import { create } from 'zustand';
import type { LeadSheet, Measure, ChordEntry, TimeSignature } from '../types';

function generateId(): string {
  return Math.random().toString(36).substring(2, 9);
}

function createEmptyMeasure(): Measure {
  return { id: generateId(), chords: [] };
}

interface LeadSheetState {
  leadSheet: LeadSheet;
  currentMeasureIndex: number;
  isRecording: boolean;
  transcript: string;

  // Actions
  setTitle: (title: string) => void;
  setKeySignature: (key: string) => void;
  setTimeSignature: (timeSignature: TimeSignature) => void;
  setTempo: (tempo: number) => void;
  addChord: (chord: Omit<ChordEntry, 'id'>) => void;
  updateChord: (measureIndex: number, chordId: string, updates: Partial<ChordEntry>) => void;
  removeChord: (measureIndex: number, chordId: string) => void;
  addMeasure: () => void;
  removeMeasure: (measureIndex: number) => void;
  setCurrentMeasureIndex: (index: number) => void;
  setIsRecording: (isRecording: boolean) => void;
  setTranscript: (transcript: string) => void;
  loadLeadSheet: (leadSheet: LeadSheet) => void;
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

export const AUTOSAVE_KEY = 'leadsheet-autosave';

/**
 * Read the autosaved sheet synchronously so the first render already has it.
 * Loading it in an effect instead let the autosave effect overwrite it with
 * the empty sheet first (every reload under React StrictMode).
 */
function readAutosave(): LeadSheet {
  try {
    const saved = localStorage.getItem(AUTOSAVE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as LeadSheet;
      if (Array.isArray(parsed?.measures) && parsed.measures.length > 0) return parsed;
    }
  } catch (error) {
    console.error('Failed to load autosave:', error);
  }
  return initialLeadSheet;
}

export const useLeadSheetStore = create<LeadSheetState>((set) => ({
  leadSheet: readAutosave(),
  currentMeasureIndex: 0,
  isRecording: false,
  transcript: '',

  setTitle: (title) =>
    set((state) => ({
      leadSheet: { ...state.leadSheet, title },
    })),

  setKeySignature: (keySignature) =>
    set((state) => ({
      leadSheet: { ...state.leadSheet, keySignature },
    })),

  setTimeSignature: (timeSignature) =>
    set((state) => ({
      leadSheet: { ...state.leadSheet, timeSignature },
    })),

  setTempo: (tempo) =>
    set((state) => ({
      leadSheet: { ...state.leadSheet, tempo },
    })),

  addChord: (chord) =>
    set((state) => {
      const { leadSheet, currentMeasureIndex } = state;
      const measures = [...leadSheet.measures];
      const currentMeasure = { ...measures[currentMeasureIndex] };

      // Calculate current beats in measure
      const currentBeats = currentMeasure.chords.reduce((sum, c) => sum + c.beats, 0);
      const maxBeats = leadSheet.timeSignature.beats;

      // Check if we need to auto-advance to next measure
      if (currentBeats >= maxBeats) {
        // Add new measure if needed
        if (currentMeasureIndex === measures.length - 1) {
          measures.push(createEmptyMeasure());
        }
        // Add chord to next measure
        const nextIndex = currentMeasureIndex + 1;
        const nextMeasure = { ...measures[nextIndex] };
        nextMeasure.chords = [...nextMeasure.chords, { ...chord, id: generateId() }];
        measures[nextIndex] = nextMeasure;

        return {
          leadSheet: { ...leadSheet, measures },
          currentMeasureIndex: nextIndex,
        };
      }

      // Add to current measure
      currentMeasure.chords = [...currentMeasure.chords, { ...chord, id: generateId() }];
      measures[currentMeasureIndex] = currentMeasure;

      // Check if measure is now full and auto-add next measure
      const newBeats = currentMeasure.chords.reduce((sum, c) => sum + c.beats, 0);
      if (newBeats >= maxBeats && currentMeasureIndex === measures.length - 1) {
        measures.push(createEmptyMeasure());
      }

      return {
        leadSheet: { ...leadSheet, measures },
      };
    }),

  updateChord: (measureIndex, chordId, updates) =>
    set((state) => {
      const measures = [...state.leadSheet.measures];
      const measure = { ...measures[measureIndex] };
      measure.chords = measure.chords.map((c) =>
        c.id === chordId ? { ...c, ...updates } : c
      );
      measures[measureIndex] = measure;
      return {
        leadSheet: { ...state.leadSheet, measures },
      };
    }),

  removeChord: (measureIndex, chordId) =>
    set((state) => {
      const measures = [...state.leadSheet.measures];
      const measure = { ...measures[measureIndex] };
      measure.chords = measure.chords.filter((c) => c.id !== chordId);
      measures[measureIndex] = measure;
      return {
        leadSheet: { ...state.leadSheet, measures },
      };
    }),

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
      const measures = state.leadSheet.measures.filter((_, i) => i !== measureIndex);
      const newCurrentIndex = Math.min(state.currentMeasureIndex, measures.length - 1);
      return {
        leadSheet: { ...state.leadSheet, measures },
        currentMeasureIndex: newCurrentIndex,
      };
    }),

  setCurrentMeasureIndex: (index) =>
    set({ currentMeasureIndex: index }),

  setIsRecording: (isRecording) =>
    set({ isRecording }),

  setTranscript: (transcript) =>
    set({ transcript }),

  loadLeadSheet: (leadSheet) =>
    set({
      leadSheet,
      currentMeasureIndex: 0,
      transcript: '',
    }),

  resetLeadSheet: () =>
    set({
      leadSheet: {
        ...initialLeadSheet,
        measures: [createEmptyMeasure()],
      },
      currentMeasureIndex: 0,
      transcript: '',
    }),
}));
