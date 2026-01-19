import { ChordSlot } from './ChordSlot';
import type { Measure as MeasureType, ChordEntry } from '../../types';

interface MeasureProps {
  measure: MeasureType;
  measureIndex: number;
  maxBeats: number;
  isActive: boolean;
  onChordUpdate: (chordId: string, updates: Partial<ChordEntry>) => void;
  onChordRemove: (chordId: string) => void;
  onChordSelect: (chordName: string) => void;
  onMeasureClick: () => void;
  onRemove: () => void;
}

export function Measure({
  measure,
  measureIndex,
  maxBeats,
  isActive,
  onChordUpdate,
  onChordRemove,
  onChordSelect,
  onMeasureClick,
  onRemove,
}: MeasureProps) {
  const totalBeats = measure.chords.reduce((sum, c) => sum + c.beats, 0);
  const remainingBeats = maxBeats - totalBeats;

  return (
    <div
      className={`relative border-2 rounded-lg p-2 min-h-[80px] cursor-pointer transition-colors ${
        isActive
          ? 'border-blue-500 bg-blue-50'
          : 'border-gray-300 hover:border-gray-400'
      }`}
      onClick={onMeasureClick}
    >
      {/* Measure number */}
      <div className="absolute -top-2.5 left-2 bg-white px-1 text-xs text-gray-500">
        {measureIndex + 1}
      </div>

      {/* Remove button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
        className="absolute -top-2 -right-2 w-5 h-5 bg-red-500 text-white rounded-full text-xs hover:bg-red-600 opacity-0 hover:opacity-100 focus:opacity-100 transition-opacity"
      >
        ×
      </button>

      {/* Chord slots */}
      <div className="flex gap-1 h-full min-h-[60px]">
        {measure.chords.map((chord) => (
          <ChordSlot
            key={chord.id}
            chord={chord}
            maxBeats={maxBeats}
            onUpdate={(updates) => onChordUpdate(chord.id, updates)}
            onRemove={() => onChordRemove(chord.id)}
            onSelect={() => onChordSelect(chord.name)}
          />
        ))}

        {/* Empty space indicator */}
        {remainingBeats > 0 && (
          <div
            className="flex items-center justify-center border-2 border-dashed border-gray-200 rounded text-gray-400 text-sm"
            style={{ flex: remainingBeats }}
          >
            {measure.chords.length === 0 ? 'Empty' : `+${remainingBeats}`}
          </div>
        )}
      </div>

      {/* Beat indicators */}
      <div className="flex mt-2 gap-1">
        {Array.from({ length: maxBeats }).map((_, i) => {
          let beatsFilled = 0;
          let chordAtBeat = null;
          for (const chord of measure.chords) {
            if (i >= beatsFilled && i < beatsFilled + chord.beats) {
              chordAtBeat = chord;
              break;
            }
            beatsFilled += chord.beats;
          }
          return (
            <div
              key={i}
              className={`h-1 flex-1 rounded-full ${
                chordAtBeat ? 'bg-blue-400' : 'bg-gray-200'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}
