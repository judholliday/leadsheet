import { useState, type ReactNode } from 'react';
import { useMediaQuery, NARROW } from '../../hooks/useMediaQuery';
import { useDismiss } from '../../hooks/useDismiss';

/**
 * Less-used toolbar buttons: inline on a big screen, behind a "More" button
 * on a phone so the toolbar stays short.
 */
export function MoreMenu({ children }: { children: ReactNode }) {
  const narrow = useMediaQuery(NARROW);
  const [open, setOpen] = useState(false);
  if (!narrow) return <>{children}</>;
  return (
    <div className="relative more-menu">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        ⋯ More
      </button>
      {open && <MorePanel onClose={() => setOpen(false)}>{children}</MorePanel>}
    </div>
  );
}

function MorePanel({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useDismiss('.more-menu', onClose);
  return (
    <div className="absolute right-0 top-full mt-1 z-40 w-56 rounded-lg border border-gray-200 bg-white p-2 shadow-lg flex flex-col gap-2 [&>*]:w-full [&>button]:text-left [&>div>button]:w-full [&>div>button]:text-left">
      {children}
    </div>
  );
}
