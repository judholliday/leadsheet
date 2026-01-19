import { useState, useRef, useEffect } from 'react';
import { parseChordInput } from '../../lib/chordParser';
import type { ChordEntry } from '../../types';

interface AddChordDialogProps {
  measureIndex: number;
  onAdd: (measureIndex: number, chord: Omit<ChordEntry, 'id'>) => void;
  onClose: () => void;
  position: { x: number; y: number };
}

export function AddChordDialog({ measureIndex, onAdd, onClose, position }: AddChordDialogProps) {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Focus input on mount
    inputRef.current?.focus();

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
      onAdd(measureIndex, {
        name: parsed.name,
        beats: parsed.beats,
        voicingIndex: 0,
      });
      onClose();
    }
  };

  // Close when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.add-chord-dialog')) {
        onClose();
      }
    };
    setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 0);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  return (
    <div
      className="add-chord-dialog absolute z-50 bg-white border-2 border-green-500 rounded-lg shadow-lg p-3"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        minWidth: '250px',
      }}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <label className="text-xs font-semibold text-gray-600">
          Add chord to measure {measureIndex + 1}:
        </label>
        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g., Cmaj7 for 2, C 4, Gb 2"
          className="px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-green-500 text-sm"
        />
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
    </div>
  );
}
