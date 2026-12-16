import { useState } from 'react';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { KEY_SIGNATURES } from '../../lib/chordParser';
import { semitonesBetween } from '../../lib/sheet/transpose';
import { useDismiss } from '../../hooks/useDismiss';

const button =
  'px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500';

/** Move the whole sheet up or down, or to another key. Undo brings it back. */
export function TransposeMenu() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative transpose-menu">
      <button onClick={() => setOpen((o) => !o)} className={button} aria-expanded={open}>
        ♯♭ Transpose
      </button>
      {open && <TransposePanel onClose={() => setOpen(false)} />}
    </div>
  );
}

function TransposePanel({ onClose }: { onClose: () => void }) {
  const key = useLeadSheetStore((s) => s.leadSheet.keySignature);
  const transpose = useLeadSheetStore((s) => s.transpose);
  useDismiss('.transpose-menu', onClose);

  return (
    <div className="absolute right-0 sm:left-0 sm:right-auto top-full mt-1 z-40 w-64 rounded-lg border border-gray-200 bg-white p-3 shadow-lg flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <button className={`${button} flex-1`} onClick={() => transpose(-1)} aria-label="Down a half step">
          ▼ Down
        </button>
        <button className={`${button} flex-1`} onClick={() => transpose(1)} aria-label="Up a half step">
          ▲ Up
        </button>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        Move to key
        <select
          value={key}
          onChange={(e) => transpose(semitonesBetween(key, e.target.value), e.target.value)}
          className="flex-1 border border-gray-300 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {KEY_SIGNATURES.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-gray-500">
        Up and Down move by a half step. The Key menu at the top only changes the key signature.
      </p>
    </div>
  );
}
