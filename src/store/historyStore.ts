/**
 * Undo and redo for the lead sheet.
 *
 * Every change to `leadSheet` in the lead sheet store is recorded, so all edits
 * are undoable, including New, Load and replacing the sheet with detected
 * chords. Typing in the title or tempo box is grouped into one step.
 */
import { create } from 'zustand';
import type { LeadSheet, Measure } from '../types';
import { useLeadSheetStore } from './leadSheetStore';

const LIMIT = 100;
/** Changes to the same field within this many ms are one undo step. */
const GROUP_MS = 1500;

interface HistoryState {
  past: LeadSheet[];
  future: LeadSheet[];
  undo: () => void;
  redo: () => void;
  clear: () => void;
}

/**
 * 'title', 'tempo' or 'section:<bar id>' when only that field changed, so
 * typing can be grouped.
 */
function changedField(prev: LeadSheet, next: LeadSheet): string | null {
  if (prev.keySignature !== next.keySignature || prev.timeSignature !== next.timeSignature) return null;
  if (prev.measures !== next.measures) {
    if (prev.title !== next.title || prev.tempo !== next.tempo) return null;
    return changedSection(prev.measures, next.measures);
  }
  if (prev.title !== next.title && prev.tempo === next.tempo) return 'title';
  if (prev.tempo !== next.tempo && prev.title === next.title) return 'tempo';
  return null;
}

/** The bar whose section label or lyrics alone changed, if that's the only change. */
function changedSection(prev: Measure[], next: Measure[]): string | null {
  if (prev.length !== next.length) return null;
  let field: string | null = null;
  for (let i = 0; i < prev.length; i++) {
    const a = prev[i];
    const b = next[i];
    if (a === b) continue;
    const same =
      field === null &&
      a.id === b.id &&
      a.chords === b.chords &&
      a.repeatStart === b.repeatStart &&
      a.repeatEnd === b.repeatEnd &&
      a.ending === b.ending;
    if (same && a.section !== b.section && a.lyrics === b.lyrics) field = `section:${a.id}`;
    else if (same && a.lyrics !== b.lyrics && a.section === b.section) field = `lyrics:${a.id}`;
    else return null;
  }
  return field;
}

let applying = false;
let lastField: string | null = null;
let lastTime = 0;

export const useHistoryStore = create<HistoryState>((set, get) => ({
  past: [],
  future: [],

  undo: () => {
    const { past, future } = get();
    if (past.length === 0) return;
    const current = useLeadSheetStore.getState().leadSheet;
    const previous = past[past.length - 1];
    set({ past: past.slice(0, -1), future: [...future, current] });
    apply(previous);
  },

  redo: () => {
    const { past, future } = get();
    if (future.length === 0) return;
    const current = useLeadSheetStore.getState().leadSheet;
    const next = future[future.length - 1];
    set({ past: [...past, current], future: future.slice(0, -1) });
    apply(next);
  },

  clear: () => {
    lastField = null;
    set({ past: [], future: [] });
  },
}));

function apply(sheet: LeadSheet) {
  applying = true;
  try {
    useLeadSheetStore.setState({ leadSheet: sheet });
  } finally {
    applying = false;
  }
  lastField = null;
}

useLeadSheetStore.subscribe((state, prevState) => {
  if (applying || state.leadSheet === prevState.leadSheet) return;

  const field = changedField(prevState.leadSheet, state.leadSheet);
  const now = Date.now();
  const grouped = field !== null && field === lastField && now - lastTime < GROUP_MS;
  lastField = field;
  lastTime = now;
  if (grouped) {
    // Part of the same typing burst: the step already holds the sheet from before it.
    if (useHistoryStore.getState().future.length) useHistoryStore.setState({ future: [] });
    return;
  }

  const { past } = useHistoryStore.getState();
  useHistoryStore.setState({ past: [...past, prevState.leadSheet].slice(-LIMIT), future: [] });
});
