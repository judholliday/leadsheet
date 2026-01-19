export interface TimeSignature {
  beats: number;
  noteValue: number;
}

export interface ChordEntry {
  id: string;
  name: string;
  beats: number;
  voicingIndex: number;
}

export interface Measure {
  id: string;
  chords: ChordEntry[];
}

export interface LeadSheet {
  title: string;
  keySignature: string;
  timeSignature: TimeSignature;
  measures: Measure[];
}

export interface ChordVoicing {
  frets: (number | -1)[];
  fingers: (number | 0)[];
  barres: number[];
  baseFret: number;
  midi: number[];
}

export interface ChordData {
  key: string;
  suffix: string;
  positions: ChordVoicing[];
}
