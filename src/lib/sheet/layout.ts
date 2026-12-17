/**
 * Keeping bars the right length.
 *
 * Edits work on a timeline of chords and gaps (beats with no new chord), which
 * is then cut into bars of the time signature's length. A chord that runs past
 * a barline continues in the next bar as a "tie" piece (`tie: true`), which is
 * shown in brackets and is not re-strummed. A gap stays a gap, so deleting or
 * shortening a chord doesn't pull later chords into earlier bars.
 */
import type { ChordEntry, Measure } from '../../types';
import { formOf } from './form';

export type TimelineItem =
  | { kind: 'chord'; chord: ChordEntry } // chord.beats is the full length, ties included
  | { kind: 'rest'; beats: number };

let counter = 0;
export function generateId(): string {
  counter = (counter + 1) % 1e6;
  return Math.random().toString(36).substring(2, 8) + counter.toString(36);
}

export function createEmptyMeasure(): Measure {
  return { id: generateId(), chords: [] };
}

const itemBeats = (item: TimelineItem) => (item.kind === 'chord' ? item.chord.beats : item.beats);

/** The sheet as a list of whole chords and gaps, bar by bar. */
export function toTimeline(measures: Measure[], beatsPerBar: number): TimelineItem[] {
  const items: TimelineItem[] = [];
  for (const measure of measures) {
    let used = 0;
    for (const chord of measure.chords) {
      const beats = Math.max(1, Math.round(chord.beats) || 1);
      used += beats;
      const last = items[items.length - 1];
      if (chord.tie && last?.kind === 'chord' && last.chord.name === chord.name) {
        last.chord = { ...last.chord, beats: last.chord.beats + beats };
      } else {
        items.push({ kind: 'chord', chord: { ...chord, beats, tie: undefined } });
      }
    }
    if (used < beatsPerBar) items.push({ kind: 'rest', beats: beatsPerBar - used });
  }
  return items;
}

/**
 * Cut a timeline into bars. Trailing gaps are dropped; the result ends with an
 * empty bar when the last bar is full (somewhere to add the next chord), and
 * has at least `minBars` bars. Bar ids and form markings (sections, repeats,
 * endings) are kept from `previous` by position.
 */
export function layoutTimeline(
  items: TimelineItem[],
  beatsPerBar: number,
  minBars = 1,
  previous: Measure[] = []
): Measure[] {
  const trimmed = [...items];
  while (trimmed.length && trimmed[trimmed.length - 1].kind === 'rest') trimmed.pop();

  const chordsPerBar: ChordEntry[][] = [[]];
  let room = beatsPerBar;
  for (const item of trimmed) {
    let left = itemBeats(item);
    let first = true;
    while (left > 0) {
      if (room === 0) {
        chordsPerBar.push([]);
        room = beatsPerBar;
      }
      const take = Math.min(left, room);
      if (item.kind === 'chord') {
        const piece: ChordEntry = first
          ? { ...item.chord, beats: take, tie: undefined }
          : { id: generateId(), name: item.chord.name, beats: take, voicingIndex: item.chord.voicingIndex, tie: true };
        if (!piece.tie) delete piece.tie;
        chordsPerBar[chordsPerBar.length - 1].push(piece);
      }
      left -= take;
      room -= take;
      first = false;
    }
  }
  if (trimmed.length && room === 0) chordsPerBar.push([]);
  while (chordsPerBar.length < minBars) chordsPerBar.push([]);

  return chordsPerBar.map((chords, i) => ({ ...formOf(previous[i]), id: previous[i]?.id ?? generateId(), chords }));
}

/** Re-cut bars (e.g. for a new time signature, or to repair overfull bars). */
export function relayout(measures: Measure[], fromBeatsPerBar: number, toBeatsPerBar: number, keepBarCount = false): Measure[] {
  const bars = layoutTimeline(
    toTimeline(measures, fromBeatsPerBar),
    toBeatsPerBar,
    keepBarCount ? measures.length : 1,
    measures
  );
  return fromBeatsPerBar === toBeatsPerBar ? bars : moveFormToNewBars(measures, bars, fromBeatsPerBar, toBeatsPerBar);
}

/**
 * With a new bar length, put each bar's form markings on the new bar that
 * starts nearest the same beat, so a section label stays with its music.
 */
function moveFormToNewBars(old: Measure[], bars: Measure[], fromBeatsPerBar: number, toBeatsPerBar: number): Measure[] {
  const result = bars.map((bar) => ({ id: bar.id, chords: bar.chords }) as Measure);
  const last = result.length - 1;
  old.forEach((bar, i) => {
    const { repeatEnd, ...form } = formOf(bar);
    if (Object.keys(form).length) {
      const target = result[Math.min(last, Math.round((i * fromBeatsPerBar) / toBeatsPerBar))];
      // Two old bars can land on one new bar: keep both bars' words.
      const lyrics = [target.lyrics, form.lyrics].filter(Boolean).join(' ');
      Object.assign(target, form, lyrics ? { lyrics } : {});
    }
    // A repeat end belongs to the end of the bar.
    if (repeatEnd) {
      const target = Math.max(0, Math.min(last, Math.round(((i + 1) * fromBeatsPerBar) / toBeatsPerBar) - 1));
      result[target].repeatEnd = repeatEnd;
    }
  });
  return result;
}

/** Add chords after the last chord of the sheet. */
export function appendChords(measures: Measure[], beatsPerBar: number, chords: Omit<ChordEntry, 'id'>[]): Measure[] {
  const items = toTimeline(measures, beatsPerBar);
  while (items.length && items[items.length - 1].kind === 'rest') items.pop();
  for (const chord of chords) items.push({ kind: 'chord', chord: { ...chord, id: generateId() } });
  return layoutTimeline(items, beatsPerBar, measures.length, measures);
}

/**
 * Add a chord after the chords already in a bar. It uses empty beats there
 * first; if the bar is full (or the chord is longer than the space), later
 * chords move along to make room.
 */
export function insertChordInBar(
  measures: Measure[],
  beatsPerBar: number,
  measureIndex: number,
  chord: Omit<ChordEntry, 'id'>
): Measure[] {
  const used = (measures[measureIndex]?.chords ?? []).reduce((sum, c) => sum + c.beats, 0);
  const at = measureIndex * beatsPerBar + used;
  const items = toTimeline(measures, beatsPerBar);

  // Find where `at` falls, splitting a gap if it falls inside one.
  let pos = 0;
  let index = items.length;
  for (let i = 0; i < items.length; i++) {
    const len = itemBeats(items[i]);
    if (pos === at) {
      index = i;
      break;
    }
    if (pos < at && at < pos + len) {
      const item = items[i];
      // `at` is inside a gap or a chord that runs on past the bar: split it there.
      // The chord's second part becomes a chord of its own after the new one.
      const after: TimelineItem =
        item.kind === 'rest'
          ? { kind: 'rest', beats: pos + len - at }
          : { kind: 'chord', chord: { ...item.chord, id: generateId(), beats: pos + len - at } };
      const before: TimelineItem =
        item.kind === 'rest' ? { kind: 'rest', beats: at - pos } : { kind: 'chord', chord: { ...item.chord, beats: at - pos } };
      items.splice(i, 1, before, after);
      index = i + 1;
      break;
    }
    pos += len;
  }
  if (index === items.length && pos < at) items.push({ kind: 'rest', beats: at - pos });

  items.splice(index, 0, { kind: 'chord', chord: { ...chord, id: generateId() } });
  absorbFollowingRest(items, index, chord.beats);
  return layoutTimeline(items, beatsPerBar, measures.length, measures);
}

/** Change a chord's name and/or full length (ties included). */
export function updateChordInSheet(
  measures: Measure[],
  beatsPerBar: number,
  chordId: string,
  updates: Partial<ChordEntry>
): Measure[] {
  const items = toTimeline(measures, beatsPerBar);
  const index = items.findIndex((it) => it.kind === 'chord' && it.chord.id === chordId);
  if (index < 0) return measures;
  const item = items[index] as { kind: 'chord'; chord: ChordEntry };
  const oldBeats = item.chord.beats;
  const newBeats = updates.beats ?? oldBeats;
  item.chord = { ...item.chord, ...updates, beats: newBeats, tie: undefined };

  if (newBeats > oldBeats) absorbFollowingRest(items, index, newBeats - oldBeats);
  else if (newBeats < oldBeats) items.splice(index + 1, 0, { kind: 'rest', beats: oldBeats - newBeats });
  return layoutTimeline(items, beatsPerBar, measures.length, measures);
}

/** Remove a chord (and its tie pieces), leaving its beats empty. */
export function removeChordFromSheet(measures: Measure[], beatsPerBar: number, chordId: string): Measure[] {
  const items = toTimeline(measures, beatsPerBar);
  const index = items.findIndex((it) => it.kind === 'chord' && it.chord.id === chordId);
  if (index < 0) return measures;
  items[index] = { kind: 'rest', beats: itemBeats(items[index]) };
  return layoutTimeline(items, beatsPerBar, measures.length, measures);
}

/** A chord's full length: its own beats plus any tie pieces after it. */
export function fullChordBeats(measures: Measure[], measureIndex: number, chordId: string): number {
  let total = 0;
  let found = false;
  for (let m = measureIndex; m < measures.length; m++) {
    for (const chord of measures[m].chords) {
      if (!found) {
        if (chord.id === chordId) {
          found = true;
          total = chord.beats;
        }
      } else if (chord.tie) {
        total += chord.beats;
      } else {
        return total;
      }
    }
  }
  return total;
}

/** Fill `beats` of the space the chord at `index` needs from the gap right after it. */
function absorbFollowingRest(items: TimelineItem[], index: number, beats: number) {
  const next = items[index + 1];
  if (next?.kind !== 'rest') return;
  const take = Math.min(next.beats, beats);
  if (take === next.beats) items.splice(index + 1, 1);
  else items[index + 1] = { kind: 'rest', beats: next.beats - take };
}

/** The bar the next added chord starts in: after the last chord of the sheet. */
export function nextChordBar(measures: Measure[], beatsPerBar: number): number {
  for (let i = measures.length - 1; i >= 0; i--) {
    const used = measures[i].chords.reduce((sum, c) => sum + c.beats, 0);
    if (used > 0) return used >= beatsPerBar ? i + 1 : i;
  }
  return 0;
}

/** The last chord of the sheet that isn't a held-over piece of the one before. */
export function lastChord(measures: Measure[]): { measureIndex: number; chord: ChordEntry } | null {
  for (let i = measures.length - 1; i >= 0; i--) {
    const chords = measures[i].chords;
    for (let j = chords.length - 1; j >= 0; j--) {
      if (!chords[j].tie) return { measureIndex: i, chord: chords[j] };
    }
  }
  return null;
}
