/**
 * Haptic vocabulary.
 *
 * The Joy-Con's HD rumble takes a frequency pair as well as an amplitude, so
 * vibration can carry *pitch*, not just intensity. That matters because people
 * distinguish haptic signals by count, rhythm, and pitch far more reliably
 * than by strength - so cues here are built from those three, letting you
 * identify what happened without looking at the screen.
 *
 * Hardware accepts roughly 41-626 Hz on the low motor and 82-1253 Hz on the
 * high one.
 */

export interface HapticStep {
  lowHz: number;
  highHz: number;
  /** 0 is silence, which is how gaps between pulses are expressed. */
  amplitude: number;
  durationMs: number;
}

export interface HapticPattern {
  id: string;
  label: string;
  description: string;
  /**
   * Higher wins when two cues collide. A cue is only interrupted by one of
   * equal or greater priority, so a metronome tick cannot be swallowed by a
   * stream of note ticks.
   */
  priority: number;
  steps: HapticStep[];
}

/** Named pitch levels, spaced widely enough to tell apart through the palm. */
export const HAPTIC_PITCH = {
  deep: { lowHz: 130, highHz: 260 },
  low: { lowHz: 180, highHz: 360 },
  mid: { lowHz: 250, highHz: 500 },
  high: { lowHz: 340, highHz: 680 },
  bright: { lowHz: 450, highHz: 900 },
} as const;

export type HapticPitch = keyof typeof HAPTIC_PITCH;

export function pulse(pitch: HapticPitch, amplitude: number, durationMs: number): HapticStep {
  return { ...HAPTIC_PITCH[pitch], amplitude, durationMs };
}

export function gap(durationMs: number): HapticStep {
  return { lowHz: HAPTIC_PITCH.mid.lowHz, highHz: HAPTIC_PITCH.mid.highHz, amplitude: 0, durationMs };
}

/** Repeat a pulse n times, which is what makes a cue countable. */
export function repeated(pitch: HapticPitch, amplitude: number, count: number, onMs = 40, offMs = 70): HapticStep[] {
  const steps: HapticStep[] = [];
  for (let i = 0; i < count; i += 1) {
    steps.push(pulse(pitch, amplitude, onMs));
    if (i < count - 1) steps.push(gap(offMs));
  }
  return steps;
}

const BUILT_IN: HapticPattern[] = [
  {
    id: 'note',
    label: 'Note played',
    description: 'Soft tick under a melodic note.',
    priority: 10,
    steps: [pulse('mid', 0.35, 28)],
  },
  {
    id: 'drumHit',
    label: 'Drum hit',
    description: 'Punchier thud for a drum, pitched low like a skin.',
    priority: 10,
    steps: [pulse('deep', 0.65, 38)],
  },
  {
    id: 'detentUp',
    label: 'Step up',
    description: 'One rising click, for moving up a step through a list.',
    priority: 30,
    steps: [pulse('mid', 0.4, 18), pulse('bright', 0.5, 22)],
  },
  {
    id: 'detentDown',
    label: 'Step down',
    description: 'One falling click, for moving down a step through a list.',
    priority: 30,
    steps: [pulse('bright', 0.4, 18), pulse('mid', 0.5, 22)],
  },
  {
    id: 'confirm',
    label: 'Confirmed',
    description: 'Two rising blips: the thing you asked for happened.',
    priority: 40,
    steps: [pulse('mid', 0.5, 45), gap(50), pulse('bright', 0.6, 70)],
  },
  {
    id: 'reject',
    label: 'Rejected',
    description: 'One long low buzz: that did not work.',
    priority: 40,
    steps: [pulse('deep', 0.7, 180)],
  },
  {
    id: 'beatDownbeat',
    label: 'Downbeat',
    description: 'Strong tick on beat one, for playing in time without a click track.',
    priority: 60,
    steps: [pulse('high', 0.75, 45)],
  },
  {
    id: 'beat',
    label: 'Beat',
    description: 'Lighter tick on the other beats of the bar.',
    priority: 55,
    steps: [pulse('low', 0.35, 30)],
  },
  {
    id: 'recordArm',
    label: 'Recording armed',
    description: 'Three quick pulses: recording is about to start.',
    priority: 50,
    steps: repeated('bright', 0.6, 3, 50, 60),
  },
];

const registry = new Map<string, HapticPattern>(BUILT_IN.map((pattern) => [pattern.id, pattern]));

/**
 * Add or replace a cue. New features register their own cues here rather than
 * editing this file, which is what keeps the vocabulary extensible.
 */
export function registerPattern(pattern: HapticPattern): void {
  registry.set(pattern.id, pattern);
}

export function getPattern(id: string): HapticPattern | undefined {
  return registry.get(id);
}

export function listPatterns(): HapticPattern[] {
  return [...registry.values()];
}

/**
 * Confirmation cue for a key: as many pulses as the key signature has
 * accidentals, bright for sharps and deep for flats, with a single mid pulse
 * for C. Musicians already count keys in sharps and flats, so the cue says
 * which key you landed on in a language you already have.
 */
export function keySignaturePatternId(accidentals: number, kind: 'natural' | 'sharp' | 'flat'): string {
  const id = `key.${kind}.${accidentals}`;
  if (!registry.has(id)) {
    if (kind === 'natural' || accidentals === 0) {
      registry.set(id, {
        id,
        label: 'Key of C',
        description: 'One plain pulse: no sharps or flats.',
        priority: 45,
        steps: [pulse('mid', 0.6, 90)],
      });
    } else {
      const sharp = kind === 'sharp';
      registry.set(id, {
        id,
        label: `${accidentals} ${sharp ? 'sharp' : 'flat'}${accidentals === 1 ? '' : 's'}`,
        description: `${accidentals} ${sharp ? 'bright' : 'deep'} pulse${accidentals === 1 ? '' : 's'}: the key signature.`,
        priority: 45,
        steps: repeated(sharp ? 'bright' : 'deep', 0.6, accidentals, 45, 60),
      });
    }
  }
  return id;
}

/**
 * Identity cue for the instrument in slot `index`: n pulses, rising in pitch.
 * Count says which one without needing the pitch learned first, and pitch
 * makes it recognisable once it is.
 */
export function instrumentPatternId(index: number): string {
  const id = `instrument.${index}`;
  if (!registry.has(id)) {
    const pitches: HapticPitch[] = ['deep', 'low', 'mid', 'high', 'bright'];
    registry.set(id, {
      id,
      label: `Instrument ${index + 1}`,
      description: `${index + 1} pulse${index === 0 ? '' : 's'} identifying the instrument in slot ${index + 1}.`,
      priority: 45,
      steps: repeated(pitches[Math.min(index, pitches.length - 1)], 0.6, index + 1, 45, 65),
    });
  }
  return id;
}
