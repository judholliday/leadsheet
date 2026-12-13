import type { ChordPosition } from './index';

/**
 * Guitar tab <-> chord position conversion.
 *
 * A "tab" here is the common one-line chord shape notation, listing the fret
 * played on each string from low E to high E, e.g. `x32010` for an open C.
 * `x` means muted, `0` means open. Frets of 10 or more need separators:
 * `8 10 10 9 8 8` or `8-10-10-9-8-8`.
 */

export const STRING_COUNT = 6;
/** Standard tuning MIDI notes, low E to high E. */
const OPEN_STRING_MIDI = [40, 45, 50, 55, 59, 64];
/** Highest fret we accept in a tab. */
export const MAX_FRET = 24;
/** Widest fret span a single diagram will draw. */
export const MAX_SPAN = 6;

/** Absolute fret per string, low E first. -1 = muted, 0 = open. */
export type AbsoluteFrets = number[];

export type TabParseResult =
  | { ok: true; frets: AbsoluteFrets }
  | { ok: false; error: string };

function parseToken(token: string): number | null {
  const t = token.trim().toLowerCase();
  if (t === 'x' || t === 'm' || t === '-') return -1;
  if (!/^\d{1,2}$/.test(t)) return null;
  return parseInt(t, 10);
}

/** Parse a tab string such as `x32010` or `8 10 10 9 8 8`. */
export function parseTab(input: string): TabParseResult {
  const text = input.trim();
  if (!text) return { ok: false, error: 'Enter a fret for each of the 6 strings' };

  // Separated form: spaces, commas, dashes, pipes or dots between frets.
  // A dash only counts as a separator when it sits between two characters.
  const hasSeparators = /[\s,|.]/.test(text) || /\S-\S/.test(text);
  const tokens = hasSeparators
    ? text.split(/[\s,|.]+|(?<=\S)-(?=\S)/).filter(Boolean)
    : text.split('');

  if (tokens.length !== STRING_COUNT) {
    const hint = hasSeparators
      ? ''
      : ' (use spaces between frets of 10 or higher, e.g. "8 10 10 9 8 8")';
    return {
      ok: false,
      error: `Found ${tokens.length} strings, expected ${STRING_COUNT}${hint}`,
    };
  }

  const frets: number[] = [];
  for (const token of tokens) {
    const fret = parseToken(token);
    if (fret === null) return { ok: false, error: `"${token}" is not a fret number or x` };
    if (fret > MAX_FRET) return { ok: false, error: `Fret ${fret} is above ${MAX_FRET}` };
    frets.push(fret);
  }

  if (frets.every((f) => f === -1)) {
    return { ok: false, error: 'At least one string must be played' };
  }

  const fretted = frets.filter((f) => f > 0);
  if (fretted.length > 0) {
    const span = Math.max(...fretted) - Math.min(...fretted) + 1;
    if (span > MAX_SPAN) {
      return { ok: false, error: `That shape spans ${span} frets; ${MAX_SPAN} is the most a diagram can show` };
    }
  }

  return { ok: true, frets };
}

/** Format absolute frets as a tab string, using separators only when needed. */
export function formatTab(frets: AbsoluteFrets): string {
  const tokens = frets.map((f) => (f < 0 ? 'x' : String(f)));
  return tokens.some((t) => t.length > 1) ? tokens.join(' ') : tokens.join('');
}

/** Parse an optional fingering string such as `032010` (0 or - = no finger). */
export function parseFingers(input: string): { ok: true; fingers: number[] } | { ok: false; error: string } {
  const text = input.trim();
  if (!text) return { ok: true, fingers: Array(STRING_COUNT).fill(0) };
  const tokens = /[\s,]/.test(text) ? text.split(/[\s,]+/).filter(Boolean) : text.split('');
  if (tokens.length !== STRING_COUNT) {
    return { ok: false, error: `Fingering needs ${STRING_COUNT} entries, found ${tokens.length}` };
  }
  const fingers: number[] = [];
  for (const token of tokens) {
    const t = token.toLowerCase();
    if (t === '-' || t === 'x' || t === '0') {
      fingers.push(0);
    } else if (/^[1-4]$/.test(t)) {
      fingers.push(parseInt(t, 10));
    } else {
      return { ok: false, error: `"${token}" is not a finger (1-4, or 0/- for none)` };
    }
  }
  return { ok: true, fingers };
}

export function formatFingers(fingers: number[]): string {
  if (fingers.every((f) => !f)) return '';
  return fingers.map((f) => (f ? String(f) : '0')).join('');
}

/** Convert a position (frets relative to baseFret) back to absolute frets. */
export function positionToAbsoluteFrets(position: ChordPosition): AbsoluteFrets {
  return position.frets.map((f) => (f <= 0 ? f : f + position.baseFret - 1));
}

/** First fret a diagram should start at for these absolute frets. */
export function computeBaseFret(frets: AbsoluteFrets): number {
  const fretted = frets.filter((f) => f > 0);
  if (fretted.length === 0) return 1;
  const max = Math.max(...fretted);
  // Keep open-position shapes anchored at the nut when they fit in 4 frets
  if (max <= 4) return 1;
  return Math.min(...fretted);
}

/**
 * A barre is drawn where one finger holds the same fret on several strings.
 * Without fingering, we infer a barre only for the classic shape: the lowest
 * fret is held on both the lowest fretted string and the highest played
 * string, with nothing open or muted in between.
 */
function detectBarres(relFrets: number[], fingers: number[]): number[] {
  const barres = new Set<number>();
  const hasFingering = fingers.some((f) => f > 0);

  if (hasFingering) {
    const byFingerFret = new Map<string, number>();
    relFrets.forEach((fret, i) => {
      if (fret > 0 && fingers[i] > 0) {
        const key = `${fingers[i]}:${fret}`;
        byFingerFret.set(key, (byFingerFret.get(key) ?? 0) + 1);
      }
    });
    for (const [key, count] of byFingerFret) {
      if (count >= 2) barres.add(parseInt(key.split(':')[1], 10));
    }
    return [...barres];
  }

  const firstFretted = relFrets.findIndex((f) => f > 0);
  const lastPlayed = relFrets.length - 1 - [...relFrets].reverse().findIndex((f) => f >= 0);
  if (firstFretted < 0 || lastPlayed - firstFretted < 2) return [];
  const minFret = relFrets[firstFretted];
  if (relFrets[lastPlayed] !== minFret) return [];
  for (let i = firstFretted; i <= lastPlayed; i++) {
    if (relFrets[i] < minFret) return [];
  }
  return [minFret];
}

/** Build a chord position (the chords-db shape) from absolute frets. */
export function absoluteFretsToPosition(frets: AbsoluteFrets, fingers?: number[]): ChordPosition {
  const baseFret = computeBaseFret(frets);
  const relFrets = frets.map((f) => (f <= 0 ? f : f - baseFret + 1));
  const fingerList = fingers && fingers.length === STRING_COUNT ? fingers : Array(STRING_COUNT).fill(0);
  // Fingers on muted/open strings make no sense
  const cleanFingers = fingerList.map((finger, i) => (frets[i] > 0 ? finger : 0));

  return {
    frets: relFrets,
    fingers: cleanFingers,
    baseFret,
    barres: detectBarres(relFrets, cleanFingers),
    midi: frets
      .map((f, i) => (f < 0 ? -1 : OPEN_STRING_MIDI[i] + f))
      .filter((m) => m >= 0),
  };
}

/** Number of fret rows a diagram needs to draw this position (at least 4). */
export function diagramFretCount(position: ChordPosition): number {
  const maxRel = Math.max(0, ...position.frets);
  return Math.max(4, maxRel);
}

export function samePosition(a: ChordPosition, b: ChordPosition): boolean {
  const fa = positionToAbsoluteFrets(a);
  const fb = positionToAbsoluteFrets(b);
  return fa.every((f, i) => f === fb[i]);
}
