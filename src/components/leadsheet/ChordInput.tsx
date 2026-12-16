import { useId, useState } from 'react';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { parseChordList } from '../../lib/chordParser';

export function ChordInput() {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const addChords = useLeadSheetStore((s) => s.addChords);
  const errorId = useId();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const result = parseChordList(input);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    addChords(result.chords.map((c) => ({ name: c.name, beats: c.beats, voicingIndex: 0 })));
    setInput('');
    setError(null);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            if (error) setError(null);
          }}
          placeholder="Add chords: C, Am7 for 2, F 2, G 2 (beats default to 4)"
          aria-label="Chords to add"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`flex-1 px-3 py-2 border rounded focus:outline-none focus:ring-2 ${
            error ? 'border-red-400 focus:ring-red-400' : 'border-gray-300 focus:ring-blue-500'
          }`}
        />
        <button
          type="submit"
          className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Add
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}
