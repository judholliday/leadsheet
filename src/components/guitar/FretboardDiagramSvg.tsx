import { useEffect, useRef } from 'react';
import { SVGuitarChord, FretLabelPosition, ChordStyle } from 'svguitar';
import type { ChordPosition } from '../../lib/guitar';
import { diagramFretCount } from '../../lib/guitar/tab';
import { DIAGRAM_SIZES, type DiagramSize } from './diagramSizes';

export interface FretboardDiagramProps {
  position: ChordPosition;
  size?: DiagramSize;
}

/** Draws one chord shape with svguitar. */
export default function FretboardDiagramSvg({ position, size = 'medium' }: FretboardDiagramProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { width, height } = DIAGRAM_SIZES[size];

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.innerHTML = '';

    const fingers: [number, number | 'x', { text?: string }?][] = [];
    position.frets.forEach((fret, stringIndex) => {
      const guitarString = 6 - stringIndex; // svguitar numbers strings 1-6 from high to low
      if (fret === -1) {
        fingers.push([guitarString, 'x']);
      } else if (fret > 0) {
        const fingerNum = position.fingers[stringIndex];
        fingers.push([guitarString, fret, fingerNum ? { text: String(fingerNum) } : undefined]);
      }
    });

    const barres: { fromString: number; toString: number; fret: number }[] = [];
    position.barres?.forEach((barreFret) => {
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
        barres.push({ fromString: maxString, toString: minString, fret: barreFret });
      }
    });

    new SVGuitarChord(container)
      .configure({
        strings: 6,
        frets: diagramFretCount(position),
        position: position.baseFret,
        tuning: ['E', 'A', 'D', 'G', 'B', 'E'],
        fretLabelPosition: FretLabelPosition.RIGHT,
        nutWidth: position.baseFret === 1 ? 5 : 0,
        barreChordRadius: 0.3,
        style: ChordStyle.normal,
        color: '#333',
        emptyStringIndicatorSize: 0.5,
      })
      .chord({ fingers, barres })
      .draw();

    return () => {
      container.innerHTML = '';
    };
  }, [position]);

  return <div ref={containerRef} style={{ width, height }} className="chord-diagram" />;
}
