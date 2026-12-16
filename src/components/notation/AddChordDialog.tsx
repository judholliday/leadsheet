import { useState, useRef, useEffect } from 'react';
import { parseChordEntry } from '../../lib/chordParser';
import { useDismiss } from '../../hooks/useDismiss';
import type { ChordEntry } from '../../types';

interface AddChordDialogProps {
  measureIndex: number;
  onAdd: (measureIndex: number, chord: Omit<ChordEntry, 'id'>) => void;
  onClose: () => void;
  position: { x: number; y: number };
  /** Empty beats left in the bar. */
  freeBeats: number;
  /** More controls for the bar, shown under the chord entry. */
  children?: React.ReactNode;
}

export function AddChordDialog({ measureIndex, onAdd, onClose, position, freeBeats, children }: AddChordDialogProps) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useDismiss('.add-chord-dialog', onClose);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const result = parseChordEntry(input);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    onAdd(measureIndex, { name: result.chord.name, beats: result.chord.beats, voicingIndex: 0 });
    onClose();
  };

  return (
    <div
      className="add-chord-dialog absolute z-50 bg-white border-2 border-green-500 rounded-lg shadow-lg p-3"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        minWidth: '250px',
      }}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-2 mb-2">
        <label className="text-xs font-semibold text-gray-600">
          Add chord to bar {measureIndex + 1}:
        </label>
        <p className="text-xs text-gray-500 -mt-1">
          {freeBeats > 0
            ? `${freeBeats} empty beat${freeBeats === 1 ? '' : 's'} here. A longer chord moves later chords along.`
            : 'This bar is full: the chord goes after it and later chords move along.'}
        </p>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError(null);
          }}
          placeholder="e.g. Cmaj7 for 2, C 4, Gb 2"
          className="px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
        />
        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 text-sm"
          >
            Add
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-gray-300 text-gray-700 rounded hover:bg-gray-400 text-sm"
          >
            Cancel
          </button>
        </div>
      </form>
      {children}
    </div>
  );
}
