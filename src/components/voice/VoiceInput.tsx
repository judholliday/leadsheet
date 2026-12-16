import { useCallback } from 'react';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { parseChordInput, parseVoiceCommand } from '../../lib/chordParser';
import type { TimeSignature } from '../../types';

export function VoiceInput() {
  const addChords = useLeadSheetStore((s) => s.addChords);
  const setKeySignature = useLeadSheetStore((s) => s.setKeySignature);
  const setTimeSignature = useLeadSheetStore((s) => s.setTimeSignature);
  const setTranscript = useLeadSheetStore((s) => s.setTranscript);

  const handleResult = useCallback(
    (text: string, isFinal: boolean) => {
      setTranscript(text);

      if (!isFinal) return;

      // Try parsing as a voice command first
      const command = parseVoiceCommand(text);
      if (command) {
        if (command.type === 'key') {
          setKeySignature(command.value as string);
          return;
        }
        if (command.type === 'time') {
          setTimeSignature(command.value as TimeSignature);
          return;
        }
      }

      // Try parsing as a chord
      const parsed = parseChordInput(text);
      if (parsed) {
        addChords([{ name: parsed.name, beats: parsed.beats, voicingIndex: 0 }]);
      }
    },
    [addChords, setKeySignature, setTimeSignature, setTranscript]
  );

  const {
    isListening,
    isSupported,
    interimTranscript,
    toggleListening,
  } = useSpeechRecognition({
    onResult: handleResult,
    continuous: true,
  });

  if (!isSupported) {
    return (
      <div className="text-sm text-gray-500 italic">
        Voice input not supported in this browser. Use text input below.
      </div>
    );
  }

  return (
    <div className="flex items-center gap-4">
      <button
        onClick={toggleListening}
        className={`flex items-center gap-2 px-4 py-2 rounded-full font-medium transition-colors ${
          isListening
            ? 'bg-red-500 text-white hover:bg-red-600'
            : 'bg-blue-600 text-white hover:bg-blue-700'
        }`}
      >
        <MicIcon isActive={isListening} />
        {isListening ? 'Stop' : 'Start Voice'}
      </button>

      {isListening && (
        <div className="flex items-center gap-2">
          <div className="flex gap-1">
            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse delay-75" />
            <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse delay-150" />
          </div>
          <span className="text-sm text-gray-600">Listening...</span>
        </div>
      )}

      {interimTranscript && (
        <div className="text-sm text-gray-500 italic">
          "{interimTranscript}"
        </div>
      )}
    </div>
  );
}

function MicIcon({ isActive }: { isActive: boolean }) {
  return (
    <svg
      className={`w-5 h-5 ${isActive ? 'animate-pulse' : ''}`}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
      />
    </svg>
  );
}
