import { create } from 'zustand';

export interface Feedback {
  ok: boolean;
  text: string;
}

/** Voice input's state, so the folded toolbar can show and work the mic too. */
interface VoiceState {
  listening: boolean;
  /** What the last thing said did. */
  feedback: Feedback | null;
  /** Start or stop listening; null where speech isn't available. */
  toggle: (() => void) | null;
}

export const useVoiceStore = create<VoiceState>(() => ({ listening: false, feedback: null, toggle: null }));
