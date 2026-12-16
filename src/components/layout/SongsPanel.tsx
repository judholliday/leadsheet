import { useEffect, useRef } from 'react';
import { sortedSongs, useSongStore, type Song } from '../../store/songStore';
import { emptyLeadSheet } from '../../store/leadSheetStore';

const button =
  'px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500';

function edited(time: number): string {
  const minutes = Math.round((Date.now() - time) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(time).toLocaleDateString();
}

const chordCount = (song: Song) =>
  song.sheet.measures.reduce((n, m) => n + m.chords.filter((c) => !c.tie).length, 0);

/** The songs kept in this browser: open, copy, delete, or start a new one. */
export function SongsPanel({ onClose }: { onClose: () => void }) {
  const songs = useSongStore((s) => s.songs);
  const currentId = useSongStore((s) => s.currentId);
  const { create, open, duplicate, remove } = useSongStore.getState();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center bg-black/30" onClick={onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Your songs"
        className="flex w-full sm:max-w-lg flex-col bg-white sm:rounded-lg shadow-xl sm:max-h-[80vh] outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-lg font-bold">Your songs</h2>
          <button onClick={onClose} className="text-2xl leading-none px-2 text-gray-500 hover:text-gray-800" aria-label="Close">
            ×
          </button>
        </div>
        <div className="px-4 py-3 border-b border-gray-100">
          <button
            onClick={() => {
              create(emptyLeadSheet());
              onClose();
            }}
            className="w-full px-3 py-2 text-sm font-semibold text-white bg-blue-600 rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            + New song
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto divide-y divide-gray-100">
          {sortedSongs(songs).map((song) => {
            const isOpen = song.id === currentId;
            return (
              <li key={song.id} className={`flex items-center gap-2 px-4 py-3 ${isOpen ? 'bg-blue-50' : ''}`}>
                <button
                  onClick={() => {
                    open(song.id);
                    onClose();
                  }}
                  className="flex-1 min-w-0 text-left rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <span className="block truncate font-semibold">{song.sheet.title || 'Untitled'}</span>
                  <span className="block text-xs text-gray-500">
                    {isOpen ? 'Open now · ' : ''}Key {song.sheet.keySignature} · {chordCount(song)} chords · edited{' '}
                    {edited(song.updatedAt)}
                  </span>
                </button>
                <button onClick={() => duplicate(song.id)} className={button} title="Make a copy">
                  Copy
                </button>
                <button
                  onClick={() => {
                    if (confirm(`Delete "${song.sheet.title || 'Untitled'}"? This can't be undone.`)) remove(song.id);
                  }}
                  className={`${button} text-red-600 border-red-200 hover:bg-red-50`}
                  title="Delete this song"
                >
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
        <p className="px-4 py-3 text-xs text-gray-500 border-t border-gray-100">
          Songs are kept in this browser. Use Save to keep a copy as a file, or Share to send one.
        </p>
      </div>
    </div>
  );
}
