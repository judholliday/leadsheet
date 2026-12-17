import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useAudioStore } from '../../store/audioStore';
import { useVoiceStore } from '../../store/voiceStore';

/**
 * What stays at the top on a phone when the controls are folded away: the
 * title, Play, the mic and a way back to the controls. Pinned while scrolling.
 */
export function FoldedBar({ onUnfold }: { onUnfold: () => void }) {
  const title = useLeadSheetStore((s) => s.leadSheet.title);
  const hasChords = useLeadSheetStore((s) => s.leadSheet.measures.some((m) => m.chords.length > 0));
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const togglePlayback = useAudioStore((s) => s.togglePlayback);
  const { listening, feedback, toggle: toggleMic } = useVoiceStore();

  return (
    <div className="sticky top-0 z-30 bg-white border-b border-gray-200 shadow-sm px-3 py-2">
      <div className="flex items-center gap-2">
        <button
          onClick={() => togglePlayback?.()}
          disabled={!hasChords || !togglePlayback}
          className={`px-3 py-1.5 text-sm font-semibold rounded disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
            isPlaying ? 'bg-gray-800 text-white' : 'bg-green-600 text-white'
          }`}
        >
          {isPlaying ? '■ Stop' : '▶ Play'}
        </button>
        {toggleMic && (
          <button
            onClick={toggleMic}
            aria-pressed={listening}
            aria-label={listening ? 'Stop listening' : 'Start voice'}
            className={`size-9 shrink-0 rounded-full text-white focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              listening ? 'bg-red-500 animate-pulse' : 'bg-blue-600'
            }`}
          >
            <svg className="size-5 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
              />
            </svg>
          </button>
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-gray-800">{title}</span>
        <button
          onClick={onUnfold}
          className="shrink-0 px-2.5 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          aria-expanded={false}
        >
          Controls ▾
        </button>
      </div>
      {listening && feedback && (
        <div className={`mt-1 text-xs truncate ${feedback.ok ? 'text-green-700' : 'text-amber-700'}`} role="status">
          {feedback.text}
        </div>
      )}
    </div>
  );
}
