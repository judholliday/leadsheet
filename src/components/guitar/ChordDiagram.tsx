import { useMemo, type ReactNode } from 'react';
import { FretboardDiagram } from './FretboardDiagram';
import { DIAGRAM_SIZES, type DiagramSize } from './diagramSizes';
import { getVoicings, useVoicingStore } from '../../store/voicingStore';
import { useChordLibrary } from '../../hooks/useChordLibrary';

interface ChordDiagramProps {
  chordName: string;
  size?: DiagramSize;
  showTitle?: boolean;
  /** Show voicing arrows and allow clicking to edit the tab. */
  interactive?: boolean;
  /** Shown instead of the chord name (e.g. the real chord when this is a capo shape). */
  title?: ReactNode;
}

/**
 * Diagram for the voicing currently selected for a chord. Clicking the diagram
 * opens the tab editor on that shape; "+ tab" adds a new variation.
 */
export function ChordDiagram({
  chordName,
  size = 'medium',
  showTitle = true,
  interactive = true,
  title,
}: ChordDiagramProps) {
  const customForChord = useVoicingStore((s) => s.custom[chordName]);
  const selectedIndex = useVoicingStore((s) => s.selected[chordName] ?? 0);
  const select = useVoicingStore((s) => s.select);
  const openEditor = useVoicingStore((s) => s.openEditor);

  const libraryLoaded = useChordLibrary();
  const voicings = useMemo(
    () => getVoicings(chordName, customForChord ? { [chordName]: customForChord } : {}),
    // The library arriving changes the shapes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chordName, customForChord, libraryLoaded]
  );

  const index = selectedIndex < voicings.length ? selectedIndex : 0;
  const voicing = voicings[index];
  const { width, height } = DIAGRAM_SIZES[size];

  const editCurrent = () =>
    openEditor({
      chordName,
      initial: voicing?.position ?? null,
      customIndex: voicing?.customIndex ?? null,
    });
  const addNew = () =>
    openEditor({ chordName, initial: voicing?.position ?? null, customIndex: null });

  return (
    <div className="flex flex-col items-center">
      {showTitle && (
        <div className="font-bold text-sm mb-1 flex items-center gap-1">
          {title ?? chordName}
          {voicing?.customIndex != null && (
            <span className="text-[10px] font-normal px-1 rounded bg-amber-100 text-amber-800">
              custom
            </span>
          )}
        </div>
      )}

      {voicing ? (
        interactive ? (
          <button
            type="button"
            onClick={editCurrent}
            title="Click to edit the tab for this voicing"
            className="rounded hover:bg-blue-50 hover:ring-2 hover:ring-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <FretboardDiagram position={voicing.position} size={size} />
          </button>
        ) : (
          <FretboardDiagram position={voicing.position} size={size} />
        )
      ) : interactive ? (
        <button
          type="button"
          onClick={addNew}
          className="flex flex-col items-center justify-center gap-1 bg-gray-50 rounded border border-dashed border-gray-300 text-gray-500 hover:border-blue-400 hover:text-blue-600"
          style={{ width, height }}
        >
          <span className="text-xs">No diagram</span>
          <span className="text-xs font-medium">+ Add tab</span>
        </button>
      ) : (
        <div
          className="flex items-center justify-center bg-gray-100 rounded border border-gray-200"
          style={{ width, height }}
        >
          <span className="text-xs text-gray-500">No diagram</span>
        </div>
      )}

      {interactive && voicing && (
        <div className="flex items-center gap-1 -mt-1">
          {voicings.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => select(chordName, (index - 1 + voicings.length) % voicings.length)}
                className="text-xs px-1 py-0.5 bg-gray-200 rounded hover:bg-gray-300"
                aria-label="Previous voicing"
              >
                &lt;
              </button>
              <span className="text-xs text-gray-500">
                {index + 1}/{voicings.length}
              </span>
              <button
                type="button"
                onClick={() => select(chordName, (index + 1) % voicings.length)}
                className="text-xs px-1 py-0.5 bg-gray-200 rounded hover:bg-gray-300"
                aria-label="Next voicing"
              >
                &gt;
              </button>
            </>
          )}
          <button
            type="button"
            onClick={addNew}
            title="Add your own voicing for this chord"
            className="text-xs px-1.5 py-0.5 text-blue-700 bg-blue-50 rounded hover:bg-blue-100"
          >
            + tab
          </button>
        </div>
      )}
    </div>
  );
}
