import type { TimeSignature } from '../../../types';

/**
 * Layout constants for staff notation
 */
export const LAYOUT = {
  MEASURES_PER_SYSTEM: 4,
  SYSTEM_WIDTH: 700,
  MEASURE_WIDTH: 150, // Reduced base width
  FIRST_MEASURE_WIDTH: 250, // Extra width for first measure with clef/key/time
  STAFF_HEIGHT: 120,
  SYSTEM_SPACING: 160,
  MARGIN_LEFT: 40,
  MARGIN_RIGHT: 40,
  CHORD_SYMBOL_Y_OFFSET: 0, // Position above staff (0 = right at the top line)
  CHORD_LEGEND_TOP_MARGIN: 80, // Space between chord legend and first staff
  FIRST_MEASURE_CHORD_PADDING: 80, // Extra left padding for chords in first measure (to avoid clef/key/time)
};

/**
 * Maps our key signature format to VexFlow key signature format
 * VexFlow uses format like "C", "G", "D", "F", "Bb", "Eb", etc.
 */
export function mapKeySignatureToVexFlow(keySignature: string): string {
  // VexFlow key signatures match our format directly
  return keySignature;
}

/**
 * Gets the number of sharps or flats for a key signature
 * Used for display purposes
 */
export function getAccidentalCount(keySignature: string): { sharps: number; flats: number } {
  const sharpKeys: Record<string, number> = {
    'C': 0,
    'G': 1,
    'D': 2,
    'A': 3,
    'E': 4,
    'B': 5,
    'F#': 6,
  };

  const flatKeys: Record<string, number> = {
    'F': 1,
    'Bb': 2,
    'Eb': 3,
    'Ab': 4,
    'Db': 5,
    'Gb': 6,
  };

  if (keySignature in sharpKeys) {
    return { sharps: sharpKeys[keySignature], flats: 0 };
  } else if (keySignature in flatKeys) {
    return { sharps: 0, flats: flatKeys[keySignature] };
  }

  // Default to C major (no sharps or flats)
  return { sharps: 0, flats: 0 };
}

/**
 * Formats time signature for VexFlow
 * VexFlow expects format like "4/4", "3/4", etc.
 */
export function formatTimeSignature(timeSignature: TimeSignature): string {
  return `${timeSignature.beats}/${timeSignature.noteValue}`;
}

/**
 * Calculates the X position for a measure within a system
 */
export function calculateMeasureX(measureIndex: number): number {
  const positionInSystem = measureIndex % LAYOUT.MEASURES_PER_SYSTEM;

  if (positionInSystem === 0) {
    // First measure in system
    return LAYOUT.MARGIN_LEFT;
  }

  // Subsequent measures: offset by first measure width + regular widths
  return LAYOUT.MARGIN_LEFT + LAYOUT.FIRST_MEASURE_WIDTH + ((positionInSystem - 1) * LAYOUT.MEASURE_WIDTH);
}

/**
 * Calculates the width for a specific measure
 */
export function calculateMeasureWidth(measureIndex: number): number {
  return isFirstMeasureInSystem(measureIndex) ? LAYOUT.FIRST_MEASURE_WIDTH : LAYOUT.MEASURE_WIDTH;
}

/**
 * Calculates the Y position for a system (row of measures)
 */
export function calculateSystemY(systemIndex: number, topMargin: number = 0): number {
  return topMargin + (systemIndex * LAYOUT.SYSTEM_SPACING);
}

/**
 * Determines if a measure is the first in its system
 */
export function isFirstMeasureInSystem(measureIndex: number): boolean {
  return measureIndex % LAYOUT.MEASURES_PER_SYSTEM === 0;
}

/**
 * Determines if a measure is the last in the piece
 */
export function isLastMeasure(measureIndex: number, totalMeasures: number): boolean {
  return measureIndex === totalMeasures - 1;
}

/**
 * Calculates which system (row) a measure belongs to
 */
export function getSystemIndex(measureIndex: number): number {
  return Math.floor(measureIndex / LAYOUT.MEASURES_PER_SYSTEM);
}

/**
 * Calculates total number of systems needed
 */
export function getTotalSystems(totalMeasures: number): number {
  return Math.ceil(totalMeasures / LAYOUT.MEASURES_PER_SYSTEM);
}

/**
 * Calculates the total height needed for all systems
 */
export function calculateTotalHeight(totalMeasures: number, topMargin: number = 0): number {
  const totalSystems = getTotalSystems(totalMeasures);
  return topMargin + (totalSystems * LAYOUT.SYSTEM_SPACING) + LAYOUT.STAFF_HEIGHT;
}

/**
 * Calculates beat offset for positioning chord symbols within a measure
 * Returns X offset from the start of the measure
 */
export function calculateChordBeatOffset(
  _chordIndex: number,
  currentBeat: number,
  measureWidth: number,
  totalBeats: number,
  isFirstInSystem: boolean = false
): number {
  // Add padding from the measure start
  // First measure needs more padding to avoid clef/key/time signature
  const measurePadding = isFirstInSystem ? LAYOUT.FIRST_MEASURE_CHORD_PADDING : 10;
  const usableWidth = measureWidth - measurePadding - 10;

  // Position chord proportionally based on which beat it starts on
  const beatRatio = currentBeat / totalBeats;
  return measurePadding + (usableWidth * beatRatio);
}

/**
 * Calculates accumulated beats up to a chord in a measure
 */
export function getChordStartBeat(chordIndex: number, chords: { beats: number }[]): number {
  let beat = 0;
  for (let i = 0; i < chordIndex; i++) {
    beat += chords[i].beats;
  }
  return beat;
}
