import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ChordEntry, LeadSheet } from '../../types';
import { ChordEditor } from './ChordEditor';
import { AddChordDialog } from './AddChordDialog';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useAudioStore } from '../../store/audioStore';
import { fullChordBeats } from '../../lib/sheet/layout';
import { G_CLEF_PATH, clefTransform, keySignaturePaths, keySignatureSpaces, slashPoints } from '../../lib/sheet/engraving';
import { barsPerLineFor, fitLabel, layoutStaff, staggered, type BarPlace } from '../../lib/sheet/staffLayout';

const SPACE = 9; // px between staff lines
const TOP = 40; // room above each staff for chord names
const LINE_HEIGHT = 120; // from one staff to the next
const STAFF_HEIGHT = 4 * SPACE;
/** Average width of a bold system-font character at size 1. */
const CHAR_WIDTH = 0.62;
const POPOVER_WIDTH = 260;

interface Popover {
  kind: 'edit' | 'add';
  measureIndex: number;
  chord?: ChordEntry;
  x: number;
  y: number;
}

/** Width of an element, kept up to date as the window changes. */
function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.max(240, Math.floor(el.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

const staffTop = (line: number) => TOP + line * LINE_HEIGHT;

/** The lead sheet as a treble staff with beat slashes and clickable chord names. */
export function Staff({ leadSheet }: { leadSheet: LeadSheet }) {
  const [ref, available] = useWidth<HTMLDivElement>(760);
  const [popover, setPopover] = useState<Popover | null>(null);
  const updateChord = useLeadSheetStore((s) => s.updateChord);
  const removeChord = useLeadSheetStore((s) => s.removeChord);
  const insertChord = useLeadSheetStore((s) => s.insertChord);

  const { measures, keySignature, timeSignature } = leadSheet;
  const width = Math.min(available, 900) - 2;
  const bars = useMemo(() => {
    const barsPerLine = barsPerLineFor(width, timeSignature.beats, keySignature, SPACE);
    return layoutStaff(measures, timeSignature.beats, keySignature, { width, space: SPACE, barsPerLine });
  }, [measures, timeSignature.beats, keySignature, width]);
  const lines = bars.length ? bars[bars.length - 1].line + 1 : 0;
  const height = TOP + (lines - 1) * LINE_HEIGHT + STAFF_HEIGHT + 30;

  const open = (p: Popover) =>
    setPopover({ ...p, x: Math.max(0, Math.min(p.x, width - POPOVER_WIDTH)) });

  return (
    <div ref={ref} className="relative w-full">
      <StaffDrawing bars={bars} leadSheet={leadSheet} width={width} height={height} />
      <PlayHead bars={bars} />

      {/* Click a bar to add a chord to it */}
      {bars.map((bar) => (
        <button
          key={measures[bar.index].id}
          onClick={() => open({ kind: 'add', measureIndex: bar.index, x: bar.contentX - 10, y: staffTop(bar.line) + STAFF_HEIGHT + 8 })}
          className="absolute rounded border border-transparent hover:border-blue-300 hover:border-dashed hover:bg-blue-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          style={{
            left: bar.contentX - 6,
            top: staffTop(bar.line) - 6,
            width: bar.x + bar.width - bar.contentX + 4,
            height: STAFF_HEIGHT + 12,
          }}
          title="Click to add a chord"
          aria-label={`Bar ${bar.index + 1}: add a chord`}
        />
      ))}

      {bars.map((bar) => (
        <ChordLabels
          key={measures[bar.index].id}
          bar={bar}
          onEdit={(chord, x) =>
            open({ kind: 'edit', measureIndex: bar.index, chord, x, y: staffTop(bar.line) + 4 })
          }
        />
      ))}

      {popover?.kind === 'edit' && popover.chord && (
        <ChordEditor
          chord={popover.chord}
          measureIndex={popover.measureIndex}
          onUpdate={updateChord}
          onDelete={removeChord}
          onClose={() => setPopover(null)}
          position={popover}
          fullBeats={fullChordBeats(measures, popover.measureIndex, popover.chord.id)}
        />
      )}
      {popover?.kind === 'add' && (
        <AddChordDialog
          measureIndex={popover.measureIndex}
          onAdd={insertChord}
          onClose={() => setPopover(null)}
          position={popover}
          freeBeats={Math.max(
            0,
            timeSignature.beats -
              (measures[popover.measureIndex]?.chords ?? []).reduce((sum, c) => sum + c.beats, 0)
          )}
        />
      )}
    </div>
  );
}

/** Staff lines, clefs, key and time signatures, barlines and slashes. */
const StaffDrawing = memo(function StaffDrawing({
  bars,
  leadSheet,
  width,
  height,
}: {
  bars: BarPlace[];
  leadSheet: LeadSheet;
  width: number;
  height: number;
}) {
  const { keySignature, timeSignature } = leadSheet;
  const keyX = 3.4 * SPACE;
  const timeX = keyX + (keySignatureSpaces(keySignature) + 0.5) * SPACE;

  return (
    <svg width={width + 2} height={height} className="block select-none" aria-hidden="true">
      {bars
        .filter((b) => b.isLineStart)
        .map((first) => {
          const top = staffTop(first.line);
          const lineBars = bars.filter((b) => b.line === first.line);
          const end = lineBars[lineBars.length - 1];
          const right = end.x + end.width;
          return (
            <g key={first.line}>
              {[0, 1, 2, 3, 4].map((i) => (
                <line key={i} x1={0} x2={right} y1={top + i * SPACE} y2={top + i * SPACE} stroke="#444" strokeWidth={1} />
              ))}
              <line x1={0.5} x2={0.5} y1={top} y2={top + STAFF_HEIGHT} stroke="#000" strokeWidth={1} />
              <g transform={clefTransform(0.5 * SPACE, top, SPACE)}>
                <path d={G_CLEF_PATH} fill="#000" />
              </g>
              {keySignaturePaths(keySignature, keyX, top, SPACE).map((d, i) => (
                <path key={i} d={d} stroke="#000" strokeWidth={1.1} fill="none" />
              ))}
              {first.index === 0 && (
                <g fontWeight="bold" fontSize={2.1 * SPACE} fontFamily="Georgia, serif" textAnchor="middle">
                  <text x={timeX + SPACE} y={top + 1.85 * SPACE}>{timeSignature.beats}</text>
                  <text x={timeX + SPACE} y={top + 3.85 * SPACE}>{timeSignature.noteValue}</text>
                </g>
              )}
            </g>
          );
        })}

      {bars.map((bar) => {
        const top = staffTop(bar.line);
        const right = bar.x + bar.width - 0.5;
        return (
          <g key={bar.index}>
            {bar.isLast ? (
              <>
                <line x1={right - 4} x2={right - 4} y1={top} y2={top + STAFF_HEIGHT} stroke="#000" strokeWidth={1} />
                <line x1={right - 1} x2={right - 1} y1={top} y2={top + STAFF_HEIGHT} stroke="#000" strokeWidth={3} />
              </>
            ) : (
              <line x1={right} x2={right} y1={top} y2={top + STAFF_HEIGHT} stroke="#000" strokeWidth={1} />
            )}
            {bar.slashX.map((cx, i) => (
              <polygon key={i} points={slashPoints(cx, top, SPACE)} fill="#222" />
            ))}
          </g>
        );
      })}
    </svg>
  );
});

/** Chord names over one bar: buttons to edit, or grey for a chord held over from the bar before. */
function ChordLabels({ bar, onEdit }: { bar: BarPlace; onEdit: (chord: ChordEntry, x: number) => void }) {
  const labels = bar.chords.map((c) => fitLabel(c.chord, c.room + (c.isLast ? 12 : -4), [15, 13, 12, 11], CHAR_WIDTH));
  const lift = staggered(labels);
  const top = staffTop(bar.line);

  return bar.chords.map(({ chord, x }, i) => {
    const style = {
      left: x - 4,
      top: top - 26 - (lift[i] ? 16 : 0),
      fontSize: labels[i].size,
    };
    if (chord.tie) {
      return (
        <span
          key={chord.id}
          className="absolute px-1 font-semibold text-gray-400 leading-5 pointer-events-none"
          style={style}
          title={`${chord.name} continues from the bar before`}
        >
          {labels[i].text}
        </span>
      );
    }
    return (
      <button
        key={chord.id}
        onClick={() => onEdit(chord, x - 4)}
        className="absolute z-10 px-1 rounded font-bold leading-5 hover:bg-blue-100 hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        style={style}
        title={`${chord.name}, ${chord.beats} beat${chord.beats === 1 ? '' : 's'}: click to change`}
      >
        {labels[i].text}
      </button>
    );
  });
}

/** Highlights the bar and beat being played. Kept apart so playback only re-renders this. */
function PlayHead({ bars }: { bars: BarPlace[] }) {
  const position = useAudioStore((s) => s.position);
  const bar = position ? bars[position.measureIndex] : undefined;
  if (!position || !bar) return null;
  const top = staffTop(bar.line);
  const beatX = bar.contentX + Math.floor(position.beatInMeasure) * bar.beatWidth;
  return (
    <>
      <div
        className="absolute rounded bg-yellow-200/60 mix-blend-multiply pointer-events-none"
        style={{ left: bar.contentX - 6, top: top - 30, width: bar.x + bar.width - bar.contentX + 4, height: STAFF_HEIGHT + 40 }}
      />
      <div
        className="absolute rounded bg-yellow-400/50 mix-blend-multiply pointer-events-none"
        style={{ left: beatX, top: top - 2, width: bar.beatWidth, height: STAFF_HEIGHT + 4 }}
      />
    </>
  );
}
