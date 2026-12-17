import { useState } from 'react';
import { NARROW } from './useMediaQuery';

const OPEN_KEY = 'leadsheet-chord-shapes-open';

/**
 * Whether the chord shapes panel is open: open by default on a big screen,
 * closed on a phone so the music has the room; remembered once changed, and
 * shared by the editor and shared songs.
 */
export function useShapesOpen() {
  const [open, setOpen] = useState(() => {
    const saved = localStorage.getItem(OPEN_KEY);
    return saved === null ? !window.matchMedia(NARROW).matches : saved === '1';
  });
  const onToggle = (e: React.SyntheticEvent<HTMLDetailsElement>) => {
    const isOpen = e.currentTarget.open;
    setOpen(isOpen);
    localStorage.setItem(OPEN_KEY, isOpen ? '1' : '0');
  };
  return { open, onToggle };
}
