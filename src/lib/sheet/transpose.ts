/**
 * Moving chords and keys up or down by semitones, spelled to suit the key
 * they end up in (Bb in flat keys, A# in sharp ones).
 */
import type { LeadSheet } from '../../types';

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
/** The key for each pitch class, from the keys the app offers. */
const KEY_FOR_PC = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb']);

const NOTE_RE = /^([A-G])([#b]?)/;

export function pitchClass(note: string): number | null {
  const m = NOTE_RE.exec(note);
  if (!m) return null;
  const shift = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return (LETTER_PC[m[1]] + shift + 12) % 12;
}

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** Whether a key is written with flats. */
export const usesFlats = (key: string) => FLAT_KEYS.has(key);

/** The key `semitones` away. F# and Gb both exist: keep the kind the sheet already uses. */
export function transposeKey(key: string, semitones: number): string {
  const pc = pitchClass(key);
  if (pc === null) return key;
  const next = mod12(pc + semitones);
  if (next === 6) return usesFlats(key) ? 'Gb' : 'F#';
  return KEY_FOR_PC[next];
}

/** One note name moved and respelled; anything else is left alone. */
function transposeNote(note: string, semitones: number, flats: boolean): string {
  const pc = pitchClass(note);
  if (pc === null) return note;
  return (flats ? FLAT_NAMES : SHARP_NAMES)[mod12(pc + semitones)];
}

const CHORD_RE = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/;

/** A chord symbol moved by `semitones`, spelled for `key` (the key it ends up in). */
export function transposeChord(name: string, semitones: number, key: string): string {
  const m = CHORD_RE.exec(name);
  if (!m) return name;
  const flats = usesFlats(key);
  const root = transposeNote(m[1], semitones, flats);
  const bass = m[3] ? `/${transposeNote(m[3], semitones, flats)}` : '';
  return root + m[2] + bass;
}

/** Semitones from one key up to another, between -5 and +6 (the shorter way). */
export function semitonesBetween(from: string, to: string): number {
  const a = pitchClass(from);
  const b = pitchClass(to);
  if (a === null || b === null) return 0;
  const up = mod12(b - a);
  return up > 6 ? up - 12 : up;
}

/**
 * The guitar shape to play for a chord with a capo on `capo`: the chord moved
 * down by the capo, spelled for the key the shapes are in.
 */
export function shapeName(name: string, capo: number | undefined, key: string): string {
  if (!capo) return name;
  return transposeChord(name, -capo, transposeKey(key, -capo));
}

export function transposeSheet(sheet: LeadSheet, semitones: number, targetKey?: string): LeadSheet {
  const key = targetKey ?? transposeKey(sheet.keySignature, semitones);
  return {
    ...sheet,
    keySignature: key,
    measures: sheet.measures.map((m) => ({
      ...m,
      chords: m.chords.map((c) => ({ ...c, name: transposeChord(c.name, semitones, key), voicingIndex: 0 })),
    })),
  };
}
