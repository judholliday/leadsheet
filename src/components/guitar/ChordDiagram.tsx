import { useEffect, useRef, useMemo } from 'react';
import { SVGuitarChord, FretLabelPosition, ChordStyle } from 'svguitar';
import { getChordPositions, rankVoicings } from '../../lib/guitar';

interface ChordDiagramProps {
  chordName: string;
  voicingIndex?: number;
  size?: 'small' | 'medium' | 'large';
  showTitle?: boolean;
  onVoicingChange?: (index: number) => void;
}

const SIZE_CONFIG = {
  small: { width: 80, height: 100 },
  medium: { width: 120, height: 150 },
  large: { width: 160, height: 200 },
};

export function ChordDiagram({
  chordName,
  voicingIndex = 0,
  size = 'medium',
  showTitle = true,
  onVoicingChange,
}: ChordDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<SVGuitarChord | null>(null);

  const positions = useMemo(() => {
    const raw = getChordPositions(chordName);
    return rankVoicings(raw);
  }, [chordName]);

  const position = positions[voicingIndex] || positions[0];
  const { width, height } = SIZE_CONFIG[size];

  useEffect(() => {
    if (!containerRef.current || !position) return;

    // Clear previous
    containerRef.current.innerHTML = '';

    const chart = new SVGuitarChord(containerRef.current);
    chartRef.current = chart;

    // Convert frets: -1 means muted (x)
    const fingers: [number, number | 'x', { text?: string; color?: string }?][] = [];
    const barres: { fromString: number; toString: number; fret: number }[] = [];

    position.frets.forEach((fret, stringIndex) => {
      const guitarString = 6 - stringIndex; // SVGuitar uses 1-6 from high to low
      if (fret === -1) {
        fingers.push([guitarString, 'x']);
      } else if (fret === 0) {
        // Open string - handled separately
      } else {
        const fingerNum = position.fingers[stringIndex];
        fingers.push([guitarString, fret, fingerNum ? { text: String(fingerNum) } : undefined]);
      }
    });

    // Handle barres
    if (position.barres && position.barres.length > 0) {
      position.barres.forEach((barreFret) => {
        // Find the range of strings for this barre
        let minString = 7;
        let maxString = 0;
        position.frets.forEach((fret, idx) => {
          if (fret === barreFret) {
            const guitarString = 6 - idx;
            minString = Math.min(minString, guitarString);
            maxString = Math.max(maxString, guitarString);
          }
        });
        if (maxString > minString) {
          barres.push({
            fromString: maxString,
            toString: minString,
            fret: barreFret,
          });
        }
      });
    }

    chart
      .configure({
        strings: 6,
        frets: 4,
        position: position.baseFret,
        tuning: ['E', 'A', 'D', 'G', 'B', 'E'],
        fretLabelPosition: FretLabelPosition.RIGHT,
        nutWidth: position.baseFret === 1 ? 5 : 0,
        barreChordRadius: 0.3,
        style: ChordStyle.normal,
        color: '#333',
        emptyStringIndicatorSize: 0.5,
      })
      .chord({
        fingers,
        barres,
      })
      .draw();

    return () => {
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
    };
  }, [position]);

  if (!position) {
    return (
      <div
        className="flex items-center justify-center bg-gray-100 rounded border border-gray-200"
        style={{ width, height }}
      >
        <span className="text-xs text-gray-500">No diagram</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center">
      {showTitle && (
        <div className="font-bold text-sm mb-1">{chordName}</div>
      )}
      <div
        ref={containerRef}
        style={{ width, height }}
        className="chord-diagram"
      />
      {positions.length > 1 && onVoicingChange && (
        <div className="flex items-center gap-1 -mt-1">
          <button
            onClick={() => onVoicingChange((voicingIndex - 1 + positions.length) % positions.length)}
            className="text-xs px-1 py-0.5 bg-gray-200 rounded hover:bg-gray-300"
            disabled={positions.length <= 1}
          >
            &lt;
          </button>
          <span className="text-xs text-gray-500">
            {voicingIndex + 1}/{positions.length}
          </span>
          <button
            onClick={() => onVoicingChange((voicingIndex + 1) % positions.length)}
            className="text-xs px-1 py-0.5 bg-gray-200 rounded hover:bg-gray-300"
            disabled={positions.length <= 1}
          >
            &gt;
          </button>
        </div>
      )}
    </div>
  );
}
