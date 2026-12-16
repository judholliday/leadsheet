/**
 * The songs kept in this browser. The open song is the lead sheet store's
 * sheet; it's copied back here as it changes (see useSongAutosave).
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LeadSheet } from '../types';
import { AUTOSAVE_KEY, emptyLeadSheet, useLeadSheetStore } from './leadSheetStore';
import { useHistoryStore } from './historyStore';
import { sanitizeLeadSheet } from '../lib/sheet/validate';
import { generateId } from '../lib/sheet/layout';
import { player } from '../lib/audio/player';
import { useAudioStore } from './audioStore';

export interface Song {
  id: string;
  sheet: LeadSheet;
  updatedAt: number;
}

interface SongState {
  songs: Record<string, Song>;
  currentId: string | null;
  /** Copy the open sheet into its song. */
  saveCurrent: (sheet: LeadSheet) => void;
  /** Add a song and open it. Returns false if the sheet isn't usable. */
  create: (sheet: unknown) => boolean;
  open: (id: string) => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
}

/** Put a sheet on screen as a fresh start: Undo shouldn't reach into another song. */
function show(sheet: LeadSheet) {
  // Playback and any recording belong to the song being left.
  player.stop();
  useAudioStore.getState().setSource(null);
  useLeadSheetStore.getState().loadLeadSheet(sheet);
  useHistoryStore.getState().clear();
  // The editor opens the autosaved sheet, so it must be this song's (this
  // also matters when a shared song is saved while the editor isn't open).
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(useLeadSheetStore.getState().leadSheet));
  } catch {
    /* storage full or unavailable: the song itself is still saved */
  }
}

export const useSongStore = create<SongState>()(
  persist(
    (set, get) => ({
      songs: {},
      currentId: null,

      saveCurrent: (sheet) =>
        set((s) => {
          const id = s.currentId ?? generateId();
          const existing = s.songs[id];
          if (existing && (existing.sheet === sheet || JSON.stringify(existing.sheet) === JSON.stringify(sheet))) {
            return existing.sheet === sheet ? s : { songs: { ...s.songs, [id]: { ...existing, sheet } } };
          }
          return { currentId: id, songs: { ...s.songs, [id]: { id, sheet, updatedAt: Date.now() } } };
        }),

      create: (data) => {
        const sheet = sanitizeLeadSheet(data);
        if (!sheet) return false;
        const id = generateId();
        set((s) => ({ currentId: id, songs: { ...s.songs, [id]: { id, sheet, updatedAt: Date.now() } } }));
        show(sheet);
        return true;
      },

      open: (id) => {
        const song = get().songs[id];
        if (!song || id === get().currentId) return;
        set({ currentId: id });
        show(song.sheet);
      },

      duplicate: (id) => {
        const song = get().songs[id];
        if (song) get().create({ ...song.sheet, title: `${song.sheet.title} (copy)` });
      },

      remove: (id) => {
        const { songs, currentId } = get();
        const rest = { ...songs };
        delete rest[id];
        set({ songs: rest });
        if (id !== currentId) return;
        const next = Object.values(rest).sort((a, b) => b.updatedAt - a.updatedAt)[0];
        if (next) {
          set({ currentId: next.id });
          show(next.sheet);
        } else {
          set({ currentId: null });
          get().create(emptyLeadSheet());
        }
      },
    }),
    {
      name: 'leadsheet-songs',
      partialize: (s) => ({ songs: s.songs, currentId: s.currentId }),
      // Songs from storage are checked like any loaded file.
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SongState>;
        const songs: Record<string, Song> = {};
        for (const [id, song] of Object.entries(p.songs ?? {})) {
          const sheet = sanitizeLeadSheet(song?.sheet);
          if (sheet) songs[id] = { id, sheet, updatedAt: Number(song.updatedAt) || 0 };
        }
        const currentId = p.currentId && songs[p.currentId] ? p.currentId : null;
        return { ...current, songs, currentId };
      },
    }
  )
);

/** Newest first. */
export const sortedSongs = (songs: Record<string, Song>) =>
  Object.values(songs).sort((a, b) => b.updatedAt - a.updatedAt);
