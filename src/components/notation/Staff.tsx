import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { ChordEntry, LeadSheet, Measure } from '../../types';
import { ChordEditor } from './ChordEditor';
import { AddChordDialog } from './AddChordDialog';
import { BarFormControls } from './BarFormControls';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useAudioStore } from '../../store/audioStore';
import { fullChordBeats } from '../../lib/sheet/layout';
import { G_CLEF_PATH, clefTransform, keySignaturePaths, keySignatureSpaces, repeatSign, slashPoints } from '../../lib/sheet/engraving';
import { endingSpan } from '../../lib/sheet/form';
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
  /** Opened from the keyboard: start with this text and carry on bar by bar. */
  typed?: string;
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

/** Extra room above every staff for ending brackets and section labels, when the sheet has any. */
const ENDING_ROOM = 20;
const SECTION_ROOM = 26;
/** Extra room under every staff for lyrics, when the sheet has any. */
const LYRICS_ROOM = 22;

type StaffTop = (line: number) => number;

/** Where each line's top staff line goes, leaving room for the sheet's song-form markings. */
function staffTops(measures: Measure[]) {
  const endingRoom = measures.some((m) => m.ending) ? ENDING_ROOM : 0;
  const formRoom = endingRoom + (measures.some((m) => m.section) ? SECTION_ROOM : 0);
  const lyricsRoom = measures.some((m) => m.lyrics) ? LYRICS_ROOM : 0;
  const staffTop: StaffTop = (line) => TOP + formRoom + line * (LINE_HEIGHT + formRoom + lyricsRoom);
  return { staffTop, endingRoom, formRoom, lyricsRoom };
}

/**
 * The lead sheet as a treble staff with beat slashes and clickable chord names.
 * `scale` draws it bigger (fewer bars to a line), for reading from a music stand.
 */
export function Staff({
  leadSheet,
  readOnly = false,
  scale = 1,
}: {
  leadSheet: LeadSheet;
  readOnly?: boolean;
  scale?: number;
}) {
  const [ref, available] = useWidth<HTMLDivElement>(760);
  const [popover, setPopover] = useState<Popover | null>(null);
  const updateChord = useLeadSheetStore((s) => s.updateChord);
  const removeChord = useLeadSheetStore((s) => s.removeChord);
  const insertChord = useLeadSheetStore((s) => s.insertChord);
  const setMeasureForm = useLeadSheetStore((s) => s.setMeasureForm);
  const removeMeasure = useLeadSheetStore((s) => s.removeMeasure);

  const { measures, keySignature, timeSignature } = leadSheet;
  const width = Math.floor(Math.min(available, 900) / scale) - 2;
  const bars = useMemo(() => {
    const barsPerLine = barsPerLineFor(width, timeSignature.beats, keySignature, SPACE);
    return layoutStaff(measures, timeSignature.beats, keySignature, { width, space: SPACE, barsPerLine });
  }, [measures, timeSignature.beats, keySignature, width]);
  const { staffTop, endingRoom, lyricsRoom } = useMemo(() => staffTops(measures), [measures]);
  const lines = bars.length ? bars[bars.length - 1].line + 1 : 0;
  const height = staffTop(lines - 1) + STAFF_HEIGHT + 30 + lyricsRoom;

  const open = (p: Popover) =>
    setPopover({ ...p, x: Math.max(0, Math.min(p.x, width - POPOVER_WIDTH)) });

  // Bars are buttons: arrow keys move between them, and typing a chord letter
  // (or Enter) opens the chord box there.
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // The latest layout, for code that runs a frame after an edit.
  const latestBars = useRef(bars);
  useLayoutEffect(() => {
    latestBars.current = bars;
  }, [bars]);
  const barsPerLine = bars.length ? bars.filter((b) => b.line === 0).length : 1;
  const focusBar = (index: number) => barRefs.current[Math.max(0, Math.min(index, bars.length - 1))]?.focus();
  const openAdd = (bar: BarPlace, typed?: string) =>
    open({ kind: 'add', measureIndex: bar.index, x: bar.contentX - 10, y: staffTop(bar.line) + STAFF_HEIGHT + 8, typed });
  const onBarKey = (e: React.KeyboardEvent, bar: BarPlace) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -barsPerLine, ArrowDown: barsPerLine }[e.key];
    if (move) {
      e.preventDefault();
      focusBar(bar.index + move);
    } else if (/^[a-gA-G]$/.test(e.key)) {
      e.preventDefault();
      // Render the chord box now, so the keys typed next land in it.
      flushSync(() => openAdd(bar, e.key.toUpperCase()));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      flushSync(() => openAdd(bar, ''));
    }
  };
  const closePopover = () => {
    const wasTyping = popover?.typed !== undefined ? popover.measureIndex : null;
    flushSync(() => setPopover(null));
    // Back to the bar, so the keyboard can carry on from there.
    if (wasTyping !== null) focusBar(wasTyping);
  };

  return (
    <div ref={ref} className="w-full" style={scale === 1 ? undefined : { height: height * scale }}>
      <div
        className="relative"
        style={scale === 1 ? undefined : { width, transform: `scale(${scale})`, transformOrigin: '0 0' }}
      >
      <StaffDrawing bars={bars} leadSheet={leadSheet} width={width} height={height} staffTop={staffTop} />
      <FormLabels bars={bars} measures={measures} staffTop={staffTop} endingRoom={endingRoom} />
      <PlayHead bars={bars} staffTop={staffTop} />
      <Lyrics bars={bars} measures={measures} staffTop={staffTop} onOpen={readOnly ? null : openAdd} />

      {/* Click a bar to add a chord to it */}
      {!readOnly && bars.map((bar) => (
        <button
          key={measures[bar.index].id}
          ref={(el) => {
            barRefs.current[bar.index] = el;
          }}
          onClick={() => openAdd(bar)}
          onKeyDown={(e) => onBarKey(e, bar)}
          className="absolute rounded border border-transparent hover:border-blue-300 hover:border-dashed hover:bg-blue-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          style={{
            left: bar.contentX - 6,
            top: staffTop(bar.line) - 6,
            width: bar.x + bar.width - bar.contentX + 4,
            height: STAFF_HEIGHT + 12,
          }}
          title="Click to add a chord, or to mark a section, repeat or ending. With the keyboard: arrows move, type a chord letter to add one."
          aria-label={`Bar ${bar.index + 1}: ${
            measures[bar.index].chords.map((c) => c.name).join(', ') || 'empty'
          }. Type a chord or press Enter to add one.`}
        />
      ))}

      {bars.map((bar) => (
        <ChordLabels
          key={measures[bar.index].id}
          bar={bar}
          staffTop={staffTop}
          onEdit={readOnly ? null : (chord, x) =>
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
          key={`${popover.measureIndex}-${popover.typed ?? ''}`}
          measureIndex={popover.measureIndex}
          onAdd={insertChord}
          onClose={closePopover}
          initialText={popover.typed}
          onAddedNext={
            popover.typed === undefined
              ? undefined
              : () => {
                  // Show the new layout now (the store adds an empty bar after a full
                  // last bar), then open the next bar's box straight away, so keys
                  // typed in between aren't lost.
                  const next = popover.measureIndex + 1;
                  flushSync(() => setPopover(null));
                  const bar = latestBars.current[next];
                  if (bar) flushSync(() => openAdd(bar, ''));
                  else focusBar(next - 1);
                }
          }
          position={popover}
          freeBeats={Math.max(
            0,
            timeSignature.beats -
              (measures[popover.measureIndex]?.chords ?? []).reduce((sum, c) => sum + c.beats, 0)
          )}
        >
          {measures[popover.measureIndex] && (
            <BarFormControls
              key={measures[popover.measureIndex].id}
              measure={measures[popover.measureIndex]}
              onChange={(updates) => setMeasureForm(popover.measureIndex, updates)}
            />
          )}
          {measures.length > 1 && (
            <button
              type="button"
              onClick={() => {
                removeMeasure(popover.measureIndex);
                setPopover(null);
              }}
              className="mt-2 w-full rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-400"
              title="Remove this bar and its chords; later bars move back. Undo brings it back."
            >
              Delete this bar
            </button>
          )}
        </AddChordDialog>
      )}
    </div>
      </div>
  );
}

/** Staff lines, clefs, key and time signatures, barlines and slashes. */
const StaffDrawing = memo(function StaffDrawing({
  bars,
  leadSheet,
  width,
  height,
  staffTop,
}: {
  bars: BarPlace[];
  leadSheet: LeadSheet;
  width: number;
  height: number;
  staffTop: StaffTop;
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
        const measure = leadSheet.measures[bar.index];
        return (
          <g key={bar.index}>
            {measure.repeatStart && <RepeatSign sign={repeatSign('start', bar.startX, top, SPACE)} top={top} />}
            {measure.repeatEnd ? (
              <RepeatSign sign={repeatSign('end', bar.x + bar.width, top, SPACE)} top={top} />
            ) : bar.isLast ? (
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

function RepeatSign({ sign, top }: { sign: ReturnType<typeof repeatSign>; top: number }) {
  return (
    <>
      <line x1={sign.thick} x2={sign.thick} y1={top} y2={top + STAFF_HEIGHT} stroke="#000" strokeWidth={sign.thickWidth} />
      <line x1={sign.thin} x2={sign.thin} y1={top} y2={top + STAFF_HEIGHT} stroke="#000" strokeWidth={1} />
      {sign.dots.map((d, i) => (
        <circle key={i} cx={d.cx} cy={d.cy} r={sign.dotRadius} fill="#000" />
      ))}
    </>
  );
}

/** Section labels, ending brackets and repeat counts. */
function FormLabels({
  bars,
  measures,
  staffTop,
  endingRoom,
}: {
  bars: BarPlace[];
  measures: Measure[];
  staffTop: StaffTop;
  endingRoom: number;
}) {
  return bars.map((bar) => {
    const measure = measures[bar.index];
    const top = staffTop(bar.line);
    const span = endingSpan(measures, bar.index);
    const right = bar.x + bar.width;
    const bracketLeft = bar.startX + (span?.start ? 2 : 0);
    const bracketRight = right - (span?.closed ? 4 : 0);
    if (!span && !measure.section && !((measure.repeatEnd ?? 0) > 2)) return null;
    return (
      <div key={measure.id} className="pointer-events-none" aria-hidden="true">
        {measure.section && (
          <span
            className="absolute border-2 border-gray-800 bg-white px-1.5 text-sm font-bold leading-[18px] whitespace-nowrap"
            style={{ left: bar.isLineStart ? 0 : bar.startX - 4, top: top - 30 - endingRoom - 22 }}
          >
            {measure.section}
          </span>
        )}
        {span && (
          <div
            className="absolute border-t-[1.5px] border-gray-800"
            style={{
              left: bracketLeft,
              width: bracketRight - bracketLeft,
              top: top - 46,
              height: 12,
              borderLeftWidth: span.start ? 1.5 : 0,
              borderRightWidth: span.closed ? 1.5 : 0,
            }}
          >
            {span.start && <span className="absolute left-1 top-0 text-[11px] font-semibold leading-3">{measure.ending}.</span>}
          </div>
        )}
        {(measure.repeatEnd ?? 0) > 2 && (
          <span
            className="absolute text-xs font-semibold text-gray-700"
            style={{ left: right - 22, top: top + STAFF_HEIGHT + 2 }}
          >
            ×{measure.repeatEnd}
          </span>
        )}
      </div>
    );
  });
}

/** Each bar's lyrics under its staff; in the editor, clicking them opens the bar to change them. */
function Lyrics({
  bars,
  measures,
  staffTop,
  onOpen,
}: {
  bars: BarPlace[];
  measures: Measure[];
  staffTop: StaffTop;
  onOpen: ((bar: BarPlace) => void) | null;
}) {
  return bars.map((bar) => {
    const lyrics = measures[bar.index].lyrics;
    if (!lyrics) return null;
    const style = {
      left: bar.contentX - 4,
      top: staffTop(bar.line) + STAFF_HEIGHT + 8,
      width: bar.x + bar.width - bar.contentX - 2,
    };
    const className = 'absolute px-0.5 text-left text-[13px] leading-4 text-gray-800 line-clamp-2 break-words';
    return onOpen ? (
      <button
        key={measures[bar.index].id}
        onClick={() => onOpen(bar)}
        className={`${className} rounded hover:bg-blue-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
        style={style}
        title="Click to change this bar's lyrics"
      >
        {lyrics}
      </button>
    ) : (
      <span key={measures[bar.index].id} className={className} style={style}>
        {lyrics}
      </span>
    );
  });
}

/** Chord names over one bar: buttons to edit, or grey for a chord held over from the bar before. */
function ChordLabels({
  bar,
  staffTop,
  onEdit,
}: {
  bar: BarPlace;
  staffTop: StaffTop;
  /** Null for a sheet that can't be changed. */
  onEdit: ((chord: ChordEntry, x: number) => void) | null;
}) {
  const labels = bar.chords.map((c) => fitLabel(c.chord, c.room + (c.isLast ? 12 : -4), [15, 13, 12, 11], CHAR_WIDTH));
  const lift = staggered(labels);
  const top = staffTop(bar.line);

  return bar.chords.map(({ chord, x }, i) => {
    const style = {
      left: x - 4,
      top: top - 26 - (lift[i] ? 16 : 0),
      fontSize: labels[i].size,
    };
    if (chord.tie || !onEdit) {
      return (
        <span
          key={chord.id}
          className={`absolute px-1 leading-5 pointer-events-none ${chord.tie ? 'font-semibold text-gray-400' : 'font-bold'}`}
          style={style}
          title={chord.tie ? `${chord.name} continues from the bar before` : undefined}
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
function PlayHead({ bars, staffTop }: { bars: BarPlace[]; staffTop: StaffTop }) {
  const position = useAudioStore((s) => s.position);
  const bar = position ? bars[position.measureIndex] : undefined;
  const barRef = useRef<HTMLDivElement>(null);
  // Keep the bar being played on screen: scroll when it nears the edge.
  const line = bar?.line;
  useEffect(() => {
    const el = barRef.current;
    if (line === undefined || !el) return;
    const { top, bottom } = el.getBoundingClientRect();
    if (top < 60 || bottom > window.innerHeight - 40) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [line]);
  if (!position || !bar) return null;
  const top = staffTop(bar.line);
  const beatX = bar.contentX + Math.floor(position.beatInMeasure) * bar.beatWidth;
  return (
    <>
      <div
        ref={barRef}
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
