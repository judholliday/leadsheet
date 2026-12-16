import { useEffect } from 'react';

/**
 * Keep the screen from dimming or locking while `active` (playing, or reading
 * from a music stand). Phones drop the lock when the page is hidden, so it's
 * taken again when the page comes back. Does nothing where it isn't supported.
 */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const take = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) next.release();
        else lock = next;
      } catch {
        /* refused (battery saver, not allowed): the screen just dims as usual */
      }
    };
    take();
    document.addEventListener('visibilitychange', take);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', take);
      lock?.release();
    };
  }, [active]);
}
