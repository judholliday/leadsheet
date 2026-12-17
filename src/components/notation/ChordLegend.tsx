import { useMemo } from 'react';
import { ChordDiagram } from '../guitar/ChordDiagram';
import { getUniqueChordNames } from '../../lib/guitar';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import { useShapesOpen } from '../../hooks/useShapesOpen';
import type { Measure } from '../../types';
import { shapeName } from '../../lib/sheet/transpose';

interface ChordLegendProps {
  measures: Measure[];
  keySignature: string;
  capo?: number;
}

export function ChordLegend({ measures, keySignature, capo }: ChordLegendProps) {
  const uniqueChords = useMemo(
    () => getUniqueChordNames(measures),
    [measures]
  );

  // Smaller diagrams on a phone, so a few fit across.
  const narrow = useMediaQuery(NARROW);

  const { open, onToggle } = useShapesOpen();

  if (uniqueChords.length === 0) {
    return null;
  }

  return (
    <details
      className="chord-legend mt-4 sm:mt-6 rounded-lg border border-gray-200 bg-white"
      open={open}
      onToggle={onToggle}
    >
      <summary className="cursor-pointer select-none px-3 sm:px-4 py-2.5 text-sm font-semibold text-gray-700">
        Chord shapes <span className="font-normal text-gray-500">({uniqueChords.length}{capo ? `, capo ${capo}` : ''})</span>
      </summary>
      <div className="px-3 sm:px-4 pb-4">
      <p className="text-xs text-gray-500 mb-3">
        Tap a diagram to edit its tab, use ‹ › to try other shapes, or + tab to add your own.
      </p>
      <div className="flex flex-wrap gap-3 sm:gap-5">
        {uniqueChords.map((chordName) => (
          <div key={chordName} className="flex-shrink-0">
            <ChordDiagram
              chordName={shapeName(chordName, capo, keySignature)}
              size={narrow ? 'small' : 'medium'}
              showTitle={true}
              title={
                capo ? (
                  <span>
                    {chordName}{' '}
                    <span className="font-normal text-gray-500">· {shapeName(chordName, capo, keySignature)} shape</span>
                  </span>
                ) : undefined
              }
            />
          </div>
        ))}
      </div>
      </div>
    </details>
  );
}
