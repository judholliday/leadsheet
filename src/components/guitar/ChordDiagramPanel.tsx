import { useMemo } from 'react';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { ChordDiagram } from './ChordDiagram';
import { getUniqueChordNames } from '../../lib/guitar';

interface ChordDiagramPanelProps {
  selectedChord: string | null;
}

export function ChordDiagramPanel({ selectedChord }: ChordDiagramPanelProps) {
  const { leadSheet } = useLeadSheetStore();

  const uniqueChords = useMemo(
    () => getUniqueChordNames(leadSheet.measures),
    [leadSheet.measures]
  );

  if (uniqueChords.length === 0) {
    return (
      <div className="p-6 text-center text-gray-500">
        Add chords to see their diagrams
      </div>
    );
  }

  return (
    <div className="p-4">
      <h3 className="font-bold text-lg mb-1">Chord Diagrams</h3>
      <p className="text-xs text-gray-500 mb-4">
        Click a diagram to edit its tab, or use + tab to add your own variation.
      </p>
      <div className="flex flex-wrap gap-4">
        {uniqueChords.map((chordName) => (
          <div
            key={chordName}
            className={`p-2 rounded border-2 transition-colors ${
              selectedChord === chordName
                ? 'border-blue-500 bg-blue-50'
                : 'border-transparent'
            }`}
          >
            <ChordDiagram chordName={chordName} size="medium" />
          </div>
        ))}
      </div>
    </div>
  );
}
