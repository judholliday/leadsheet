/**
 * The screens of the chord detection dialog. They only show things and report
 * clicks; the dialog keeps the state and does the work.
 */
import { useRef } from 'react';
import type { AnalysisResult } from '../../lib/audio/analysis';
import { keyLabel } from '../../lib/audio/analysis';
import { MAX_ANALYSIS_SECONDS } from '../../lib/audio/decode';
import { DEMO_SONGS } from '../../lib/audio/demoSongs';
import type { Measure } from '../../types';
import { TIME_SIGNATURES as METERS } from '../../lib/sheet/meters';

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'];

const button =
  'px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50';
const primary =
  'px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50';

function describeConfidence(c: number): string {
  if (c > 0.6) return 'confident';
  if (c > 0.25) return 'fairly sure';
  return 'not sure: check this';
}

/** Pick what to listen to: the microphone, a file or a demo. */
export function ChooseStep({
  demoId,
  onDemoChange,
  onRecord,
  onFile,
  onDemo,
}: {
  demoId: string;
  onDemoChange: (id: string) => void;
  onRecord: () => void;
  onFile: (file: File) => void;
  onDemo: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  return (
  <div className="flex flex-col gap-4">
    <p className="text-sm text-gray-600">
      The app listens for the beat, the time signature, the key and the chords, then shows you a draft to
      check by ear before it goes on your lead sheet. Audio stays on your computer. This is a first test
      version: it works best on clear guitar or piano, and you should expect to fix some chords.
    </p>

    <div className="border border-gray-200 rounded p-4">
      <h3 className="font-medium mb-1">Record with the microphone</h3>
      <p className="text-sm text-gray-600 mb-3">
        Play your guitar near the computer, or play the song from your phone or a speaker next to it.
        20 seconds to a couple of minutes works well.
      </p>
      <button onClick={onRecord} className={primary}>
        ● Start recording
      </button>
    </div>

    <div className="border border-gray-200 rounded p-4">
      <h3 className="font-medium mb-1">Use an audio file</h3>
      <p className="text-sm text-gray-600 mb-3">
        MP3, M4A, WAV, or a video from your phone. The first {MAX_ANALYSIS_SECONDS / 60} minutes are used.
      </p>
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
      <button onClick={() => fileInput.current?.click()} className={button}>
        Choose file…
      </button>
    </div>

    <div className="border border-gray-200 rounded p-4">
      <h3 className="font-medium mb-1">Try a demo</h3>
      <p className="text-sm text-gray-600 mb-3">
        No audio handy? The app plays a known progression to itself so you can see how detection and
        playback work.
      </p>
      <div className="flex gap-2 flex-wrap">
        <select
          value={demoId}
          onChange={(e) => onDemoChange(e.target.value)}
          className="border border-gray-300 rounded px-2 py-1 text-sm"
        >
          {DEMO_SONGS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
        <button onClick={onDemo} className={button}>
          Analyse demo
        </button>
      </div>
    </div>
  </div>
  );
}

/** Recording from the microphone: time, input level, stop or cancel. */
export function RecordingStep({
  elapsed,
  level,
  onStop,
  onCancel,
}: {
  elapsed: number;
  level: number;
  onStop: () => void;
  onCancel: () => void;
}) {
  return (
  <div className="flex flex-col items-center gap-4 py-6">
    <div className="text-3xl font-mono tabular-nums">
      {Math.floor(elapsed / 60)}:{String(Math.floor(elapsed % 60)).padStart(2, '0')}
    </div>
    <div className="w-64 h-3 bg-gray-200 rounded overflow-hidden" aria-label="Input level">
      <div
        className={`h-full ${level > 0.95 ? 'bg-red-500' : 'bg-green-500'}`}
        style={{ width: `${Math.round(level * 100)}%` }}
      />
    </div>
    <p className="text-sm text-gray-600">
      {elapsed < 15 ? 'Keep going: at least 15–20 seconds helps.' : 'Stop whenever you like.'}
    </p>
    <div className="flex gap-2">
      <button onClick={onStop} className={primary}>
        ■ Stop and analyse
      </button>
      <button
        onClick={onCancel}
        className={button}
      >
        Cancel
      </button>
    </div>
  </div>
  );
}

/** Reading or analysing audio, with progress. */
export function WorkingStep({ stage, fraction, onCancel }: { stage: string; fraction: number; onCancel: () => void }) {
  return (
  <div className="py-8 flex flex-col items-center gap-3">
    <p className="text-sm text-gray-700">{stage}…</p>
    <div className="w-64 h-2 bg-gray-200 rounded overflow-hidden">
      <div className="h-full bg-blue-500 transition-all" style={{ width: `${Math.round(fraction * 100)}%` }} />
    </div>
    <button onClick={onCancel} className={button}>
      Cancel
    </button>
  </div>
  );
}

export function ErrorStep({ message, onBack }: { message: string; onBack: () => void }) {
  return (
  <div className="py-4 flex flex-col gap-3">
    <p className="text-sm text-red-700">{message}</p>
    <div>
      <button onClick={onBack} className={button}>
        Back
      </button>
    </div>
  </div>
  );
}

/** The detected key, time signature, tempo and chords, to check and adjust before using them. */
export function ReviewStep({
  result,
  measures,
  sourceName,
  keySig,
  beatsPerBar,
  previewing,
  previewPos,
  hasWork,
  onKeyChange,
  onBeatsPerBarChange,
  onTempoChange,
  onPreview,
  onStartOver,
  onApply,
}: {
  result: AnalysisResult;
  measures: Measure[];
  sourceName: string | undefined;
  keySig: string;
  beatsPerBar: number;
  previewing: boolean;
  /** The bar being played in the preview. */
  previewPos: number | null;
  /** The sheet already has chords, which these would replace. */
  hasWork: boolean;
  onKeyChange: (key: string) => void;
  onBeatsPerBarChange: (beats: number) => void;
  onTempoChange: (factor: 2 | 0.5) => void;
  onPreview: (withRecording: boolean) => void;
  onStartOver: () => void;
  onApply: () => void;
}) {
  return (
  <div className="flex flex-col gap-4">
    <p className="text-sm text-gray-600">
      From <span className="font-medium">{sourceName}</span>. Listen with the recording to check the
      chords, fix anything below that sounds off, then put it on the lead sheet. You can click any chord
      there to change it afterwards.
    </p>

    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-gray-600">
          Key <span className="text-gray-400">({keyLabel(result.key)}, {describeConfidence(result.key.confidence)})</span>
        </span>
        <select value={keySig} onChange={(e) => onKeyChange(e.target.value)} className="border border-gray-300 rounded px-2 py-1">
          {KEYS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-gray-600">
          Time signature{' '}
          <span className="text-gray-400">
            ({beatsPerBar === result.meter.beatsPerBar ? describeConfidence(result.meter.confidence) : 'your choice'})
          </span>
        </span>
        <select
          value={beatsPerBar}
          onChange={(e) => onBeatsPerBarChange(Number(e.target.value))}
          className="border border-gray-300 rounded px-2 py-1"
        >
          {METERS.map((m) => (
            <option key={m.label} value={m.beats}>
              {m.label}
              {m.beats === result.meter.beatsPerBar ? ' (detected)' : ''}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1">
        <span className="text-gray-600">Tempo</span>
        <div className="flex items-center gap-1">
          <span className="font-medium w-16">{Math.round(result.tempo)} BPM</span>
          <button onClick={() => onTempoChange(0.5)} className={button} title="Detected tempo is twice too fast">
            ½×
          </button>
          <button onClick={() => onTempoChange(2)} className={button} title="Detected tempo is half too slow">
            2×
          </button>
        </div>
      </div>
    </div>

    <div className="border border-gray-200 rounded p-3 bg-gray-50">
      <div className="flex flex-wrap gap-y-2 font-mono text-sm">
        {measures.map((m, i) => (
          <div
            key={m.id}
            className={`px-2 border-l border-gray-400 min-w-[5rem] ${previewPos === i ? 'bg-yellow-200' : ''}`}
          >
            {m.chords.length ? m.chords.map((c) => c.name + (c.beats < beatsPerBar ? ` (${c.beats})` : '')).join('  ') : '—'}
          </div>
        ))}
      </div>
      <p className="text-xs text-gray-500 mt-2">
        {measures.length} bars. A number in brackets is how many beats that chord lasts.
      </p>
    </div>

    <div className="flex flex-wrap gap-2 items-center">
      <button onClick={() => onPreview(true)} className={button}>
        {previewing ? '■ Stop' : '▶ Listen with recording'}
      </button>
      {!previewing && (
        <button onClick={() => onPreview(false)} className={button}>
          ▶ Chords only
        </button>
      )}
      <div className="flex-1" />
      <button onClick={onStartOver} className={button}>
        Start over
      </button>
      <button
        onClick={onApply}
        className={primary}
        title={hasWork ? 'Your current chords will be replaced' : undefined}
      >
        {hasWork ? 'Replace my sheet with these chords' : 'Use these chords'}
      </button>
    </div>
  </div>
  );
}
