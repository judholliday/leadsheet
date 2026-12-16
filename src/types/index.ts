export interface TimeSignature {
  beats: number;
  noteValue: number;
}

export interface ChordEntry {
  id: string;
  name: string;
  beats: number;
  voicingIndex: number;
  /** Continues the previous chord across a barline: shown in brackets, not re-strummed. */
  tie?: boolean;
}

export interface Measure {
  id: string;
  chords: ChordEntry[];
}

export interface LeadSheet {
  title: string;
  keySignature: string;
  timeSignature: TimeSignature;
  /** Playback tempo in beats per minute. Older saved sheets may not have one. */
  tempo?: number;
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
