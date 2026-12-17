import { MAX_CHORD_BEATS, readChord } from '.';

export interface SpokenChord {
  name: string;
  beats: number;
}

export interface SpokenResult {
  chords: SpokenChord[];
  /** Words that weren't understood, for telling the user. */
  unknown: string[];
  /** Problems with words that were understood, such as "C for 40 beats". */
  errors: string[];
}

const NUMBER_WORDS: Record<string, string> = {
  one: '1', won: '1', two: '2', three: '3', four: '4', five: '5', six: '6',
  seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12',
  thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16',
  sixth: '6', seventh: '7', ninth: '9', eleventh: '11', thirteenth: '13',
};

const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };

// What speech recognition writes when it hears a note letter on its own.
const SOUNDS_LIKE: Record<string, string> = {
  see: 'c', sea: 'c', si: 'c',
  dee: 'd',
  ee: 'e', he: 'e',
  eff: 'f', ef: 'f',
  gee: 'g', ji: 'g', jee: 'g',
  ay: 'a', eh: 'a', hey: 'a',
  be: 'b', bee: 'b',
  miner: 'minor', majour: 'major', sharpe: 'sharp',
};

// Words between chords that mean nothing: "C then G and then D".
const FILLER = new Set(['then', 'and', 'next', 'followed', 'by', 'comma', 'chord', 'chords', 'um', 'uh', 'play', 'plus', 'after', 'that']);

const isBeat = (w?: string) => w === 'beat' || w === 'beats';
const isBar = (w?: string) => !!w && /^(bars?|measures?)$/.test(w);
const isNumber = (w?: string) => !!w && /^\d+$/.test(w);

/** Lowercase words with number words as digits and common mishearings fixed. */
export function toWords(text: string): string[] {
  const raw = text
    .toLowerCase()
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[.,!?;:"“”()]/g, ' ')
    .replace(/(\w)-(\w)/g, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
  // "ninety five" is 95; "one hundred and twenty" is 120.
  const words: string[] = [];
  const push = (word: string) => {
    // "100 20" (from "one hundred twenty") is 120.
    const last = Number(words[words.length - 1]);
    if (last >= 100 && last % 100 === 0 && /^\d\d?$/.test(word)) words[words.length - 1] = String(last + Number(word));
    else words.push(word);
  };
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === 'hundred') {
      const before = Number(words[words.length - 1]);
      const hundreds = (before >= 1 && before <= 9 ? before : 1) * 100;
      if (before >= 1 && before <= 9) words.pop();
      else if (words[words.length - 1] === 'a') words.pop();
      if (raw[i + 1] === 'and') i++;
      words.push(String(hundreds));
      continue;
    }
    const tens = TENS[raw[i]];
    if (tens) {
      const unit = Number(NUMBER_WORDS[raw[i + 1]]);
      if (unit >= 1 && unit <= 9) i++;
      push(String(tens + (unit >= 1 && unit <= 9 ? unit : 0)));
    } else {
      push(NUMBER_WORDS[raw[i]] ?? SOUNDS_LIKE[raw[i]] ?? raw[i]);
    }
  }

  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const next = words[i + 1];
    const unit = isBeat(next) || isBar(next);
    // "to beats" / "too bars" is "two".
    if ((w === 'to' || w === 'too') && unit) out.push('2');
    // "for beats" is "four beats"; "for for beats" is "for four beats".
    else if (w === 'for' && unit) out.push('4');
    // "42 beats" is usually "for two beats" run together.
    else if (/^4[1-9]$/.test(w) && unit && out[out.length - 1] !== 'for') out.push('for', w.slice(1));
    else out.push(w);
  }
  return out;
}

/**
 * Read what someone said, such as "C for two beats then G seven for a bar",
 * "two bars of A minor" or "F over A, half a bar". A chord with no length
 * gets 4 beats, like typed chords. `beatsPerBar` sizes "a bar".
 */
export function parseSpokenChords(text: string, beatsPerBar = 4): SpokenResult {
  const w = toWords(text);
  const chords: SpokenChord[] = [];
  const unknown: string[] = [];
  const errors: string[] = [];

  /** A length starting at i: "for 2", "2 beats", "for a bar", "half a bar", "3 bars". */
  function readLength(i: number, allowBare: boolean): { beats: number; end: number } | null {
    let j = i;
    const saidFor = w[j] === 'for';
    if (saidFor) j++;
    if (w[j] === 'half') {
      j++;
      if (w[j] === 'a' || w[j] === 'of') j++;
      if (isBar(w[j])) return { beats: Math.max(1, Math.round(beatsPerBar / 2)), end: j + 1 };
      return null;
    }
    let count = 1;
    let counted = false;
    if (isNumber(w[j])) {
      count = Number(w[j]);
      counted = true;
      j++;
    } else if (w[j] === 'a' || w[j] === 'an') {
      j++;
    }
    if (w[j] === 'whole' || w[j] === 'full') j++;
    if (isBeat(w[j])) return { beats: count, end: j + 1 };
    if (isBar(w[j])) return { beats: count * beatsPerBar, end: j + 1 };
    if (counted && (saidFor || allowBare)) return { beats: count, end: j };
    return null;
  }

  /** The longest run of words from i that reads as a chord, plus "over E" for a bass note. */
  function readChordAt(i: number): { name: string; end: number } | null {
    for (let len = Math.min(6, w.length - i); len >= 1; len--) {
      const end = i + len;
      // In "G 6 beats" the 6 is the length, not part of the chord.
      if (isNumber(w[end - 1]) && (isBeat(w[end]) || isBar(w[end]))) continue;
      const name = readChord(w.slice(i, end).join(' '));
      if (!name) continue;
      // Bass note: "C over E", "C slash E", "C on E", "C sharp over G sharp".
      if (['over', 'slash', 'on'].includes(w[end] ?? '') && w[end + 1]) {
        for (const bassLen of [2, 1]) {
          const bassWords = w.slice(end + 1, end + 1 + bassLen);
          if (bassWords.length !== bassLen) continue;
          const bass = readChord(bassWords.join(' '));
          if (!bass || !/^[A-G][#b]?$/.test(bass)) continue;
          const slash = readChord(`${name}/${bass}`);
          if (slash) return { name: slash, end: end + 1 + bassLen };
        }
      }
      return { name, end };
    }
    return null;
  }

  function add(name: string, beats: number) {
    if (beats < 1 || beats > MAX_CHORD_BEATS) {
      errors.push(`${name} can't last ${beats} beats (1 to ${MAX_CHORD_BEATS}).`);
    } else {
      chords.push({ name, beats });
    }
  }

  let i = 0;
  while (i < w.length) {
    if (FILLER.has(w[i])) {
      i++;
      continue;
    }
    // Length first: "two beats of C", "a bar of G".
    const lead = readLength(i, false);
    if (lead && w[lead.end] === 'of') {
      const chord = readChordAt(lead.end + 1);
      if (chord) {
        add(chord.name, lead.beats);
        i = chord.end;
        continue;
      }
    }
    const chord = readChordAt(i);
    if (!chord) {
      unknown.push(w[i]);
      i++;
      continue;
    }
    i = chord.end;
    const length = readLength(i, true);
    if (length) i = length.end;
    add(chord.name, length?.beats ?? 4);
  }

  return { chords, unknown, errors };
}
