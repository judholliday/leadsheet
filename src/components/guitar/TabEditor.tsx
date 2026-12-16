import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { FretboardDiagram } from './FretboardDiagram';
import { getVoicings, useVoicingStore, type TabEditorTarget } from '../../store/voicingStore';
import {
  absoluteFretsToPosition,
  computeBaseFret,
  formatFingers,
  formatTab,
  parseFingers,
  parseTab,
  positionToAbsoluteFrets,
  samePosition,
  MAX_FRET,
  STRING_COUNT,
  type AbsoluteFrets,
} from '../../lib/guitar/tab';

const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];
const VISIBLE_FRETS = 5;
const FRET_MARKERS = new Set([3, 5, 7, 9, 12, 15, 17, 19, 21, 24]);

/** Modal for typing or clicking in a guitar tab for one chord. Rendered once in App. */
export function TabEditor() {
  const target = useVoicingStore((s) => s.editor);
  if (!target) return null;
  // Remount per target so the form starts from the right shape
  return <TabEditorDialog key={`${target.chordName}:${target.customIndex}`} target={target} />;
}

function TabEditorDialog({ target }: { target: TabEditorTarget }) {
  const { chordName, initial, customIndex } = target;
  const custom = useVoicingStore((s) => s.custom);
  const { addCustom, updateCustom, removeCustom, select, closeEditor } = useVoicingStore(
    useShallow((s) => ({
      addCustom: s.addCustom,
      updateCustom: s.updateCustom,
      removeCustom: s.removeCustom,
      select: s.select,
      closeEditor: s.closeEditor,
    }))
  );

  const initialFrets: AbsoluteFrets = initial
    ? positionToAbsoluteFrets(initial)
    : [-1, -1, -1, -1, -1, -1];

  const [frets, setFrets] = useState<AbsoluteFrets>(initialFrets);
  const [tabText, setTabText] = useState(initial ? formatTab(initialFrets) : '');
  const [fingerText, setFingerText] = useState(initial ? formatFingers(initial.fingers) : '');
  const [textError, setTextError] = useState<string | null>(null);
  const [startFret, setStartFret] = useState(() => computeBaseFret(initialFrets));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeEditor();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [closeEditor]);

  // Validate the shape as a whole (span, at least one string) via the tab parser
  const shapeCheck = useMemo(() => parseTab(formatTab(frets)), [frets]);
  const fingerCheck = useMemo(() => parseFingers(fingerText), [fingerText]);
  const error = textError ?? (shapeCheck.ok ? null : shapeCheck.error) ?? (fingerCheck.ok ? null : fingerCheck.error);

  const position = useMemo(
    () => (shapeCheck.ok ? absoluteFretsToPosition(frets, fingerCheck.ok ? fingerCheck.fingers : undefined) : null),
    [shapeCheck, frets, fingerCheck]
  );

  const voicings = useMemo(() => getVoicings(chordName, custom), [chordName, custom]);
  const duplicateIndex = position
    ? voicings.findIndex(
        (v) => samePosition(v.position, position) && !(customIndex != null && v.customIndex === customIndex)
      )
    : -1;

  // A finger number only makes sense for the fret it was entered for, so
  // drop it from any string whose fret changes.
  const applyFrets = (next: AbsoluteFrets) => {
    const fingers = parseFingers(fingerText);
    if (fingers.ok && fingers.fingers.some((f, i) => f && next[i] !== frets[i])) {
      setFingerText(formatFingers(fingers.fingers.map((f, i) => (next[i] === frets[i] ? f : 0))));
    }
    setFrets(next);
  };

  const updateFrets = (next: AbsoluteFrets) => {
    applyFrets(next);
    setTabText(formatTab(next));
    setTextError(null);
  };

  const onTabTextChange = (value: string) => {
    setTabText(value);
    const parsed = parseTab(value);
    if (parsed.ok) {
      applyFrets(parsed.frets);
      setTextError(null);
      // Scroll the fretboard so the new shape is visible
      const base = computeBaseFret(parsed.frets);
      const top = Math.max(0, ...parsed.frets);
      if (base < startFret || top >= startFret + VISIBLE_FRETS) setStartFret(base);
    } else {
      setTextError(value.trim() ? parsed.error : null);
    }
  };

  const clickFret = (stringIdx: number, fret: number) => {
    const next = [...frets];
    next[stringIdx] = next[stringIdx] === fret ? 0 : fret;
    updateFrets(next);
  };

  const toggleOpenMuted = (stringIdx: number) => {
    const next = [...frets];
    next[stringIdx] = next[stringIdx] === -1 ? 0 : -1;
    updateFrets(next);
  };

  const canSave = position !== null && !error;

  const saveNew = () => {
    if (!position || error) return;
    if (duplicateIndex >= 0) {
      select(chordName, duplicateIndex);
    } else {
      addCustom(chordName, position);
    }
    closeEditor();
  };

  const saveChanges = () => {
    if (!position || error || customIndex == null) return;
    updateCustom(chordName, customIndex, position);
    closeEditor();
  };

  const remove = () => {
    if (customIndex == null) return;
    removeCustom(chordName, customIndex);
    closeEditor();
  };

  const primary = customIndex != null ? saveChanges : saveNew;
  const fretRows = Array.from({ length: VISIBLE_FRETS }, (_, i) => startFret + i);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeEditor();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tab-editor-title"
        className="bg-white rounded-lg shadow-xl w-full max-w-xl p-5"
      >
        <div className="flex items-baseline justify-between mb-4">
          <h2 id="tab-editor-title" className="text-lg font-bold">
            {customIndex != null ? 'Edit voicing' : 'New voicing'} for {chordName}
          </h2>
          <button
            type="button"
            onClick={closeEditor}
            className="text-gray-400 hover:text-gray-700 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {initial && customIndex == null && (
          <p className="text-xs text-gray-500 -mt-2 mb-3">
            Starting from the voicing shown. Saving adds your version as a new variation; the original stays in
            the list.
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            primary();
          }}
          className="flex gap-5"
        >
          {/* Lets Enter in either text field save */}
          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true" />
          {/* Left: inputs and clickable fretboard */}
          <div className="flex-1 flex flex-col gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-gray-600">Tab (low E → high e)</span>
              <input
                autoFocus
                value={tabText}
                onChange={(e) => onTabTextChange(e.target.value)}
                placeholder="e.g. x32010 or 8 10 10 9 8 8"
                className="px-2 py-1.5 border border-gray-300 rounded font-mono text-base tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                spellCheck={false}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-medium text-gray-600">Fingers (optional, 1-4, 0 = none)</span>
              <input
                value={fingerText}
                onChange={(e) => setFingerText(e.target.value)}
                placeholder="e.g. 032010"
                className="px-2 py-1 border border-gray-300 rounded font-mono text-sm tracking-widest focus:outline-none focus:ring-2 focus:ring-blue-500"
                spellCheck={false}
              />
            </label>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-gray-600">Or click the fretboard</span>
                <div className="flex items-center gap-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setStartFret((f) => Math.max(1, f - 1))}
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
                    onClick={() => setStartFret((f) => Math.min(MAX_FRET - VISIBLE_FRETS + 1, f + 1))}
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
                    onClick={() => toggleOpenMuted(s)}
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
                  <FretRow key={fret} fret={fret} frets={frets} onClick={clickFret} isNut={fret === 1} />
                ))}
              </div>
            </div>
          </div>

          {/* Right: preview and actions */}
          <div className="w-40 flex flex-col items-center gap-2">
            <div className="font-bold text-sm">{chordName}</div>
            {position ? (
              <FretboardDiagram position={position} size="large" />
            ) : (
              <div
                className="flex items-center justify-center bg-gray-50 rounded border border-dashed border-gray-300 text-xs text-gray-400 text-center p-2"
                style={{ width: 160, height: 200 }}
              >
                Enter a tab to see the diagram
              </div>
            )}
          </div>
        </form>

        <div className="min-h-5 mt-3 text-sm">
          {error ? (
            <span className="text-red-600">{error}</span>
          ) : duplicateIndex >= 0 ? (
            <span className="text-gray-500">
              This shape is already voicing {duplicateIndex + 1} of {voicings.length}
              {customIndex == null && '; saving will select it'}.
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 mt-3">
          {customIndex != null && (
            <button
              type="button"
              onClick={remove}
              className="px-3 py-1.5 text-sm text-red-600 border border-red-300 rounded hover:bg-red-50"
            >
              Delete voicing
            </button>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={closeEditor}
            className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50"
          >
            Cancel
          </button>
          {customIndex != null && (
            <button
              type="button"
              onClick={saveNew}
              disabled={!canSave}
              className="px-3 py-1.5 text-sm border border-blue-600 text-blue-700 rounded hover:bg-blue-50 disabled:opacity-50"
            >
              Save as new
            </button>
          )}
          <button
            type="button"
            onClick={primary}
            disabled={!canSave}
            className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
          >
            {customIndex != null ? 'Save changes' : 'Add voicing'}
          </button>
        </div>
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
