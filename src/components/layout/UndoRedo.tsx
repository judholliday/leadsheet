import { useEffect } from 'react';
import { useHistoryStore } from '../../store/historyStore';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = isMac ? '⌘' : 'Ctrl+';

const button =
  'px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-40 disabled:hover:bg-white';

/** Undo/Redo buttons, plus ⌘Z / ⇧⌘Z (Ctrl+Z / Ctrl+Y) when not typing in a field. */
export function UndoRedo() {
  const canUndo = useHistoryStore((s) => s.past.length > 0);
  const canRedo = useHistoryStore((s) => s.future.length > 0);
  const undo = useHistoryStore((s) => s.undo);
  const redo = useHistoryStore((s) => s.redo);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(isMac ? e.metaKey : e.ctrlKey) || e.altKey) return;
      // Text fields keep their own undo.
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((key === 'z' && e.shiftKey) || (key === 'y' && !isMac)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  return (
    <>
      <button onClick={undo} disabled={!canUndo} className={button} title={`Undo (${mod}Z)`} aria-label="Undo">
        ↶<span className="hidden sm:inline"> Undo</span>
      </button>
      <button
        onClick={redo}
        disabled={!canRedo}
        className={button}
        title={`Redo (${isMac ? '⇧⌘Z' : 'Ctrl+Y'})`}
        aria-label="Redo"
      >
        ↷<span className="hidden sm:inline"> Redo</span>
      </button>
    </>
  );
}
