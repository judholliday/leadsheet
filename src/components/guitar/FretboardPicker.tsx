import { MAX_FRET, STRING_COUNT, type AbsoluteFrets } from '../../lib/guitar/tab';

const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
const FRET_MARKERS = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);
/** How many frets the picker shows at once. */
export const VISIBLE_FRETS = 5;

/** A clickable fretboard for entering a chord shape, scrollable up and down the neck. */
export function FretboardPicker({
  frets,
  startFret,
  onStartFretChange,
  onFretClick,
  onToggleOpenMuted,
}: {
  frets: AbsoluteFrets;
  /** The lowest fret shown. */
  startFret: number;
  onStartFretChange: (fret: number) => void;
  onFretClick: (stringIdx: number, fret: number) => void;
  onToggleOpenMuted: (stringIdx: number) => void;
}) {
  const fretRows = Array.from({ length: VISIBLE_FRETS }, (_, i) => startFret + i);
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-medium text-gray-600">Or click the fretboard</span>
        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            onClick={() => onStartFretChange(Math.max(1, startFret - 1))}
            disabled={startFret <= 1}
            className="px-1.5 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-40"
            aria-label="Show lower frets"
          >
            ▲
          </button>
          <span className="text-gray-500 w-14 text-center">
            fr {startFret}–{startFret + VISIBLE_FRETS - 1}
          </span>
          <button
            type="button"
            onClick={() => onStartFretChange(Math.min(MAX_FRET - VISIBLE_FRETS + 1, startFret + 1))}
            disabled={startFret >= MAX_FRET - VISIBLE_FRETS + 1}
            className="px-1.5 bg-gray-100 rounded hover:bg-gray-200 disabled:opacity-40"
            aria-label="Show higher frets"
          >
            ▼
          </button>
        </div>
      </div>

      <div className="inline-grid grid-cols-[2rem_repeat(6,2rem)] select-none">
        {/* String names */}
        <div />
        {STRING_NAMES.map((name, i) => (
          <div key={`name-${i}`} className="text-center text-xs text-gray-500">
            {name}
          </div>
        ))}

        {/* Open / muted toggles */}
        <div />
        {Array.from({ length: STRING_COUNT }, (_, s) => (
          <button
            key={`om-${s}`}
            type="button"
            onClick={() => onToggleOpenMuted(s)}
            title={frets[s] === -1 ? 'Muted — click to play open' : 'Click to mute'}
            className={`h-7 text-sm font-mono rounded hover:bg-gray-100 ${
              frets[s] === -1 ? 'text-red-600' : 'text-gray-900'
            }`}
          >
            {frets[s] === -1 ? '×' : frets[s] === 0 ? '○' : ''}
          </button>
        ))}

        {/* Fret rows */}
        {fretRows.map((fret) => (
          <FretRow key={fret} fret={fret} frets={frets} onClick={onFretClick} isNut={fret === 1} />
        ))}
      </div>
    </div>
  );
}

function FretRow({
  fret,
  frets,
  onClick,
  isNut,
}: {
  fret: number;
  frets: AbsoluteFrets;
  onClick: (stringIdx: number, fret: number) => void;
  isNut: boolean;
}) {
  return (
    <>
      <div className="h-8 pr-1 flex items-center justify-end text-xs text-gray-400">
        {FRET_MARKERS.has(fret) ? <b className="text-gray-600">{fret}</b> : fret}
      </div>
      {Array.from({ length: STRING_COUNT }, (_, s) => {
        const active = frets[s] === fret;
        return (
          <button
            key={s}
            type="button"
            onClick={() => onClick(s, fret)}
            aria-label={`${STRING_NAMES[s]} string, fret ${fret}`}
            aria-pressed={active}
            className={`relative h-8 border-b border-gray-400 ${isNut ? 'border-t-4 border-t-gray-800' : ''} group`}
          >
            {/* string line */}
            <span className="absolute inset-y-0 left-1/2 w-px bg-gray-500" />
            <span
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full ${
                active ? 'bg-gray-900' : 'bg-transparent group-hover:bg-blue-200'
              }`}
            />
          </button>
        );
      })}
    </>
  );
}
