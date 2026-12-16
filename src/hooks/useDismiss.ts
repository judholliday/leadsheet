import { useEffect, useRef } from 'react';

/**
 * Close a popover on Escape or on a click outside the element matched by
 * `selector`. The latest onClose is always used, so passing a new function on
 * every render (e.g. while playback re-renders the staff) costs nothing.
 */
export function useDismiss(selector: string, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest(selector)) onCloseRef.current();
    };
    document.addEventListener('keydown', handleKey);
    // Wait a tick so the click that opened the popover doesn't close it.
    const timer = window.setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 0);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [selector]);
}
