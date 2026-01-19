import { useMemo } from 'react';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { ChordDiagram } from './ChordDiagram';
import { getUniqueChordNames } from '../../lib/guitar';

interface VoicingState {
  [chordName: string]: number;
}

interface ChordDiagramPanelProps {
  voicingState: VoicingState;
  onVoicingChange: (chordName: string, index: number) => void;
  selectedChord: string | null;
}

export function ChordDiagramPanel({
  voicingState,
  onVoicingChange,
  selectedChord,
}: ChordDiagramPanelProps) {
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
      <h3 className="font-bold text-lg mb-4">Chord Diagrams</h3>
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
            <ChordDiagram
              chordName={chordName}
              voicingIndex={voicingState[chordName] || 0}
              size="medium"
              onVoicingChange={(index) => onVoicingChange(chordName, index)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
