/**
 * Turn per-beat analysis into lead sheet measures.
 */
import type { ChordEntry, Measure } from '../../types';
import { chordName, labelChords, meterFor } from './analysis';
import type { AnalysisResult, MeterEstimate } from './analysis';

function id(): string {
  return Math.random().toString(36).substring(2, 9);
}

export interface DetectedSheet {
  measures: Measure[];
  meter: MeterEstimate;
  /** Audio time (seconds) of every beat that ended up in the sheet, in order. */
  sheetBeatTimes: number[];
}

/**
 * Group beat chords into bars. Beats before the first downbeat (a pickup) are dropped.
 * Pass beatsPerBar to override the detected meter.
 */
export function buildMeasures(result: AnalysisResult, keySignature: string, beatsPerBar?: number): DetectedSheet {
  const meter =
    beatsPerBar && beatsPerBar !== result.meter.beatsPerBar ? meterFor(result.features, beatsPerBar) : result.meter;
  const beatChords =
    meter === result.meter ? result.beatChords : labelChords(result.features, meter);

  const M = meter.beatsPerBar;
  const measures: Measure[] = [];
  const sheetBeatTimes: number[] = [];
  let previous: string | null = null;

  for (let start = meter.downbeatIndex; start < beatChords.length; start += M) {
    const chords: ChordEntry[] = [];
    let leadingRest = 0;
    for (let b = 0; b < M; b++) {
      const i = start + b;
      if (i < result.beatTimes.length) sheetBeatTimes.push(result.beatTimes[i]);
      // Past the end or "no chord": hold whatever was playing.
      const name: string | null = (i < beatChords.length ? chordName(beatChords[i], keySignature) : null) ?? previous;
      const last = chords[chords.length - 1];
      if (name && last && last.name === name) {
        last.beats += 1;
      } else if (name) {
        chords.push({ id: id(), name, beats: 1 + leadingRest, voicingIndex: 0 });
        leadingRest = 0;
      } else if (last) {
        last.beats += 1;
      } else {
        leadingRest += 1;
      }
      if (name) previous = name;
    }
    measures.push({ id: id(), chords });
  }

  // Trim empty bars at either end.
  while (measures.length && measures[0].chords.length === 0) {
    measures.shift();
    sheetBeatTimes.splice(0, M);
  }
  while (measures.length && measures[measures.length - 1].chords.length === 0) measures.pop();
  if (measures.length === 0) measures.push({ id: id(), chords: [] });

  return { measures, meter, sheetBeatTimes };
}
