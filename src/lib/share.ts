/**
 * Share links: the whole song, compressed, in the part of the link after
 * "#s=". Nothing is stored on a server, and browsers don't send that part of
 * a link to the website, so only people with the link can see the song.
 */
import type { LeadSheet } from '../types';
import type { ChordPosition } from './guitar';
import { sanitizeLeadSheet } from './sheet/validate';
import { loadChordLibrary } from './guitar';
import { shapeName } from './sheet/transpose';
import { mergeVoicings, type CustomVoicings, type VoicingSelection } from '../store/voicingStore';

export const SHARE_PREFIX = '#s=';

export interface SharedSong {
  sheet: LeadSheet;
  /** The sender's chosen shapes for the chords in the song. */
  selected: VoicingSelection;
  custom: CustomVoicings;
}

/** The sheet without what a receiver doesn't need (ids, defaults), so links stay short. */
function compact(sheet: LeadSheet) {
  return {
    ...sheet,
    measures: sheet.measures.map(({ id: _id, chords, ...form }) => {
      void _id;
      return {
        ...form,
        chords: chords.map((c) => ({
          name: c.name,
          beats: c.beats,
          ...(c.tie ? { tie: true } : {}),
        })),
      };
    }),
  };
}

const toBase64Url = (bytes: Uint8Array) => {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (text: string) => {
  const s = atob(text.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** The part of a share link after the page address. */
export async function encodeShare(sheet: LeadSheet, selected: VoicingSelection, custom: CustomVoicings): Promise<string> {
  // Only the shapes for this song's chords (as played with its capo).
  const names = new Set<string>();
  for (const m of sheet.measures) {
    for (const c of m.chords) names.add(shapeName(c.name, sheet.capo, sheet.keySignature));
  }
  const pick = <T>(all: Record<string, T>) =>
    Object.fromEntries(Object.entries(all).filter(([name]) => names.has(name)));
  const payload = { v: 1, sheet: compact(sheet), selected: pick(selected), custom: pick(custom) };
  const bytes = await pipe(new TextEncoder().encode(JSON.stringify(payload)), new CompressionStream('deflate-raw'));
  return SHARE_PREFIX + toBase64Url(bytes);
}

/** A shared song from a link's "#s=…" part, checked like any loaded file; null if it isn't one. */
export async function decodeShare(hash: string): Promise<SharedSong | null> {
  if (!hash.startsWith(SHARE_PREFIX)) return null;
  try {
    const bytes = await pipe(fromBase64Url(hash.slice(SHARE_PREFIX.length)), new DecompressionStream('deflate-raw'));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    const sheet = sanitizeLeadSheet(data?.sheet);
    if (!sheet) return null;
    // The sender's shape choices are matched against the library's shapes.
    await loadChordLibrary().catch(() => {});
    // Checked the same way as shapes from a file.
    const { selected, custom } = mergeVoicings({ selected: {}, custom: {} }, data.selected, data.custom);
    return { sheet, selected, custom };
  } catch {
    return null;
  }
}

export type { ChordPosition };
