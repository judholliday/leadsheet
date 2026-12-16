import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useShallow } from 'zustand/react/shallow';

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const TIME_SIGNATURES = [
  { beats: 4, noteValue: 4, label: '4/4' },
  { beats: 3, noteValue: 4, label: '3/4' },
  { beats: 2, noteValue: 4, label: '2/4' },
  { beats: 6, noteValue: 8, label: '6/8' },
];

export function Header() {
  const { leadSheet, setTitle, setKeySignature, setTimeSignature } = useLeadSheetStore(
    useShallow((s) => ({
      leadSheet: s.leadSheet,
      setTitle: s.setTitle,
      setKeySignature: s.setKeySignature,
      setTimeSignature: s.setTimeSignature,
    }))
  );

  return (
    <header className="bg-white border-b border-gray-200 px-3 sm:px-6 py-2 sm:py-4">
      <div className="flex items-center justify-between gap-x-4 gap-y-1 flex-wrap">
        <input
          type="text"
          value={leadSheet.title}
          onChange={(e) => setTitle(e.target.value)}
          className="min-w-0 flex-1 text-xl sm:text-2xl font-bold border-none outline-none bg-transparent focus:ring-2 focus:ring-blue-500 rounded px-2 py-1 -ml-2"
          placeholder="Untitled Lead Sheet"
          aria-label="Title"
        />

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
