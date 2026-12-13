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
  setSource: (source: SourceRecording | null) => void;
  setPlaying: (isPlaying: boolean) => void;
  setPosition: (position: AudioState['position']) => void;
  setMetronome: (on: boolean) => void;
  setWithRecording: (on: boolean) => void;
}

export const useAudioStore = create<AudioState>((set) => ({
  source: null,
  isPlaying: false,
  position: null,
  metronome: false,
  withRecording: true,
  setSource: (source) => set({ source }),
  setPlaying: (isPlaying) => set({ isPlaying }),
  setPosition: (position) => set({ position }),
  setMetronome: (metronome) => set({ metronome }),
  setWithRecording: (withRecording) => set({ withRecording }),
}));
