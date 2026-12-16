/**
 * Undo and redo for the lead sheet.
 *
 * Every change to `leadSheet` in the lead sheet store is recorded, so all edits
 * are undoable, including New, Load and replacing the sheet with detected
 * chords. Typing in the title or tempo box is grouped into one step.
 */
import { create } from 'zustand';
import type { LeadSheet } from '../types';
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

/** 'title' or 'tempo' when only that field changed, so typing can be grouped. */
function changedField(prev: LeadSheet, next: LeadSheet): string | null {
  const same =
    prev.measures === next.measures &&
    prev.keySignature === next.keySignature &&
    prev.timeSignature === next.timeSignature;
  if (!same) return null;
  if (prev.title !== next.title && prev.tempo === next.tempo) return 'title';
  if (prev.tempo !== next.tempo && prev.title === next.title) return 'tempo';
  return null;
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
