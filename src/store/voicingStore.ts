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
  /**
   * Bring in the shapes saved with a file: its custom shapes join yours
   * (skipping ones you already have) and its chosen shapes are selected.
   */
  merge: (selected: unknown, custom: unknown) => void;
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

const isIntArray = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((n) => Number.isInteger(n));

/** A usable chord shape, or null. Files can hold anything. */
export function toPosition(v: unknown): ChordPosition | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  if (!isIntArray(p.frets) || p.frets.length !== 6) return null;
  const baseFret = Number.isInteger(p.baseFret) ? (p.baseFret as number) : 1;
  return {
    frets: p.frets,
    fingers: isIntArray(p.fingers) && p.fingers.length === 6 ? p.fingers : [0, 0, 0, 0, 0, 0],
    baseFret: Math.min(Math.max(baseFret, 1), 24),
    barres: isIntArray(p.barres) ? p.barres : [],
    ...(p.capo === true ? { capo: true } : {}),
    midi: isIntArray(p.midi) ? p.midi : [],
  };
}

export const sameShape = (a: ChordPosition, b: ChordPosition) =>
  a.baseFret === b.baseFret && a.frets.every((f, i) => f === b.frets[i]);

function readCustom(v: unknown): CustomVoicings {
  const out: CustomVoicings = {};
  if (!v || typeof v !== 'object') return out;
  for (const [name, list] of Object.entries(v)) {
    if (!Array.isArray(list)) continue;
    const positions = list.map(toPosition).filter((p): p is ChordPosition => p !== null);
    if (positions.length) out[name] = positions;
  }
  return out;
}

function readSelection(v: unknown): VoicingSelection {
  const out: VoicingSelection = {};
  if (!v || typeof v !== 'object') return out;
  for (const [name, i] of Object.entries(v)) if (Number.isInteger(i) && (i as number) >= 0) out[name] = i as number;
  return out;
}

/** Merge a file's voicings into the user's library (pure, for testing). */
export function mergeVoicings(
  mine: { selected: VoicingSelection; custom: CustomVoicings },
  fileSelectedRaw: unknown,
  fileCustomRaw: unknown
): { selected: VoicingSelection; custom: CustomVoicings } {
  const fileSelected = readSelection(fileSelectedRaw);
  const fileCustom = readCustom(fileCustomRaw);
  const custom = { ...mine.custom };
  const selected = { ...mine.selected };

  for (const [name, list] of Object.entries(fileCustom)) {
    const existing = custom[name] ?? [];
    const added = list.filter((p) => !existing.some((e) => sameShape(e, p)));
    if (added.length) custom[name] = [...added, ...existing];
  }
  for (const [name, index] of Object.entries(fileSelected)) {
    const chosen = getVoicings(name, fileCustom)[index]?.position;
    if (!chosen) continue;
    const at = getVoicings(name, custom).findIndex((v) => sameShape(v.position, chosen));
    if (at >= 0) selected[name] = at;
  }
  // Selections of chords whose custom list grew still point at the same shape
  for (const name of Object.keys(fileCustom)) {
    if (name in fileSelected || !(name in mine.selected)) continue;
    const before = getVoicings(name, mine.custom)[mine.selected[name]]?.position;
    const at = before ? getVoicings(name, custom).findIndex((v) => sameShape(v.position, before)) : -1;
    selected[name] = Math.max(at, 0);
  }
  return { selected, custom };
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

      merge: (selected, custom) =>
        set((s) => ({ ...mergeVoicings(s, selected, custom), editor: null })),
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
