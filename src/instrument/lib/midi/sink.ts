import type { DrumVoiceId } from '../audio/drumKit';
import type { RoutedEvent } from '../mapping/router';
import { CC_CUTOFF, CC_MODULATION, MIDI_DRUM_CHANNEL, MidiOutput } from './output';

const MAX_VIBRATO_CENTS = 55;

/** Drum voices mapped onto the General MIDI percussion key map. */
const GM_DRUM_NOTES: Record<DrumVoiceId, number> = {
  kick: 36,
  snare: 38,
  closedHat: 42,
  openHat: 46,
  tomLow: 45,
  tomHigh: 48,
  clap: 39,
  rim: 37,
};

/** How long a drum note is held before its note-off, in ms. */
const DRUM_GATE_MS = 40;

/**
 * Mirrors everything played to a MIDI port, so the same performance can drive
 * a DAW or hardware. It observes routed events rather than sitting inside one
 * instrument, which is why drums and melody both reach MIDI without either
 * instrument knowing MIDI exists.
 */
export class MidiEventSink {
  private output: MidiOutput;
  private active = new Map<string, number>();

  constructor(output: MidiOutput) {
    this.output = output;
  }

  handle(routed: RoutedEvent): void {
    const { event } = routed;

    if (event.kind === 'hit') {
      const note = GM_DRUM_NOTES[event.voice as DrumVoiceId];
      if (note === undefined) return;
      this.output.noteOn(note, event.velocity, MIDI_DRUM_CHANNEL);
      // Percussion is a one-shot; give it a short gate so receivers release it.
      window.setTimeout(() => this.output.noteOff(note, MIDI_DRUM_CHANNEL), DRUM_GATE_MS);
      return;
    }

    if (event.kind === 'noteOn' && event.midi !== undefined) {
      const existing = this.active.get(event.key);
      if (existing !== undefined) this.output.noteOff(existing);
      this.output.noteOn(event.midi, event.velocity);
      this.active.set(event.key, event.midi);
      return;
    }

    if (event.kind === 'noteOff') {
      const midi = this.active.get(event.key);
      if (midi === undefined) return;
      this.output.noteOff(midi);
      this.active.delete(event.key);
    }
  }

  /** Continuous shaping from the melodic instrument. */
  handleContinuous(bend: number, cutoffScale: number, modCents: number): void {
    this.output.pitchBend(bend);
    // The engine works in a 0.25x..4x multiplier; MIDI wants 0..1.
    const normalized = (Math.log(cutoffScale) / Math.log(4) + 1) / 2;
    this.output.controlChange(CC_CUTOFF, Math.max(0, Math.min(1, normalized)));
    this.output.controlChange(CC_MODULATION, Math.max(0, Math.min(1, modCents / MAX_VIBRATO_CENTS)));
  }

  allNotesOff(): void {
    this.active.clear();
    this.output.allNotesOff();
  }
}
