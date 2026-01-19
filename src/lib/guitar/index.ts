import guitarDb from '@tombatossals/chords-db/lib/guitar.json';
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

const db = guitarDb as GuitarDb;

// Map tonal.js chord types to chords-db suffixes
const SUFFIX_MAP: Record<string, string> = {
  // Tonal.js full names (what Tonal.Chord.get() returns)
  'major': 'major',
  'minor': 'minor',
  'diminished': 'dim',
  'diminished seventh': 'dim7',
  'augmented': 'aug',
  'suspended second': 'sus2',
  'suspended fourth': 'sus4',
  'suspended fourth seventh': '7sus4',
  'dominant seventh': '7',
  'dominant ninth': '9',
  'dominant eleventh': '11',
  'eleventh': '11',
  'dominant thirteenth': '13',
  'major seventh': 'maj7',
  'major ninth': 'maj9',
  'major eleventh': 'maj11',
  'major thirteenth': 'maj13',
  'minor seventh': 'm7',
  'minor sixth': 'm6',
  'minor ninth': 'm9',
  'minor eleventh': 'm11',
  'minor major seventh': 'mmaj7',
  'half-diminished': 'm7b5',
  'augmented seventh': 'aug7',

  // Short form aliases
  '': 'major',
  'M': 'major',
  'maj': 'major',
  'm': 'minor',
  'min': 'minor',
  'dim': 'dim',
  'o': 'dim',
  'dim7': 'dim7',
  'o7': 'dim7',
  'aug': 'aug',
  '+': 'aug',
  '6': '6',
  '69': '69',
  '7': '7',
  'dom7': '7',
  '7b5': '7b5',
  'aug7': 'aug7',
  '+7': 'aug7',
  '9': '9',
  '9b5': '9b5',
  'aug9': 'aug9',
  '7b9': '7b9',
  '7#9': '7#9',
  '11': '11',
  '9#11': '9#11',
  '13': '13',
  'maj7': 'maj7',
  'M7': 'maj7',
  'maj7b5': 'maj7b5',
  'maj7#5': 'maj7#5',
  'maj9': 'maj9',
  'M9': 'maj9',
  'maj11': 'maj11',
  'maj13': 'maj13',
  'm6': 'm6',
  'm69': 'm69',
  'm7': 'm7',
  'min7': 'm7',
  'm7b5': 'm7b5',
  'ø7': 'm7b5',
  'ø': 'm7b5',
  'm9': 'm9',
  'min9': 'm9',
  'm11': 'm11',
  'mM7': 'mmaj7',
  'mmaj7': 'mmaj7',
  'mM9': 'mmaj9',
  'mmaj9': 'mmaj9',
  'add9': 'add9',
  'madd9': 'madd9',
  'sus2': 'sus2',
  'sus4': 'sus4',
  '7sus4': '7sus4',
  'alt': 'alt',
};

// Normalize key to match chords-db format
function normalizeKey(key: string): string {
  // chords-db uses: C, Csharp, D, Eb, E, F, Fsharp, G, Ab, A, Bb, B
  const keyMap: Record<string, string> = {
    'C#': 'Csharp',
    'Db': 'Csharp',
    'D#': 'Eb',
    'F#': 'Fsharp',
    'Gb': 'Fsharp',
    'G#': 'Ab',
    'A#': 'Bb',
  };

  return keyMap[key] || key;
}

export function getChordData(chordName: string): ChordData | null {
  // Parse with tonal
  const chord = Chord.get(chordName);
  if (chord.empty) return null;

  const tonic = chord.tonic;
  if (!tonic) return null;

  const normalizedKey = normalizeKey(tonic);

  // Handle slash chords (e.g., C/E, C/G, Cm/G)
  let suffix = SUFFIX_MAP[chord.type] || chord.type;

  // Check if this is a slash chord
  if (chordName.includes('/')) {
    const parts = chordName.split('/');
    if (parts.length === 2) {
      const bassNote = parts[1].trim();
      const baseChordType = chord.type;

      // For major slash chords, use just /Note suffix
      if (baseChordType === 'major' || baseChordType === '') {
        const normalizedBass = normalizeKey(bassNote);
        suffix = `/${normalizedBass}`;
      }
      // For minor slash chords, use m/Note suffix
      else if (baseChordType === 'minor') {
        const normalizedBass = normalizeKey(bassNote);
        suffix = `m/${normalizedBass}`;
      }
    }
  }

  // Handle add9 chords which Tonal parses but returns empty type
  if (chordName.toLowerCase().includes('add9')) {
    if (chordName.toLowerCase().includes('madd9') ||
        (chordName.toLowerCase().includes('m') && chordName.toLowerCase().includes('add9'))) {
      suffix = 'madd9';
    } else {
      suffix = 'add9';
    }
  }

  // Look up in database
  const keyChords = db.chords[normalizedKey];
  if (!keyChords) return null;

  const chordData = keyChords.find((c) => c.suffix === suffix);

  // If slash chord not found, try fallback to base chord
  if (!chordData && suffix.startsWith('/') || suffix.startsWith('m/')) {
    const baseType = suffix.startsWith('m/') ? 'minor' : 'major';
    const fallbackData = keyChords.find((c) => c.suffix === baseType);
    return fallbackData || null;
  }

  return chordData || null;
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

export function getRecommendedVoicing(chordName: string): ChordPosition | null {
  const positions = getChordPositions(chordName);
  if (positions.length === 0) return null;

  const ranked = rankVoicings(positions);
  return ranked[0];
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
