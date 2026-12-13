/**
 * Built-in demo progressions. They are rendered to audio with the guitar synth,
 * so detection can be tried (and checked against a known answer) without any
 * audio file.
 */
import type { LeadSheet } from '../../types';

export interface DemoSong {
  id: string;
  label: string;
  tempo: number;
  sheet: LeadSheet;
}

function sheet(title: string, keySignature: string, beats: number, bars: [string, number][][]): LeadSheet {
  let n = 0;
  const id = () => `demo${n++}`;
  return {
    title,
    keySignature,
    timeSignature: { beats, noteValue: 4 },
    measures: bars.map((bar) => ({
      id: id(),
      chords: bar.map(([name, b]) => ({ id: id(), name, beats: b, voicingIndex: 0 })),
    })),
  };
}

export const DEMO_SONGS: DemoSong[] = [
  {
    id: 'pop-44',
    label: 'Pop progression in G, 4/4, 96 BPM (G – Em – C – D)',
    tempo: 96,
    sheet: sheet('Demo: Pop in G', 'G', 4, [
      [['G', 4]], [['Em', 4]], [['C', 4]], [['D', 4]],
      [['G', 4]], [['Em', 4]], [['C', 4]], [['D', 4]],
    ]),
  },
  {
    id: 'waltz-34',
    label: 'Waltz in C, 3/4, 120 BPM (C – Am – F – G7)',
    tempo: 120,
    sheet: sheet('Demo: Waltz in C', 'C', 3, [
      [['C', 3]], [['C', 3]], [['Am', 3]], [['Am', 3]],
      [['F', 3]], [['F', 3]], [['G7', 3]], [['G7', 3]],
      [['C', 3]], [['C', 3]], [['Am', 3]], [['Am', 3]],
      [['F', 3]], [['G7', 3]], [['C', 3]], [['C', 3]],
    ]),
  },
  {
    id: 'jazz-44',
    label: 'Jazz turnaround in Bb, 4/4, 110 BPM (two chords per bar)',
    tempo: 110,
    sheet: sheet('Demo: Turnaround in Bb', 'Bb', 4, [
      [['Bbmaj7', 2], ['Gm7', 2]], [['Cm7', 2], ['F7', 2]],
      [['Bbmaj7', 2], ['Gm7', 2]], [['Cm7', 2], ['F7', 2]],
      [['Dm7', 2], ['G7', 2]], [['Cm7', 2], ['F7', 2]],
      [['Bbmaj7', 4]], [['Bbmaj7', 4]],
    ]),
  },
];
