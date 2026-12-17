import { useCallback, useEffect } from 'react';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { parseSpokenChords } from '../../lib/chordParser/spoken';
import { parseCommand } from '../../lib/chordParser/voiceCommands';
import { runVoiceCommand } from './runVoiceCommand';
import { useVoiceStore, type Feedback } from '../../store/voiceStore';

const HINT =
  'Say a chord and how long: "C for two beats", "G seven, one bar", "C then G then F". ' +
  'Or "undo", "delete that", "play", "stop", "tempo 90", "chorus", "transpose up". Say "help" for more.';

const describeBeats = (beats: number) => `${beats} beat${beats === 1 ? '' : 's'}`;

export function VoiceInput() {
  const addChords = useLeadSheetStore((s) => s.addChords);
  const setTranscript = useLeadSheetStore((s) => s.setTranscript);
  const feedback = useVoiceStore((s) => s.feedback);
  const setFeedback = (next: Feedback) => useVoiceStore.setState({ feedback: next });

  const handleResult = useCallback(
    (text: string, isFinal: boolean) => {
      setTranscript(text);

      if (!isFinal) return;

      // A command ("undo", "tempo 90", "key of G") is the whole phrase.
      const command = parseCommand(text);
      if (command) {
        setFeedback(runVoiceCommand(command));
        return;
      }

      const beatsPerBar = useLeadSheetStore.getState().leadSheet.timeSignature.beats;
      const { chords, unknown, errors } = parseSpokenChords(text, beatsPerBar);
      if (chords.length) {
        addChords(chords.map((c) => ({ name: c.name, beats: c.beats, voicingIndex: 0 })));
      }
      const added = chords.map((c) => `${c.name} (${describeBeats(c.beats)})`).join(', ');
      const problems = [...errors, ...(unknown.length ? [`didn't catch "${unknown.join(' ')}"`] : [])].join('; ');
      if (added) {
        setFeedback({ ok: !problems, text: `Added ${added}${problems ? `, but ${problems}` : ''}` });
      } else {
        setFeedback({ ok: false, text: `Heard "${text}" but found no chord. Try "C for two beats".` });
      }
    },
    [addChords, setTranscript]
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

  // Shared so the folded toolbar can show and work the mic.
  useEffect(() => {
    useVoiceStore.setState({ listening: isListening });
  }, [isListening]);
  useEffect(() => {
    if (!isSupported) return;
    useVoiceStore.setState({ toggle: toggleListening });
    return () => useVoiceStore.setState({ toggle: null });
  }, [isSupported, toggleListening]);

  if (!isSupported) {
    return (
      <div className="text-sm text-gray-500 italic">
        Voice input not supported in this browser. Use text input below.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-4 flex-wrap">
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
      {feedback && (
        <div className={`text-sm ${feedback.ok ? 'text-green-700' : 'text-amber-700'}`} role="status">
          {feedback.text}
        </div>
      )}
      {isListening && <div className="text-xs text-gray-500">{HINT}</div>}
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
