import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { getChordPositions, rankVoicings, type ChordPosition } from '../lib/guitar';

/** Which voicing is shown for each chord name. */
export type VoicingSelection = Record<string, number>;
/** User-defined voicings for each chord name. */
export type CustomVoicings = Record<string, ChordPosition[]>;

export interface Voicing {
  position: ChordPosition;
  /** Index in the chord's custom list, or null for built-in voicings. */
  customIndex: number | null;
}

export interface TabEditorTarget {
  chordName: string;
  /** Shape to start from (e.g. the voicing currently shown). */
  initial: ChordPosition | null;
  /** When editing an existing custom voicing, its index; null = add new. */
  customIndex: number | null;
}

interface VoicingState {
  selected: VoicingSelection;
  custom: CustomVoicings;
  editor: TabEditorTarget | null;

  select: (chordName: string, index: number) => void;
  addCustom: (chordName: string, position: ChordPosition) => void;
  updateCustom: (chordName: string, customIndex: number, position: ChordPosition) => void;
  removeCustom: (chordName: string, customIndex: number) => void;
  load: (selected: VoicingSelection, custom: CustomVoicings) => void;
  reset: () => void;
  openEditor: (target: TabEditorTarget) => void;
  closeEditor: () => void;
}

const LEGACY_SELECTION_KEY = 'leadsheet-voicing-state';

function readLegacySelection(): VoicingSelection {
  try {
    const raw = localStorage.getItem(LEGACY_SELECTION_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * All voicings for a chord: the user's custom ones first, then the built-in
 * library sorted by playability. Selection indexes point into this list.
 */
export function getVoicings(chordName: string, custom: CustomVoicings): Voicing[] {
  const customList = (custom[chordName] ?? []).map((position, i) => ({ position, customIndex: i }));
  const builtIn = rankVoicings(getChordPositions(chordName)).map((position) => ({
    position,
    customIndex: null,
  }));
  return [...customList, ...builtIn];
}

/** The voicing currently selected for a chord, falling back to the first. */
export function getSelectedPosition(
  chordName: string,
  selected: VoicingSelection,
  custom: CustomVoicings
): ChordPosition | null {
  const voicings = getVoicings(chordName, custom);
  return (voicings[selected[chordName] ?? 0] ?? voicings[0])?.position ?? null;
}

export const useVoicingStore = create<VoicingState>()(
  persist(
    (set) => ({
      selected: readLegacySelection(),
      custom: {},
      editor: null,

      select: (chordName, index) =>
        set((s) => ({ selected: { ...s.selected, [chordName]: index } })),

      // New custom voicings go to the front of the list and become selected
      addCustom: (chordName, position) =>
        set((s) => ({
          custom: { ...s.custom, [chordName]: [position, ...(s.custom[chordName] ?? [])] },
          selected: { ...s.selected, [chordName]: 0 },
        })),

      updateCustom: (chordName, customIndex, position) =>
        set((s) => {
          const list = [...(s.custom[chordName] ?? [])];
          if (customIndex < 0 || customIndex >= list.length) return s;
          list[customIndex] = position;
          return {
            custom: { ...s.custom, [chordName]: list },
            selected: { ...s.selected, [chordName]: customIndex },
          };
        }),

      removeCustom: (chordName, customIndex) =>
        set((s) => {
          const list = (s.custom[chordName] ?? []).filter((_, i) => i !== customIndex);
          const custom = { ...s.custom };
          if (list.length) custom[chordName] = list;
          else delete custom[chordName];

          // Keep pointing at the same voicing if it shifted, else go to the first
          const current = s.selected[chordName] ?? 0;
          const next = current === customIndex ? 0 : current > customIndex ? current - 1 : current;
          return { custom, selected: { ...s.selected, [chordName]: next } };
        }),

      load: (selected, custom) => set({ selected, custom, editor: null }),
      reset: () => set({ selected: {}, custom: {}, editor: null }),
      openEditor: (target) => set({ editor: target }),
      closeEditor: () => set({ editor: null }),
    }),
    {
      name: 'leadsheet-voicings',
      // Older versions saved only the selection, under LEGACY_SELECTION_KEY;
      // it seeds the initial state above until this key has been written.
      partialize: (s) => ({ selected: s.selected, custom: s.custom }),
    }
  )
);
