import { useLeadSheetStore } from '../../store/leadSheetStore';
import { TIME_SIGNATURES } from '../../lib/sheet/meters';
import { useShallow } from 'zustand/react/shallow';

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'];

/** Title, key, capo and time. `onFold`, on a phone, adds a button to fold the controls away. */
export function Header({ onFold }: { onFold?: () => void }) {
  const { leadSheet, setTitle, setKeySignature, setTimeSignature, setCapo } = useLeadSheetStore(
    useShallow((s) => ({
      leadSheet: s.leadSheet,
      setTitle: s.setTitle,
      setKeySignature: s.setKeySignature,
      setTimeSignature: s.setTimeSignature,
      setCapo: s.setCapo,
    }))
  );

  return (
    <header className="bg-white border-b border-gray-200 px-3 sm:px-6 py-2 sm:py-4">
      <div className="flex items-center justify-between gap-x-4 gap-y-1 flex-wrap">
        <div className="min-w-0 flex-1 basis-full sm:basis-auto flex items-center gap-2">
        <input
          type="text"
          value={leadSheet.title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-w-0 flex-1 text-xl sm:text-2xl font-bold border-none outline-none bg-transparent focus:ring-2 focus:ring-blue-500 rounded px-2 py-1 -ml-2"
          placeholder="Untitled Lead Sheet"
          aria-label="Title"
        />
        {onFold && (
          <button
            onClick={onFold}
            aria-expanded={true}
            className="shrink-0 px-2.5 py-1 text-sm text-gray-700 bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
            title="Fold the controls away to give the music more room"
          >
            Hide ▴
          </button>
        )}
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-600">Key:</label>
            <select
              value={leadSheet.keySignature}
              onChange={(e) => setKeySignature(e.target.value)}
              className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {KEYS.map((key) => (
                <option key={key} value={key}>
                  {key}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-600" htmlFor="capo">Capo:</label>
            <select
              id="capo"
              value={leadSheet.capo ?? 0}
              onChange={(e) => setCapo(Number(e.target.value))}
              className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              title="Show guitar shapes for a capo on this fret"
            >
              <option value={0}>None</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-600">Time:</label>
            <select
              value={`${leadSheet.timeSignature.beats}/${leadSheet.timeSignature.noteValue}`}
              onChange={(e) => {
                const ts = TIME_SIGNATURES.find((t) => t.label === e.target.value);
                if (ts) setTimeSignature({ beats: ts.beats, noteValue: ts.noteValue });
              }}
              className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {TIME_SIGNATURES.map((ts) => (
                <option key={ts.label} value={ts.label}>
                  {ts.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </header>
  );
}
