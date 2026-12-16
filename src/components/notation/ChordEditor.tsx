import { useState, useRef, useEffect } from 'react';
import { parseChordEntry } from '../../lib/chordParser';
import { useDismiss } from '../../hooks/useDismiss';
import type { ChordEntry } from '../../types';

interface ChordEditorProps {
  chord: ChordEntry;
  measureIndex: number;
  onUpdate: (measureIndex: number, chordId: string, updates: Partial<ChordEntry>) => void;
  onDelete: (measureIndex: number, chordId: string) => void;
  onClose: () => void;
  position: { x: number; y: number };
  /** The chord's full length, including the part continued into later bars. */
  fullBeats: number;
}

export function ChordEditor({ chord, measureIndex, onUpdate, onDelete, onClose, position, fullBeats }: ChordEditorProps) {
  const [input, setInput] = useState(`${chord.name} for ${fullBeats}`);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  useDismiss('.chord-editor', onClose);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const result = parseChordEntry(input);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    onUpdate(measureIndex, chord.id, { name: result.chord.name, beats: result.chord.beats });
    onClose();
  };

  const handleDelete = () => {
    onDelete(measureIndex, chord.id);
    onClose();
  };

  return (
    <div
      className="chord-editor absolute z-50 bg-white border-2 border-blue-500 rounded-lg shadow-lg p-3"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        minWidth: '250px',
      }}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError(null);
          }}
          placeholder="e.g. Cmaj7 for 2"
          className="px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
        />
        {error && (
          <p role="alert" className="text-xs text-red-600">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-sm"
          >
            Update
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 text-sm"
          >
            Delete
          </button>
        </div>
      </form>
    </div>
  );
}
