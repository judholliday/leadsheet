import { Chord } from 'tonal';

interface ChordPosition {
  frets: number[];
  fingers: number[];
  baseFret: number;
  barres: number[];
  capo?: boolean;
  midi: number[];
}

interface ChordData {
  key: string;
  suffix: string;
  positions: ChordPosition[];
}

interface GuitarDb {
  keys: string[];
  suffixes: string[];
  chords: Record<string, ChordData[]>;
}

/**
 * The chord-shape library is a big download of its own, fetched just after
 * the page shows (see loadChordLibrary). Until it arrives, chords have only
 * their custom shapes.
 */
let db: GuitarDb | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Fetch the chord-shape library, once. Resolves when it's ready. */
export function loadChordLibrary(): Promise<void> {
  loading ??= import('@tombatossals/chords-db/lib/guitar.json').then(
    (module) => {
      db = (module.default ?? module) as unknown as GuitarDb;
      builtInCache.clear();
      for (const listener of listeners) listener();
    },
    (error) => {
      // Try again next time (it fails when offline before it was ever kept).
      loading = null;
      throw error;
    }
  );
  return loading;
}

export const chordLibraryLoaded = () => db !== null;

/** Call `listener` when the library arrives; returns a function to stop. */
export function onChordLibraryLoaded(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Chord symbol -> chords-db suffix. Keys are the quality part of a symbol
 * (after the root, before any slash), with parentheses removed.
 */
const SUFFIX_ALIASES: Record<string, string[]> = {
  major: ['', 'M', 'maj', 'Maj'],
  minor: ['m', 'min', '-', 'mi'],
  dim: ['dim', 'o', '°'],
  dim7: ['dim7', 'o7', '°7'],
  aug: ['aug', '+', '#5', '+5'],
  sus2: ['sus2'],
  sus4: ['sus4', 'sus'],
  '7sus4': ['7sus4', '7sus'],
  alt: ['alt', '7alt'],
  '6': ['6', 'M6', 'maj6', 'add6'],
  '69': ['69', '6/9', '6add9', 'M69'],
  '7': ['7', 'dom7', 'dom'],
  '7b5': ['7b5', '7-5'],
  aug7: ['aug7', '+7', '7#5', '7+5', '7+', '7aug'],
  '9': ['9', 'dom9'],
  '9b5': ['9b5', '9-5'],
  aug9: ['aug9', '+9', '9#5', '9+5', '9+'],
  '7b9': ['7b9', '7-9'],
  '7#9': ['7#9', '7+9'],
  '11': ['11', 'dom11'],
  '9#11': ['9#11', '9+11'],
  '13': ['13', 'dom13'],
  maj7: ['maj7', 'M7', 'Δ7', 'Δ', 'ma7', 'j7'],
  maj7b5: ['maj7b5', 'M7b5', 'maj7-5', 'Δ7b5'],
  'maj7#5': ['maj7#5', 'M7#5', 'maj7+5', '+maj7', '+M7', 'Δ7#5', 'augmaj7'],
  maj9: ['maj9', 'M9', 'Δ9'],
  maj11: ['maj11', 'M11', 'Δ11'],
  maj13: ['maj13', 'M13', 'Δ13'],
  m6: ['m6', 'min6', '-6'],
  m69: ['m69', 'm6/9', 'min69', '-69', 'm6add9'],
  m7: ['m7', 'min7', '-7', 'mi7'],
  m7b5: ['m7b5', 'ø', 'ø7', 'min7b5', '-7b5', 'm7-5', 'h7'],
  m9: ['m9', 'min9', '-9'],
  m11: ['m11', 'min11', '-11'],
  mmaj7: ['mmaj7', 'mM7', 'minmaj7', '-maj7', 'mΔ7', '-Δ7', 'mΔ'],
  mmaj7b5: ['mmaj7b5', 'mM7b5'],
  mmaj9: ['mmaj9', 'mM9', 'minmaj9', '-maj9'],
  mmaj11: ['mmaj11', 'mM11', 'minmaj11'],
  add9: ['add9', 'add2', '2', 'Madd9'],
  madd9: ['madd9', 'madd2', 'minadd9', '-add9', 'm2'],
};

const QUALITY_TO_SUFFIX = new Map<string, string>();
for (const [suffix, aliases] of Object.entries(SUFFIX_ALIASES)) {
  for (const alias of aliases) QUALITY_TO_SUFFIX.set(alias, suffix);
}

function lookupQuality(quality: string): string | null {
  const q = quality.replace(/[()\s]/g, '');
  const exact = QUALITY_TO_SUFFIX.get(q);
  if (exact !== undefined) return exact;
  // "Maj7", "MIN7", "Sus4": lower-case the words, but keep a bare M (major) distinct from m (minor)
  const words = q.replace(/maj|min|dim|aug|sus|add|alt|dom/gi, (w) => w.toLowerCase());
  return QUALITY_TO_SUFFIX.get(words) ?? null;
}

/**
 * Fall back to tonal for spellings not in the table: it knows which chord
 * type a symbol is and lists that type's other spellings.
 */
function lookupQualityViaTonal(chordName: string): string | null {
  const chord = Chord.get(chordName);
  if (chord.empty) return null;
  for (const alias of chord.aliases) {
    const suffix = lookupQuality(alias);
    if (suffix !== null) return suffix;
  }
  return null;
}

// chords-db key names, and the enharmonic spellings that map onto them
const DB_KEY: Record<string, string> = {
  C: 'C', 'B#': 'C', 'C#': 'Csharp', Db: 'Csharp', D: 'D', 'D#': 'Eb', Eb: 'Eb',
  E: 'E', Fb: 'E', F: 'F', 'E#': 'F', 'F#': 'Fsharp', Gb: 'Fsharp', G: 'G',
  'G#': 'Ab', Ab: 'Ab', A: 'A', 'A#': 'Bb', Bb: 'Bb', B: 'B', Cb: 'B',
};

// chords-db spells slash-chord bass notes with sharps, except Bb
const DB_BASS: Record<string, string> = {
  C: 'C', 'B#': 'C', 'C#': 'C#', Db: 'C#', D: 'D', 'D#': 'D#', Eb: 'D#',
  E: 'E', Fb: 'E', F: 'F', 'E#': 'F', 'F#': 'F#', Gb: 'F#', G: 'G',
  'G#': 'G#', Ab: 'G#', A: 'A', 'A#': 'Bb', Bb: 'Bb', B: 'B', Cb: 'B',
};

// Root, quality, optional /bass. The lazy quality lets "C6/9" keep its /9.
const SYMBOL_RE = /^([A-G](?:#|b|♯|♭)?)(.*?)(?:\/([A-G](?:#|b|♯|♭)?))?$/;

function normalizeAccidentals(note: string): string {
  return note.replace('♯', '#').replace('♭', 'b');
}

/**
 * Find the library entry for a chord symbol. Returns null when the library has
 * no shapes for that chord, rather than a shape for a different chord.
 *
 * Slash chords use the library's own slash shape when it has one (C/E, Am/G);
 * otherwise they use the shape of the chord above the bass (Cmaj7/G -> Cmaj7),
 * which is how guitarists usually play them.
 */
export function getChordData(chordName: string): ChordData | null {
  const match = SYMBOL_RE.exec(chordName.trim());
  if (!match) return null;
  const [, rawRoot, quality, rawBass] = match;
  const hasBass = rawBass !== undefined;

  const key = DB_KEY[normalizeAccidentals(rawRoot)];
  const keyChords = key && db ? db.chords[key] : undefined;
  if (!keyChords) return null;

  const suffix = lookupQuality(quality) ?? lookupQualityViaTonal(`${rawRoot}${quality}`);
  if (suffix === null) return null;

  if (hasBass) {
    const bass = DB_BASS[normalizeAccidentals(rawBass)];
    if (bass && (suffix === 'major' || suffix === 'minor')) {
      const slashSuffix = suffix === 'major' ? `/${bass}` : `m/${bass}`;
      const slashData = keyChords.find((c) => c.suffix === slashSuffix);
      if (slashData) return slashData;
    }
  }

  return keyChords.find((c) => c.suffix === suffix) ?? null;
}

export function getChordPositions(chordName: string): ChordPosition[] {
  const data = getChordData(chordName);
  return data?.positions || [];
}

// Rank voicings by playability
export function rankVoicings(positions: ChordPosition[]): ChordPosition[] {
  return [...positions].sort((a, b) => {
    // Prefer lower base frets (easier to play)
    const baseFretDiff = a.baseFret - b.baseFret;
    if (baseFretDiff !== 0) return baseFretDiff;

    // Prefer fewer barres
    const barreDiff = a.barres.length - b.barres.length;
    if (barreDiff !== 0) return barreDiff;

    // Prefer open strings (fret 0 or -1 for muted)
    const aOpenStrings = a.frets.filter((f) => f === 0).length;
    const bOpenStrings = b.frets.filter((f) => f === 0).length;
    return bOpenStrings - aOpenStrings;
  });
}

/** Which voicing is shown for each chord name. */
export type VoicingSelection = Record<string, number>;
/** User-defined voicings for each chord name. */
export type CustomVoicings = Record<string, ChordPosition[]>;

export interface Voicing {
  position: ChordPosition;
  /** Index in the chord's custom list, or null for built-in voicings. */
  customIndex: number | null;
}

/** The library's voicings for each chord, sorted by playability, kept since sorting runs often. */
const builtInCache = new Map<string, ChordPosition[]>();

function builtInVoicings(chordName: string): ChordPosition[] {
  let ranked = builtInCache.get(chordName);
  if (!ranked) {
    ranked = rankVoicings(getChordPositions(chordName));
    builtInCache.set(chordName, ranked);
  }
  return ranked;
}

/**
 * All voicings for a chord: the user's custom ones first, then the built-in
 * library sorted by playability. Selection indexes point into this list, so
 * the diagrams, playback and the PDF all use this one list.
 */
export function getVoicings(chordName: string, custom: CustomVoicings): Voicing[] {
  const customList = (custom[chordName] ?? []).map((position, i) => ({ position, customIndex: i }));
  const builtIn = builtInVoicings(chordName).map((position) => ({ position, customIndex: null }));
  return [...customList, ...builtIn];
}

/** The voicing selected for a chord, falling back to the first. */
export function getSelectedPosition(
  chordName: string,
  selected: VoicingSelection,
  custom: CustomVoicings
): ChordPosition | null {
  const voicings = getVoicings(chordName, custom);
  return (voicings[selected[chordName] ?? 0] ?? voicings[0])?.position ?? null;
}

// Get unique chords from measures
export function getUniqueChordNames(measures: { chords: { name: string }[] }[]): string[] {
  const names = new Set<string>();
  for (const measure of measures) {
    for (const chord of measure.chords) {
      names.add(chord.name);
    }
  }
  return Array.from(names);
}

// Export types
export type { ChordPosition, ChordData };
