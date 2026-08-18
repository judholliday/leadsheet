import type { SoundSink } from '../mapping/engine';
import { CC_CUTOFF, CC_MODULATION, CC_SUSTAIN, MidiOutput } from './output';

const MAX_VIBRATO_CENTS = 55;

/**
 * Adapts the MIDI port to the mapping layer's sink interface. Tracks which
 * note each voice key is sounding so releases target the right pitch even
 * after the scale or octave has changed underneath a held note.
 */
export class MidiSink implements SoundSink {
  private output: MidiOutput;
  private active = new Map<string, number>();

  constructor(output: MidiOutput) {
    this.output = output;
  }

  noteOn(key: string, midi: number, velocity: number): void {
    this.noteOff(key);
    this.output.noteOn(midi, velocity);
    this.active.set(key, midi);
  }

  noteOff(key: string): void {
    const midi = this.active.get(key);
    if (midi === undefined) return;
    this.output.noteOff(midi);
    this.active.delete(key);
  }

  setBend(semitones: number): void {
    this.output.pitchBend(semitones);
  }

  setCutoffScale(scale: number): void {
    // The engine works in a 0.25x..4x multiplier; MIDI wants 0..1.
    const normalized = (Math.log(scale) / Math.log(4) + 1) / 2;
    this.output.controlChange(CC_CUTOFF, Math.max(0, Math.min(1, normalized)));
  }

  setModulation(cents: number): void {
    this.output.controlChange(CC_MODULATION, Math.max(0, Math.min(1, cents / MAX_VIBRATO_CENTS)));
  }

  setSustain(on: boolean): void {
    this.output.controlChange(CC_SUSTAIN, on ? 1 : 0);
  }

  allNotesOff(): void {
    this.active.clear();
    this.output.allNotesOff();
  }
}
