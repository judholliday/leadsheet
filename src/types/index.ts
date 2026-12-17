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

/**
 * Song-form markings on a bar. They belong to the bar's position, so they stay
 * put when chords move between bars.
 */
export interface MeasureForm {
  /** Section label (rehearsal mark) shown above the bar, e.g. "Verse" or "A". */
  section?: string;
  /** A repeat starts at the beginning of this bar (|:). */
  repeatStart?: boolean;
  /**
   * A repeat ends at the end of this bar (:|): the passage back to the repeat
   * start is played this many times in all (2 or more).
   */
  repeatEnd?: number;
  /** The bar is under a numbered ending (volta): played only on that pass. */
  ending?: number;
  /** Words sung over this bar, shown under it. */
  lyrics?: string;
}

export interface Measure extends MeasureForm {
  id: string;
  chords: ChordEntry[];
}

export interface LeadSheet {
  title: string;
  keySignature: string;
  timeSignature: TimeSignature;
  /** Playback tempo in beats per minute. Older saved sheets may not have one. */
  tempo?: number;
  /** Capo fret for guitar shapes (1–11); the chords themselves are the real ones. */
  capo?: number;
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
