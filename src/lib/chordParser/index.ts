import { Chord, Key } from 'tonal';

interface ParsedChord {
  name: string;
  beats: number;
}

// Map spoken words to chord notation
const NOTE_MAP: Record<string, string> = {
  'c': 'C', 'c#': 'C#', 'c sharp': 'C#', 'c-sharp': 'C#',
  'd flat': 'Db', 'd-flat': 'Db', 'db': 'Db',
  'd': 'D', 'd#': 'D#', 'd sharp': 'D#', 'd-sharp': 'D#',
  'e flat': 'Eb', 'e-flat': 'Eb', 'eb': 'Eb',
  'e': 'E',
  'f': 'F', 'f#': 'F#', 'f sharp': 'F#', 'f-sharp': 'F#',
  'g flat': 'Gb', 'g-flat': 'Gb', 'gb': 'Gb',
  'g': 'G', 'g#': 'G#', 'g sharp': 'G#', 'g-sharp': 'G#',
  'a flat': 'Ab', 'a-flat': 'Ab', 'ab': 'Ab',
  'a': 'A', 'a#': 'A#', 'a sharp': 'A#', 'a-sharp': 'A#',
  'b flat': 'Bb', 'b-flat': 'Bb', 'bb': 'Bb',
  'b': 'B',
};

const QUALITY_MAP: Record<string, string> = {
  'major': '',
  'maj': '',
  'minor': 'm',
  'min': 'm',
  'm': 'm',
  'diminished': 'dim',
  'dim': 'dim',
  'augmented': 'aug',
  'aug': 'aug',
  'dominant': '7',
  'dom': '7',
  'major 7': 'maj7',
  'major seventh': 'maj7',
  'maj7': 'maj7',
  'major7': 'maj7',
  'minor 7': 'm7',
  'minor seventh': 'm7',
  'min7': 'm7',
  'minor7': 'm7',
  'm7': 'm7',
  'dominant 7': '7',
  'dominant seventh': '7',
  '7': '7',
  'seventh': '7',
  'diminished 7': 'dim7',
  'dim7': 'dim7',
  'half diminished': 'm7b5',
  'half-diminished': 'm7b5',
  'minor 7 flat 5': 'm7b5',
  'm7b5': 'm7b5',
  'suspended 2': 'sus2',
  'sus2': 'sus2',
  'suspended 4': 'sus4',
  'sus4': 'sus4',
  'sus 2': 'sus2',
  'sus 4': 'sus4',
  'minor 11': 'm11',
  'suspended': 'sus4',
  'sus': 'sus4',
  'add 9': 'add9',
  'add9': 'add9',
  '9': '9',
  'ninth': '9',
  '11': '11',
  'eleventh': '11',
  '13': '13',
  'thirteenth': '13',
  '6': '6',
  'sixth': '6',
  'minor 6': 'm6',
  'm6': 'm6',
  'major 9': 'maj9',
  'maj9': 'maj9',
  'minor 9': 'm9',
  'm9': 'm9',
  'seven': '7',
  'major seven': 'maj7',
  'minor seven': 'm7',
  'nine': '9',
  'six': '6',
};

/** Longest a single chord may be, in beats. */
export const MAX_CHORD_BEATS = 32;

export type ChordParseResult = { chord: ParsedChord } | { error: string };

// Spellings people type for a chord quality, mapped to the usual symbol.
const SUFFIX_ALIASES: Record<string, string> = {
  M: '', maj: '', major: '',
  min: 'm', '-': 'm', minor: 'm',
  M7: 'maj7', Maj7: 'maj7', MAJ7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7',
  M9: 'maj9', Maj9: 'maj9',
  min7: 'm7', '-7': 'm7',
};

// Explicit beat counts: "for 2", "for 2 beats", "2 beats".
const EXPLICIT_BEATS = [/\s+for\s+(\d+)(?:\s*beats?)?$/i, /\s+(\d+)\s*beats?$/i];
// A bare number after the chord: "C 4". Only used if the number can't be part of the chord.
const TRAILING_NUMBER = /\s+(\d+)$/;

/**
 * Read one chord entry such as "Cmaj7 for 2", "C 4", "Gb", "a minor 7" or "C/E 2".
 * Numbers that can belong to the chord do: "g 7" is G7, "a minor 7" is Am7.
 * Use "for N" to give those chords a length: "G 7 for 2".
 */
export function parseChordEntry(input: string): ChordParseResult {
  let text = input.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/\s+/g, ' ');
  if (!text) return { error: 'Type a chord, for example C, Am7 or F#m for 2.' };

  let beats: number | null = null;
  for (const pattern of EXPLICIT_BEATS) {
    const m = text.match(pattern);
    if (m) {
      beats = parseInt(m[1], 10);
      text = text.slice(0, m.index).trim();
      break;
    }
  }

  let name = readChord(text);
  if (!name && beats === null) {
    const m = text.match(TRAILING_NUMBER);
    if (m) {
      const rest = text.slice(0, m.index).trim();
      const chord = readChord(rest);
      if (chord) {
        name = chord;
        beats = parseInt(m[1], 10);
      }
    }
  }

  if (!name) {
    return { error: `Couldn't read "${text || input.trim()}" as a chord. Try C, Am7, F#m, Bb/D or "G 7 for 2".` };
  }
  if (beats === null) beats = 4;
  if (beats < 1 || beats > MAX_CHORD_BEATS) {
    return { error: `A chord can last 1 to ${MAX_CHORD_BEATS} beats (got ${beats}).` };
  }
  return { chord: { name, beats } };
}

/** Like parseChordEntry, but returns null instead of an explanation. */
export function parseChordInput(input: string): ParsedChord | null {
  const result = parseChordEntry(input);
  return 'chord' in result ? result.chord : null;
}

/**
 * Split "G D/F# Em 2 C" into chord entries ("G", "D/F#", "Em 2", "C"): each
 * chord symbol starts a new entry, and the words after it ("2", "for 2 beats")
 * stay with it. Null if it doesn't start with a chord symbol.
 */
function splitAtChords(text: string): string[] | null {
  const groups: string[][] = [];
  for (const word of text.replace(/♯/g, '#').replace(/♭/g, 'b').split(/\s+/)) {
    if (!/^\d+$/.test(word) && tryParseDirectChord(word)) groups.push([word]);
    else if (groups.length) groups[groups.length - 1].push(word);
    else return null;
  }
  return groups.map((g) => g.join(' '));
}

/**
 * Read a list such as "C 4, Am 4, F 2, G 2" or "G D/F# Em C": commas
 * (or ; and |) separate chords, and so do spaces between chord symbols.
 * Returns every chord, or the first error (naming the entry) if any entry fails.
 */
export function parseChordList(input: string): { chords: ParsedChord[] } | { error: string } {
  const parts = input.split(/[,;|]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return { error: 'Type a chord, for example C, Am7 or F#m for 2.' };
  const chords: ParsedChord[] = [];
  for (const part of parts) {
    const result = parseChordEntry(part);
    if ('error' in result) {
      // Not one chord: maybe several separated by spaces ("G D/F# Em C").
      const entries = splitAtChords(part);
      const several = entries && entries.length > 1 ? entries.map(parseChordEntry) : null;
      if (several && several.every((r) => 'chord' in r)) {
        for (const r of several) if ('chord' in r) chords.push(r.chord);
        continue;
      }
      // Say which entry failed, unless the message already quotes it.
      const named = parts.length === 1 || result.error.includes(part);
      return { error: named ? result.error : `${part}: ${result.error}` };
    }
    chords.push(result.chord);
  }
  return { chords };
}

/** A chord symbol ("Cmaj7", "am", "C/e") or a spoken chord ("a minor seven"). */
export function readChord(text: string): string | null {
  if (!text) return null;
  return (!/\s/.test(text) && tryParseDirectChord(text)) || parseSpokenChord(text.toLowerCase());
}

const DIRECT_RE = /^([a-gA-G])([#b]?)(.*?)(?:\/([a-gA-G])([#b]?))?$/;

function tryParseDirectChord(input: string): string | null {
  const m = DIRECT_RE.exec(input);
  if (!m) return null;
  const [, root, accidental, rawSuffix, bass, bassAccidental] = m;
  const suffix = SUFFIX_ALIASES[rawSuffix] ?? rawSuffix;
  const chord =
    root.toUpperCase() + accidental + suffix + (bass ? `/${bass.toUpperCase()}${bassAccidental}` : '');

  // Use tonal to validate
  if (Chord.get(chord).empty) return null;
  return chord;
}

function parseSpokenChord(input: string): string | null {
  // Try to find a note at the beginning
  let note = '';
  let remaining = input;

  // Sort keys by length (descending) to match longer patterns first
  const sortedNotes = Object.keys(NOTE_MAP).sort((a, b) => b.length - a.length);

  for (const key of sortedNotes) {
    if (remaining.startsWith(key)) {
      note = NOTE_MAP[key];
      remaining = remaining.slice(key.length).trim();
      break;
    }
  }

  if (!note) {
    return null;
  }

  // Try to find a quality
  let quality = '';
  const sortedQualities = Object.keys(QUALITY_MAP).sort((a, b) => b.length - a.length);

  if (remaining) {
    const key = sortedQualities.find((k) => remaining === k);
    if (key === undefined) return null;
    quality = QUALITY_MAP[key];
  }

  const chord = note + quality;
  return Chord.get(chord).empty ? null : chord;
}

/** Key signatures the app can show (the Key menu). */
export const KEY_SIGNATURES = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'];

// Sharp spellings that aren't usable major key signatures, mapped to their flat twins.
const ENHARMONIC_KEY: Record<string, string> = { 'C#': 'Db', 'D#': 'Eb', 'G#': 'Ab', 'A#': 'Bb', Cb: 'B', Fb: 'E', 'E#': 'F', 'B#': 'C' };

/**
 * The key signature to show for a spoken or typed key. Minor keys use their
 * relative major's signature (E minor -> G). Returns null if there is none.
 */
export function toKeySignature(tonic: string, minor = false): string | null {
  let key = tonic.charAt(0).toUpperCase() + tonic.slice(1);
  if (minor) {
    const major = Key.minorKey(key).relativeMajor;
    if (!major) return null;
    key = major;
  }
  key = ENHARMONIC_KEY[key] ?? key;
  return KEY_SIGNATURES.includes(key) ? key : null;
}

const VOICE_TIME_SIGNATURES = ['2/4', '3/4', '4/4', '6/8'];

// Parse voice commands for key and time signature
export function parseVoiceCommand(input: string): { type: string; value: unknown } | null {
  const normalized = input.toLowerCase().trim();

  // Key signature: "key of G major", "key of E minor", "key of B flat"
  const keyMatch = normalized.match(/\bkey\s+(?:of\s+)?([a-g])(?:\s*(sharp|flat|#|b)\b)?(?:\s*(major|minor))?/i);
  if (keyMatch) {
    let tonic = keyMatch[1].toUpperCase();
    const accidental = keyMatch[2]?.toLowerCase();
    if (accidental === 'sharp' || accidental === '#') tonic += '#';
    else if (accidental === 'flat' || accidental === 'b') tonic += 'b';
    const key = toKeySignature(tonic, keyMatch[3]?.toLowerCase() === 'minor');
    return key ? { type: 'key', value: key } : null;
  }

  // Time signature: "time signature 3/4", "3 4 time", "6/8"
  const timeMatch =
    normalized.match(/\btime\s+(?:signature\s+)?(\d+)\s*(?:\/|over|\s)\s*(\d+)/) ??
    normalized.match(/^(\d+)\s*(?:\/|over|\s)\s*(\d+)\s+time$/) ??
    normalized.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (timeMatch && VOICE_TIME_SIGNATURES.includes(`${timeMatch[1]}/${timeMatch[2]}`)) {
    return {
      type: 'time',
      value: {
        beats: parseInt(timeMatch[1], 10),
        noteValue: parseInt(timeMatch[2], 10),
      },
    };
  }

  return null;
}
