import { useState, useRef, useEffect } from 'react';
import { parseChordInput } from '../../lib/chordParser';
import type { ChordEntry } from '../../types';

interface ChordEditorProps {
  chord: ChordEntry;
  measureIndex: number;
  onUpdate: (measureIndex: number, chordId: string, updates: Partial<ChordEntry>) => void;
  onDelete: (measureIndex: number, chordId: string) => void;
  onClose: () => void;
  position: { x: number; y: number };
}

export function ChordEditor({ chord, measureIndex, onUpdate, onDelete, onClose, position }: ChordEditorProps) {
  const [input, setInput] = useState(`${chord.name} for ${chord.beats}`);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Focus input on mount
    inputRef.current?.focus();
    inputRef.current?.select();

    // Close on escape
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const parsed = parseChordInput(input.trim());
    if (parsed) {
      onUpdate(measureIndex, chord.id, {
        name: parsed.name,
        beats: parsed.beats,
      });
      onClose();
    }
  };

  const handleDelete = () => {
    onDelete(measureIndex, chord.id);
    onClose();
  };

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.chord-editor')) {
        onClose();
      }
    };
    setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 0);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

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
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g., Cmaj7 for 2"
          className="px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
        />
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
