import { useMemo } from 'react';
import { ChordDiagram } from '../guitar/ChordDiagram';
import { getUniqueChordNames } from '../../lib/guitar';
import type { Measure } from '../../types';

interface ChordLegendProps {
  measures: Measure[];
}

export function ChordLegend({ measures }: ChordLegendProps) {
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
            <ChordDiagram chordName={chordName} size="medium" showTitle={true} />
          </div>
        ))}
      </div>
    </div>
  );
}
