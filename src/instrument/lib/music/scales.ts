/**
 * Scales as semitone offsets from the root. Kept as plain data rather than
 * pulled from tonal so the degree-to-pitch path stays obvious and allocation
 * free - it runs on every button press.
 */

export interface ScaleDefinition {
  id: string;
  label: string;
  semitones: number[];
}

export const SCALES: ScaleDefinition[] = [
  { id: 'major', label: 'Major', semitones: [0, 2, 4, 5, 7, 9, 11] },
  { id: 'minor', label: 'Natural minor', semitones: [0, 2, 3, 5, 7, 8, 10] },
  { id: 'dorian', label: 'Dorian', semitones: [0, 2, 3, 5, 7, 9, 10] },
  { id: 'mixolydian', label: 'Mixolydian', semitones: [0, 2, 4, 5, 7, 9, 10] },
  { id: 'pentatonicMajor', label: 'Major pentatonic', semitones: [0, 2, 4, 7, 9] },
  { id: 'pentatonicMinor', label: 'Minor pentatonic', semitones: [0, 3, 5, 7, 10] },
  { id: 'blues', label: 'Blues', semitones: [0, 3, 5, 6, 7, 10] },
  { id: 'chromatic', label: 'Chromatic', semitones: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
];

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Root pitch classes offered in the UI, as semitone offsets from C. */
export const ROOTS = NOTE_NAMES.map((name, semitone) => ({ name, semitone }));

/**
 * Map a scale degree to a semitone offset, wrapping into higher or lower
 * octaves for degrees beyond the scale length. Degree 7 of a 7-note scale is
 * the octave; degree -1 is the seventh below.
 */
export function degreeToSemitone(scale: number[], degree: number): number {
  const size = scale.length;
  const octave = Math.floor(degree / size);
  const index = ((degree % size) + size) % size;
  return scale[index] + octave * 12;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function midiToName(midi: number): string {
  const rounded = Math.round(midi);
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12];
  const octave = Math.floor(rounded / 12) - 1;
  return `${name}${octave}`;
}
