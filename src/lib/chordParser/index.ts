import { Chord } from 'tonal';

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
};

const BEAT_PATTERNS = [
  /for\s+(\d+)\s*beats?/i,      // "for 2 beats" or "for 2"
  /(\d+)\s*beats?$/i,            // "2 beats" at end
  /\s+(\d+)$/,                   // just a number at the end "C 2" or "Gb 4"
];

export function parseChordInput(input: string): ParsedChord | null {
  const normalizedInput = input.toLowerCase().trim();

  // Extract beats
  let beats = 4; // default
  for (const pattern of BEAT_PATTERNS) {
    const match = normalizedInput.match(pattern);
    if (match) {
      beats = parseInt(match[1], 10);
      break;
    }
  }

  // Remove beat information from input
  let chordPart = normalizedInput
    .replace(/for\s+\d+\s*beats?/gi, '')
    .replace(/\d+\s*beats?$/gi, '')
    .replace(/\s+\d+$/g, '')  // Remove trailing number
    .trim();

  // Try direct chord symbol first (like "Cmaj7", "Am", etc.)
  const directChord = tryParseDirectChord(chordPart);
  if (directChord) {
    return { name: directChord, beats };
  }

  // Try parsing spoken format
  const spokenChord = parseSpokenChord(chordPart);
  if (spokenChord) {
    return { name: spokenChord, beats };
  }

  return null;
}

function tryParseDirectChord(input: string): string | null {
  // Capitalize the first letter
  const chord = input.charAt(0).toUpperCase() + input.slice(1);

  // Use tonal to validate
  const chordData = Chord.get(chord);
  if (chordData.empty) {
    return null;
  }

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

  for (const key of sortedQualities) {
    if (remaining === key || remaining.startsWith(key + ' ')) {
      quality = QUALITY_MAP[key];
      break;
    }
  }

  const chord = note + quality;

  // Validate with tonal
  const chordData = Chord.get(chord);
  if (chordData.empty) {
    // Try without quality
    const simpleChord = Chord.get(note);
    if (!simpleChord.empty) {
      return note;
    }
    return null;
  }

  return chord;
}

// Parse voice commands for key and time signature
export function parseVoiceCommand(input: string): { type: string; value: unknown } | null {
  const normalized = input.toLowerCase().trim();

  // Key signature: "key of G major", "key G", etc.
  const keyMatch = normalized.match(/key\s+(?:of\s+)?([a-g])(?:\s*(sharp|flat|#|b))?\s*(major|minor)?/i);
  if (keyMatch) {
    let key = keyMatch[1].toUpperCase();
    if (keyMatch[2]) {
      const accidental = keyMatch[2].toLowerCase();
      if (accidental === 'sharp' || accidental === '#') {
        key += '#';
      } else if (accidental === 'flat' || accidental === 'b') {
        key += 'b';
      }
    }
    return { type: 'key', value: key };
  }

  // Time signature: "time signature 3/4", "3 4 time", etc.
  const timeMatch = normalized.match(/(?:time\s+(?:signature\s+)?)?(\d+)\s*[\/\s]\s*(\d+)(?:\s+time)?/);
  if (timeMatch) {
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
