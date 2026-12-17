import { useSyncExternalStore } from 'react';
import { chordLibraryLoaded, onChordLibraryLoaded } from '../lib/guitar';

/** Whether the chord-shape library has arrived; re-renders when it does. */
export function useChordLibrary(): boolean {
  return useSyncExternalStore(onChordLibraryLoaded, chordLibraryLoaded, chordLibraryLoaded);
}
