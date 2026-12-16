import { useMemo, useState } from 'react';
import { ChordDiagram } from '../guitar/ChordDiagram';
import { getUniqueChordNames } from '../../lib/guitar';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import type { Measure } from '../../types';

interface ChordLegendProps {
  measures: Measure[];
}

export function ChordLegend({ measures }: ChordLegendProps) {
  const uniqueChords = useMemo(
    () => getUniqueChordNames(measures),
    [measures]
  );

  // Smaller diagrams on a phone, so a few fit across.
  const narrow = useMediaQuery(NARROW);

  // Open by default on a big screen, closed on a phone; remembered once changed.
  const [open, setOpen] = useState(() => {
    const saved = localStorage.getItem(OPEN_KEY);
    return saved === null ? !window.matchMedia(NARROW).matches : saved === '1';
  });

  if (uniqueChords.length === 0) {
    return null;
  }

  return (
    <details
      className="chord-legend mt-4 sm:mt-6 rounded-lg border border-gray-200 bg-white"
      open={open}
      onToggle={(e) => {
        const isOpen = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(isOpen);
        localStorage.setItem(OPEN_KEY, isOpen ? '1' : '0');
      }}
    >
      <summary className="cursor-pointer select-none px-3 sm:px-4 py-2.5 text-sm font-semibold text-gray-700">
        Chord shapes <span className="font-normal text-gray-500">({uniqueChords.length})</span>
      </summary>
      <div className="px-3 sm:px-4 pb-4">
      <p className="text-xs text-gray-500 mb-3">
        Tap a diagram to edit its tab, use ‹ › to try other shapes, or + tab to add your own.
      </p>
      <div className="flex flex-wrap gap-3 sm:gap-5">
        {uniqueChords.map((chordName) => (
          <div key={chordName} className="flex-shrink-0">
            <ChordDiagram chordName={chordName} size={narrow ? 'small' : 'medium'} showTitle={true} />
          </div>
        ))}
      </div>
      </div>
    </details>
  );
}

const OPEN_KEY = 'leadsheet-chord-shapes-open';
