/**
 * Web MIDI output. Lets the instrument drive a DAW or hardware synth instead
 * of (or alongside) the built-in Web Audio voice.
 *
 * On macOS route this to an IAC bus, on Linux to ALSA/JACK, on Windows to a
 * loopMIDI port - the browser can only see ports the OS already exposes.
 */

const NOTE_ON = 0x90;
const NOTE_OFF = 0x80;
const PITCH_BEND = 0xe0;
const CONTROL_CHANGE = 0xb0;

export const CC_MODULATION = 1;
export const CC_CUTOFF = 74;
export const CC_SUSTAIN = 64;

/** General MIDI puts percussion on channel 10, which is index 9. */
export const MIDI_DRUM_CHANNEL = 9;

export interface MidiPortInfo {
  id: string;
  name: string;
}

export class MidiOutput {
  private access: WebMidi.MIDIAccess | null = null;
  private port: WebMidi.MIDIOutput | null = null;
  private bendRange: number;

  constructor(bendRange = 2) {
    this.bendRange = bendRange;
  }

  static isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  async init(): Promise<MidiPortInfo[]> {
    if (!MidiOutput.isSupported()) throw new Error('Web MIDI is not available in this browser.');
    this.access = await navigator.requestMIDIAccess({ sysex: false, software: true });
    return this.listPorts();
  }

  listPorts(): MidiPortInfo[] {
    if (!this.access) return [];
    return [...this.access.outputs.values()].map((output) => ({
      id: output.id,
      name: output.name ?? output.id,
    }));
  }

  selectPort(id: string | null): void {
    if (this.port) this.allNotesOff();
    if (!id || !this.access) {
      this.port = null;
      return;
    }
    this.port = this.access.outputs.get(id) ?? null;
  }

  get selectedPortId(): string | null {
    return this.port?.id ?? null;
  }

  setBendRange(semitones: number): void {
    this.bendRange = semitones;
  }

  noteOn(midi: number, velocity: number, channel = 0): void {
    const note = Math.max(0, Math.min(127, Math.round(midi)));
    const vel = Math.max(1, Math.min(127, Math.round(velocity * 127)));
    this.port?.send([NOTE_ON | (channel & 0x0f), note, vel]);
  }

  noteOff(midi: number, channel = 0): void {
    const note = Math.max(0, Math.min(127, Math.round(midi)));
    this.port?.send([NOTE_OFF | (channel & 0x0f), note, 0]);
  }

  /** Pitch bend in semitones, encoded against the configured bend range. */
  pitchBend(semitones: number): void {
    const normalized = Math.max(-1, Math.min(1, semitones / this.bendRange));
    const value = Math.round(8192 + normalized * 8191);
    this.port?.send([PITCH_BEND | 0x00, value & 0x7f, (value >> 7) & 0x7f]);
  }

  controlChange(controller: number, value01: number): void {
    const value = Math.max(0, Math.min(127, Math.round(value01 * 127)));
    this.port?.send([CONTROL_CHANGE | 0x00, controller, value]);
  }

  allNotesOff(): void {
    // CC 123 (all notes off) plus an explicit sustain release, since some
    // receivers hold notes through a bare all-notes-off while sustain is up.
    for (const channel of [0x00, MIDI_DRUM_CHANNEL]) {
      this.port?.send([CONTROL_CHANGE | channel, CC_SUSTAIN, 0]);
      this.port?.send([CONTROL_CHANGE | channel, 123, 0]);
    }
  }
}
