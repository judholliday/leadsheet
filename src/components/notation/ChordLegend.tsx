import { useMemo } from 'react';
import { ChordDiagram } from '../guitar/ChordDiagram';
import { getUniqueChordNames } from '../../lib/guitar';
import type { Measure } from '../../types';

interface VoicingState {
  [chordName: string]: number;
}

interface ChordLegendProps {
  measures: Measure[];
  voicingState: VoicingState;
  onVoicingChange: (chordName: string, index: number) => void;
}

export function ChordLegend({ measures, voicingState, onVoicingChange }: ChordLegendProps) {
  const uniqueChords = useMemo(
    () => getUniqueChordNames(measures),
    [measures]
  );

  if (uniqueChords.length === 0) {
    return null;
  }

  return (
    <div className="chord-legend mb-8 px-10">
      <h3 className="text-sm font-semibold text-gray-600 mb-3">Chord Diagrams</h3>
      <div className="flex flex-wrap gap-5">
        {uniqueChords.map((chordName) => (
          <div key={chordName} className="flex-shrink-0">
            <ChordDiagram
              chordName={chordName}
              voicingIndex={voicingState[chordName] || 0}
              size="medium"
              showTitle={true}
              onVoicingChange={(index) => onVoicingChange(chordName, index)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
