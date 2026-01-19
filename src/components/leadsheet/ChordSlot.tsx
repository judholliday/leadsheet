import type { ChordEntry } from '../../types';

interface ChordSlotProps {
  chord: ChordEntry;
  maxBeats: number;
  onUpdate: (updates: Partial<ChordEntry>) => void;
  onRemove: () => void;
  onSelect: () => void;
}

export function ChordSlot({ chord, maxBeats, onUpdate, onRemove, onSelect }: ChordSlotProps) {
  return (
    <div
      className="relative group flex items-center justify-center bg-white border border-gray-200 rounded p-2 cursor-pointer hover:border-blue-400 hover:bg-blue-50 transition-colors"
      style={{ flex: chord.beats }}
      onClick={onSelect}
    >
      <div className="text-center">
        <div className="font-bold text-lg">{chord.name}</div>
        <div className="text-xs text-gray-500">
          {chord.beats} {chord.beats === 1 ? 'beat' : 'beats'}
        </div>
      </div>

      <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 flex gap-1 transition-opacity">
        <select
          value={chord.beats}
          onChange={(e) => {
            e.stopPropagation();
            onUpdate({ beats: parseInt(e.target.value) });
          }}
          onClick={(e) => e.stopPropagation()}
          className="text-xs border border-gray-300 rounded px-1 bg-white"
        >
          {Array.from({ length: maxBeats }, (_, i) => i + 1).map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          className="text-xs text-red-500 hover:text-red-700 px-1"
        >
          ×
        </button>
      </div>
    </div>
  );
}
