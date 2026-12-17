/**
 * Where bars, beats and chords go on a lead-sheet staff. Shared by the screen
 * and the PDF, which only differ in size; positions are in their own units.
 */
import type { ChordEntry, Measure } from '../../types';
import { keySignatureSpaces } from './engraving';

export interface StaffSize {
  /** Width of a whole line of music. */
  width: number;
  /** Gap between two staff lines. */
  space: number;
  barsPerLine: number;
}

export interface ChordPlace {
  chord: ChordEntry;
  /** Left edge of the chord's first beat. */
  x: number;
  /** Width of all its beats in this bar. */
  room: number;
  isLast: boolean;
}

export interface BarPlace {
  index: number;
  line: number;
  /** Position within its line. */
  column: number;
  x: number;
  width: number;
  /** The bar's opening barline: after the clef, key and time on a line's first bar. */
  startX: number;
  /** Where the beats start (after the clef, key and time on a line's first bar). */
  contentX: number;
  beatWidth: number;
  /** Centre of each beat that has a chord sounding, for the slashes. */
  slashX: number[];
  chords: ChordPlace[];
  isLineStart: boolean;
  isLineEnd: boolean;
  isLast: boolean;
}

/** Widths, in staff spaces, of what starts each line. */
const CLEF = 3.4;
const TIME = 2.4;
const PAD = 0.7;
/** Extra room, in staff spaces, for a repeat sign at either end of a bar. */
const REPEAT = 1.1;

export function headerWidth(keySignature: string, space: number): number {
  return (CLEF + keySignatureSpaces(keySignature) + PAD + TIME) * space;
}

/** Bars per line that fit a width: up to 4, each with room for its beats. */
export function barsPerLineFor(width: number, beatsPerBar: number, keySignature: string, space: number): number {
  const minBar = Math.max(9, beatsPerBar * 2.6) * space;
  const fit = Math.floor((width - headerWidth(keySignature, space)) / minBar);
  return Math.min(4, Math.max(1, fit));
}

export function layoutStaff(
  measures: Measure[],
  beatsPerBar: number,
  keySignature: string,
  { width, space, barsPerLine }: StaffSize
): BarPlace[] {
  const header = headerWidth(keySignature, space);
  const barWidth = (width - header) / barsPerLine;
  const pad = 0.6 * space;

  return measures.map((measure, index) => {
    const line = Math.floor(index / barsPerLine);
    const column = index % barsPerLine;
    const isLineStart = column === 0;
    const x = isLineStart ? 0 : header + column * barWidth;
    const startX = isLineStart ? header : x;
    // Repeat signs take some of the bar, so the beats move in to make room.
    const left = measure.repeatStart ? REPEAT * space : 0;
    const right = measure.repeatEnd ? REPEAT * space : 0;
    const contentX = startX + pad + left;
    const beatWidth = (barWidth - 2 * pad - left - right) / beatsPerBar;

    let beat = 0;
    const slashX: number[] = [];
    const chords = measure.chords.map((chord, i) => {
      const place = {
        chord,
        x: contentX + beat * beatWidth,
        room: chord.beats * beatWidth,
        isLast: i === measure.chords.length - 1,
      };
      for (let b = 0; b < chord.beats && beat + b < beatsPerBar; b++) {
        slashX.push(contentX + (beat + b + 0.5) * beatWidth);
      }
      beat += chord.beats;
      return place;
    });

    return {
      index,
      line,
      column,
      x,
      width: isLineStart ? header + barWidth : barWidth,
      startX,
      contentX,
      beatWidth,
      slashX,
      chords,
      isLineStart,
      isLineEnd: column === barsPerLine - 1 || index === measures.length - 1,
      isLast: index === measures.length - 1,
    };
  });
}

export interface FittedLabel {
  text: string;
  size: number;
  /** False when even the smallest size doesn't fit: the renderer staggers it. */
  fits: boolean;
}

/**
 * Shrink a chord label to the room it has. A held-over chord that still
 * doesn't fit becomes a dash, since its name is in the bar before.
 * `charWidth` is the average character width at size 1 for the font used.
 */
export function fitLabel(
  chord: ChordEntry,
  room: number,
  sizes: number[],
  charWidth: number
): FittedLabel {
  const text = chord.tie ? `(${chord.name})` : chord.name;
  for (const size of sizes) {
    if (text.length * size * charWidth <= room) return { text, size, fits: true };
  }
  if (chord.tie) return { text: '–', size: sizes[0], fits: true };
  return { text, size: sizes[sizes.length - 1], fits: false };
}

/** For each chord in a bar, whether to lift its label so crowded labels don't collide. */
export function staggered(labels: FittedLabel[]): boolean[] {
  const crowded = labels.some((l) => !l.fits);
  return labels.map((_, i) => crowded && i % 2 === 1);
}

/**
 * Break text into at most `maxLines` lines of about `maxChars` characters,
 * at spaces where possible; what doesn't fit ends in "…". For the PDF, which
 * can't wrap text itself.
 */
export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const width = Math.max(1, Math.floor(maxChars));
  const lines: string[] = [];
  let rest = text.trim();
  while (rest && lines.length < maxLines) {
    if (rest.length <= width) {
      lines.push(rest);
      rest = '';
      break;
    }
    const space = rest.lastIndexOf(' ', width);
    const cut = space > 0 ? space : width;
    lines.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest && lines.length) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = (last.length >= width ? last.slice(0, width - 1) : last) + '…';
  }
  return lines;
}
