import { useEffect, useRef, useState } from 'react';
import { Renderer, Stave } from 'vexflow';
import type { LeadSheet, Measure, ChordEntry } from '../../types';
import { ChordEditor } from './ChordEditor';
import { AddChordDialog } from './AddChordDialog';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useAudioStore } from '../../store/audioStore';
import { fullChordBeats } from '../../lib/sheet/layout';
import {
  LAYOUT,
  mapKeySignatureToVexFlow,
  formatTimeSignature,
  calculateMeasureX,
  calculateMeasureWidth,
  calculateSystemY,
  isFirstMeasureInSystem,
  isLastMeasure,
  getSystemIndex,
  calculateTotalHeight,
  calculateChordBeatOffset,
  getChordStartBeat,
} from './utils/vexflowHelpers';

interface StaffRendererProps {
  leadSheet: LeadSheet;
  topMargin?: number;
}

interface EditingChord {
  chord: ChordEntry;
  measureIndex: number;
  position: { x: number; y: number };
}

interface AddingChord {
  measureIndex: number;
  position: { x: number; y: number };
}

export function StaffRenderer({ leadSheet, topMargin = LAYOUT.CHORD_LEGEND_TOP_MARGIN }: StaffRendererProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const [editingChord, setEditingChord] = useState<EditingChord | null>(null);
  const [addingChord, setAddingChord] = useState<AddingChord | null>(null);
  const updateChord = useLeadSheetStore((s) => s.updateChord);
  const removeChord = useLeadSheetStore((s) => s.removeChord);
  const insertChord = useLeadSheetStore((s) => s.insertChord);
  const playingMeasure = useAudioStore((s) => s.position?.measureIndex ?? null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Clear previous content
    containerRef.current.innerHTML = '';

    // Calculate dimensions
    const width = LAYOUT.SYSTEM_WIDTH + LAYOUT.MARGIN_LEFT + LAYOUT.MARGIN_RIGHT;
    const height = calculateTotalHeight(leadSheet.measures.length, topMargin);

    // Create VexFlow renderer with SVG backend
    const renderer = new Renderer(containerRef.current, Renderer.Backends.SVG);
    renderer.resize(width, height);
    rendererRef.current = renderer;

    const context = renderer.getContext();
    context.setFont('Arial', 14);

    // Render each measure
    leadSheet.measures.forEach((measure, index) => {
      renderMeasure(context, measure, index, leadSheet);
    });

    return () => {
      // Cleanup
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
      }
      rendererRef.current = null;
    };
  }, [leadSheet, topMargin]);

  const renderMeasure = (
    context: any,
    measure: Measure,
    measureIndex: number,
    leadSheet: LeadSheet
  ) => {
    const systemIndex = getSystemIndex(measureIndex);
    const x = calculateMeasureX(measureIndex);
    const y = calculateSystemY(systemIndex, topMargin);
    const measureWidth = calculateMeasureWidth(measureIndex);
    const isFirst = isFirstMeasureInSystem(measureIndex);
    const isLast = isLastMeasure(measureIndex, leadSheet.measures.length);

    // Create stave for this measure
    const stave = new Stave(x, y, measureWidth);

    // Add clef, key signature, and time signature on first measure of each system
    if (isFirst) {
      stave.addClef('treble');
      const vexKey = mapKeySignatureToVexFlow(leadSheet.keySignature);
      stave.addKeySignature(vexKey);
      stave.addTimeSignature(formatTimeSignature(leadSheet.timeSignature));
    }

    // Add final bar line on last measure
    if (isLast) {
      stave.setEndBarType(2); // Double bar line (VexFlow.Barline.type.END)
    }

    // Draw the stave
    stave.setContext(context).draw();

    // Render chord symbols above the staff
    renderChordSymbols(context, measure, x, y, leadSheet.timeSignature.beats);
  };

  const renderChordSymbols = (
    _context: any,
    _measure: Measure,
    _measureX: number,
    _measureY: number,
    _totalBeats: number
  ) => {
    // Chord symbols are now rendered as HTML overlays (see return statement)
  };

  const handleChordClick = (chord: ChordEntry, measureIndex: number, x: number, y: number) => {
    const containerRect = containerRef.current?.getBoundingClientRect();
    if (!containerRect) return;

    setEditingChord({
      chord,
      measureIndex,
      position: { x, y: y + 20 }, // Offset down a bit from the chord symbol
    });
  };

  const handleMeasureClick = (measureIndex: number, x: number, y: number) => {
    setAddingChord({
      measureIndex,
      position: { x, y: y - 30 }, // Position above the staff
    });
  };

  const handleAddChord = (measureIndex: number, chord: Omit<ChordEntry, 'id'>) => {
    insertChord(measureIndex, chord);
  };

  return (
    <div className="staff-renderer-container overflow-x-auto relative">
      <div ref={containerRef} className="staff-renderer" />

      {/* Highlight the measure being played */}
      {playingMeasure !== null && playingMeasure < leadSheet.measures.length && (
        <div
          className="absolute bg-yellow-200/70 mix-blend-multiply rounded pointer-events-none"
          style={{
            left: `${calculateMeasureX(playingMeasure)}px`,
            top: `${calculateSystemY(getSystemIndex(playingMeasure), topMargin) - 25}px`,
            width: `${calculateMeasureWidth(playingMeasure)}px`,
            height: '110px',
          }}
        />
      )}

      {/* Clickable measure areas for adding chords */}
      <div className="measure-click-areas absolute inset-0 pointer-events-none z-10">
        {leadSheet.measures.map((measure, measureIndex) => {
          const systemIndex = getSystemIndex(measureIndex);
          const x = calculateMeasureX(measureIndex);
          const y = calculateSystemY(systemIndex, topMargin);
          const measureWidth = calculateMeasureWidth(measureIndex);

          return (
            <button
              key={`measure-${measure.id}`}
              onClick={() => handleMeasureClick(measureIndex, x + measureWidth / 2, y)}
              className="absolute pointer-events-auto hover:bg-blue-50 hover:bg-opacity-20 transition-colors cursor-pointer border border-transparent hover:border-blue-300 hover:border-dashed rounded"
              style={{
                left: `${x}px`,
                top: `${y}px`,
                width: `${measureWidth}px`,
                height: '80px', // Height of staff area
              }}
              title="Click to add chord"
            />
          );
        })}
      </div>

      {/* Chord symbol overlays */}
      <div className="chord-symbols-overlay absolute inset-0 pointer-events-none z-20">
        {leadSheet.measures.map((measure, measureIndex) => {
          const systemIndex = getSystemIndex(measureIndex);
          const x = calculateMeasureX(measureIndex);
          const y = calculateSystemY(systemIndex, topMargin);

          return measure.chords.map((chord, chordIndex) => {
            const measureWidth = calculateMeasureWidth(measureIndex);
            const isFirstInSystem = isFirstMeasureInSystem(measureIndex);
            const startBeat = getChordStartBeat(chordIndex, measure.chords);
            const chordOffset = calculateChordBeatOffset(
              chordIndex,
              startBeat,
              measureWidth,
              leadSheet.timeSignature.beats,
              isFirstInSystem
            );

            const chordX = x + chordOffset;
            const chordY = y + LAYOUT.CHORD_SYMBOL_Y_OFFSET;

            // The rest of a chord from the previous bar: shown in brackets, edited via the chord itself.
            if (chord.tie) {
              // A 1-beat piece with another chord right after has no room for the name.
              const short = chord.beats === 1 && chordIndex < measure.chords.length - 1;
              return (
                <span
                  key={chord.id}
                  className="absolute font-semibold text-xs text-gray-400 px-1"
                  style={{ left: `${chordX}px`, top: `${chordY - 12}px` }}
                  title={`${chord.name} continues from the previous bar`}
                >
                  {short ? '–' : `(${chord.name})`}
                </span>
              );
            }

            return (
              <button
                key={chord.id}
                onClick={(e) => {
                  e.stopPropagation();
                  handleChordClick(chord, measureIndex, chordX, chordY);
                }}
                className="absolute pointer-events-auto font-bold text-sm hover:bg-blue-100 hover:text-blue-700 px-1 rounded transition-colors cursor-pointer"
                style={{
                  left: `${chordX}px`,
                  top: `${chordY - 14}px`, // Offset to center text vertically
                }}
                title="Click to edit"
              >
                {chord.name}
              </button>
            );
          });
        })}
      </div>

      {/* Chord editor */}
      {editingChord && (
        <ChordEditor
          chord={editingChord.chord}
          measureIndex={editingChord.measureIndex}
          onUpdate={updateChord}
          onDelete={removeChord}
          onClose={() => setEditingChord(null)}
          position={editingChord.position}
          fullBeats={fullChordBeats(leadSheet.measures, editingChord.measureIndex, editingChord.chord.id)}
        />
      )}

      {/* Add chord dialog */}
      {addingChord && (
        <AddChordDialog
          measureIndex={addingChord.measureIndex}
          onAdd={handleAddChord}
          onClose={() => setAddingChord(null)}
          position={addingChord.position}
          freeBeats={Math.max(
            0,
            leadSheet.timeSignature.beats -
              (leadSheet.measures[addingChord.measureIndex]?.chords ?? []).reduce((sum, c) => sum + c.beats, 0)
          )}
        />
      )}
    </div>
  );
}
