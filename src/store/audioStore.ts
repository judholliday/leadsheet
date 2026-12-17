import { create } from 'zustand';

/**
 * The recording a lead sheet was detected from, kept (in memory only) so it
 * can be played back underneath the chords.
 */
export interface SourceRecording {
  name: string;
  buffer: AudioBuffer;
  /** Audio time of each beat in the sheet, in order. */
  beatTimes: number[];
  beatsPerBar: number;
}

interface AudioState {
  source: SourceRecording | null;
  isPlaying: boolean;
  position: { measureIndex: number; beatInMeasure: number } | null;
  metronome: boolean;
  withRecording: boolean;
  countIn: boolean;
  /** Bars to loop, 1-based and inclusive, when `on`. */
  loop: { on: boolean; from: number; to: number };
  setSource: (source: SourceRecording | null) => void;
  setPlaying: (isPlaying: boolean) => void;
  setPosition: (position: AudioState['position']) => void;
  setMetronome: (on: boolean) => void;
  setWithRecording: (on: boolean) => void;
  setCountIn: (on: boolean) => void;
  setLoop: (loop: Partial<AudioState['loop']>) => void;
  /** A play or stop asked for from elsewhere (voice); the playback controls act on it. */
  request: { kind: 'play' | 'stop'; seq: number } | null;
  requestPlayback: (kind: 'play' | 'stop') => void;
  /**
   * Play or stop, from a button elsewhere (the folded toolbar). Set by the
   * playback controls; called straight from a tap so phones allow the sound.
   */
  togglePlayback: (() => void) | null;
}

export const useAudioStore = create<AudioState>((set) => ({
  source: null,
  isPlaying: false,
  position: null,
  metronome: false,
  withRecording: true,
  countIn: false,
  loop: { on: false, from: 1, to: 4 },
  setSource: (source) => set({ source }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setPosition: (position) => set({ position }),
  setMetronome: (metronome) => set({ metronome }),
  setWithRecording: (withRecording) => set({ withRecording }),
  setCountIn: (countIn) => set({ countIn }),
  setLoop: (loop) => set((s) => ({ loop: { ...s.loop, ...loop } })),
  request: null,
  togglePlayback: null,
  requestPlayback: (kind) => set((s) => ({ request: { kind, seq: (s.request?.seq ?? 0) + 1 } })),
}));
