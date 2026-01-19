import { useState } from 'react';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { parseChordInput } from '../../lib/chordParser';

export function ChordInput() {
  const [input, setInput] = useState('');
  const { addChord, leadSheet } = useLeadSheetStore();
  const maxBeats = leadSheet.timeSignature.beats;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    const parsed = parseChordInput(input.trim());
    if (parsed) {
      addChord({
        name: parsed.name,
        beats: Math.min(parsed.beats, maxBeats),
        voicingIndex: 0,
      });
      setInput('');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Enter chord (e.g., Cmaj7 for 2, C 4, Gb 2)"
        className="flex-1 px-3 py-2 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <button
        type="submit"
        className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        Add
      </button>
    </form>
  );
}
