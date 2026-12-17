import { useState } from 'react';
import { useLeadSheetStore } from '../../store/leadSheetStore';

/** "Lyrics" button: type or paste a whole song's words, one line per bar. */
export function LyricsButton({ className }: { className: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className={className} title="Type the words, one line per bar">
        ✎ Lyrics
      </button>
      {open && <LyricsDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function LyricsDialog({ onClose }: { onClose: () => void }) {
  const measures = useLeadSheetStore((s) => s.leadSheet.measures);
  const setAllLyrics = useLeadSheetStore((s) => s.setAllLyrics);
  const [text, setText] = useState(() => {
    const lines = measures.map((m) => m.lyrics ?? '');
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    return lines.join('\n');
  });
  const lines = text.split('\n');
  const used = lines.length - [...lines].reverse().findIndex((l) => l.trim());
  const lineCount = lines.some((l) => l.trim()) ? used : 0;
  const extra = Math.max(0, lineCount - measures.length);

  const save = () => {
    setAllLyrics(lines);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Lyrics"
        className="w-full sm:max-w-lg bg-white sm:rounded-lg rounded-t-lg shadow-xl p-4 flex flex-col gap-3"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <div>
          <h2 className="text-lg font-semibold">Lyrics</h2>
          <p className="text-sm text-gray-600">
            One line per bar, starting at bar 1. Leave a line empty for a bar with no words.
          </p>
        </div>
        <div className="flex gap-2 text-sm max-h-[55vh] overflow-y-auto">
          <ol className="shrink-0 w-20 pt-2 text-right text-gray-400 leading-6 font-mono text-xs select-none" aria-hidden="true">
            {lines.map((_, i) => (
              <li key={i} className="h-6 truncate" title={measures[i]?.chords.map((c) => c.name).join(' ')}>
                {measures[i]?.chords.filter((c) => !c.tie).map((c) => c.name).join(' ') || `bar ${i + 1}`}
              </li>
            ))}
          </ol>
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={Math.max(6, lines.length + 1)}
            wrap="off"
            placeholder={'Amazing grace\nhow sweet the sound\nthat saved a\nwretch like me'}
            className="flex-1 min-w-0 px-2 py-2 border border-gray-300 rounded leading-6 resize-none overflow-y-hidden focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Lyrics, one line per bar"
          />
        </div>
        {extra > 0 && (
          <p className="text-xs text-gray-600">
            {extra} more line{extra === 1 ? '' : 's'} than bars: {extra === 1 ? 'a bar' : `${extra} bars`} will be added.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1.5 text-sm border border-gray-300 rounded hover:bg-gray-50">
            Cancel
          </button>
          <button onClick={save} className="px-4 py-1.5 text-sm font-semibold text-white bg-blue-600 rounded hover:bg-blue-700">
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
