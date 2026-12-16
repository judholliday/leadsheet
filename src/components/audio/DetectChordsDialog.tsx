import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { LeadSheet } from '../../types';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useAudioStore } from '../../store/audioStore';
import { ANALYSIS_SAMPLE_RATE, changeTempo, keyLabel } from '../../lib/audio/analysis';
import type { AnalysisResult } from '../../lib/audio/analysis';
import { buildMeasures } from '../../lib/audio/toLeadSheet';
import { decodeAudio, samplesToBuffer, startRecording, toAnalysisSamples, MAX_ANALYSIS_SECONDS } from '../../lib/audio/decode';
import type { Recording } from '../../lib/audio/decode';
import { runAnalysis } from '../../lib/audio/runAnalysis';
import { DEMO_SONGS } from '../../lib/audio/demoSongs';
import { buildSchedule } from '../../lib/audio/schedule';
import { renderSchedule } from '../../lib/audio/guitarSynth';
import { player } from '../../lib/audio/player';
import { useVoicingStore } from '../../store/voicingStore';

const KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const METERS = [
  { beats: 4, noteValue: 4, label: '4/4' },
  { beats: 3, noteValue: 4, label: '3/4' },
  { beats: 2, noteValue: 4, label: '2/4' },
  { beats: 6, noteValue: 8, label: '6/8' },
];
const MAX_RECORD_SECONDS = 5 * 60;

type Step =
  | { kind: 'choose' }
  | { kind: 'recording'; startedAt: number }
  | { kind: 'working'; fraction: number; stage: string }
  | { kind: 'review' }
  | { kind: 'error'; message: string };

interface Source {
  name: string;
  buffer: AudioBuffer;
}

interface Props {
  onClose: () => void;
}

const button =
  'px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50';
const primary =
  'px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50';

function describeConfidence(c: number): string {
  if (c > 0.6) return 'confident';
  if (c > 0.25) return 'fairly sure';
  return 'not sure: check this';
}

export function DetectChordsDialog({ onClose }: Props) {
  const { selected: voicingState, custom: customVoicings } = useVoicingStore(
    useShallow((s) => ({
      selected: s.selected,
      custom: s.custom,
    }))
  );
  const [step, setStep] = useState<Step>({ kind: 'choose' });
  const [source, setSource] = useState<Source | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [keySig, setKeySig] = useState('C');
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [demoId, setDemoId] = useState(DEMO_SONGS[0].id);
  const [previewing, setPreviewing] = useState(false);
  const [previewPos, setPreviewPos] = useState<number | null>(null);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const recordingRef = useRef<Recording | null>(null);
  const analysisRef = useRef<AbortController | null>(null);
  const previewingRef = useRef(false);
  useEffect(() => {
    previewingRef.current = previewing;
  }, [previewing]);
  const fileInput = useRef<HTMLInputElement>(null);

  const { leadSheet, loadLeadSheet } = useLeadSheetStore(
    useShallow((s) => ({
      leadSheet: s.leadSheet,
      loadLeadSheet: s.loadLeadSheet,
    }))
  );
  const setSourceRecording = useAudioStore((s) => s.setSource);

  // Stop the preview, the mic and any analysis if the dialog closes mid-way.
  // (Playback of the main sheet started before opening the dialog keeps going.)
  useEffect(
    () => () => {
      if (previewingRef.current) player.stop();
      recordingRef.current?.cancel();
      analysisRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && step.kind !== 'recording') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, step.kind]);

  const analyze = useCallback(async (name: string, buffer: AudioBuffer, samples?: Float32Array) => {
    setStep({ kind: 'working', fraction: 0, stage: 'Preparing audio' });
    analysisRef.current?.abort();
    const controller = new AbortController();
    analysisRef.current = controller;
    try {
      const mono = samples ?? (await toAnalysisSamples(buffer));
      const res = await runAnalysis(
        mono,
        ANALYSIS_SAMPLE_RATE,
        (fraction, stage) => setStep({ kind: 'working', fraction, stage }),
        controller.signal
      );
      if (res.beatTimes.length < 8) {
        throw new Error(
          "Couldn't find a steady beat. Try a longer recording (at least 15–20 seconds) with the music clearly audible."
        );
      }
      setSource({ name, buffer });
      setResult(res);
      setKeySig(res.key.signature);
      setBeatsPerBar(res.meter.beatsPerBar);
      setStep({ kind: 'review' });
    } catch (err) {
      if (controller.signal.aborted) return; // closed or started over
      setStep({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    } finally {
      if (analysisRef.current === controller) analysisRef.current = null;
    }
  }, []);

  const handleFile = async (file: File) => {
    setStep({ kind: 'working', fraction: 0, stage: 'Reading file' });
    try {
      const buffer = await decodeAudio(file);
      await analyze(file.name.replace(/\.[^.]+$/, ''), buffer);
    } catch (err) {
      setStep({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleDemo = async () => {
    const demo = DEMO_SONGS.find((d) => d.id === demoId)!;
    setStep({ kind: 'working', fraction: 0, stage: 'Making demo audio' });
    // Let the progress message paint before the synth runs.
    await new Promise((r) => setTimeout(r, 30));
    const schedule = buildSchedule(demo.sheet, { tempo: demo.tempo, bass: true });
    const audio = renderSchedule(schedule, ANALYSIS_SAMPLE_RATE);
    // Half a second of lead-in, like a real recording.
    const samples = new Float32Array(audio.length + ANALYSIS_SAMPLE_RATE / 2);
    samples.set(audio, ANALYSIS_SAMPLE_RATE / 2);
    await analyze(demo.sheet.title, samplesToBuffer(samples, ANALYSIS_SAMPLE_RATE), samples);
  };

  const handleStartRecording = async () => {
    try {
      recordingRef.current = await startRecording();
      setStep({ kind: 'recording', startedAt: performance.now() });
    } catch (err) {
      setStep({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  };

  const handleStopRecording = useCallback(async () => {
    const rec = recordingRef.current;
    if (!rec) return;
    recordingRef.current = null;
    setStep({ kind: 'working', fraction: 0, stage: 'Finishing recording' });
    try {
      const blob = await rec.stop();
      const buffer = await decodeAudio(blob);
      await analyze(`Recording ${new Date().toLocaleTimeString()}`, buffer);
    } catch (err) {
      setStep({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
    }
  }, [analyze]);

  // Recording meter + timer + time limit.
  useEffect(() => {
    if (step.kind !== 'recording') return;
    let raf = 0;
    const tick = () => {
      const rec = recordingRef.current;
      if (!rec) return;
      setLevel(rec.level());
      const secs = (performance.now() - step.startedAt) / 1000;
      setElapsed(secs);
      if (secs >= MAX_RECORD_SECONDS) {
        handleStopRecording();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, handleStopRecording]);

  const detected = useMemo(
    () => (result ? buildMeasures(result, keySig, beatsPerBar) : null),
    [result, keySig, beatsPerBar]
  );

  const meter = METERS.find((m) => m.beats === beatsPerBar) ?? METERS[0];

  const draftSheet = useMemo<LeadSheet | null>(() => {
    if (!detected || !result) return null;
    return {
      title: source?.name ?? 'Detected chords',
      keySignature: keySig,
      timeSignature: { beats: meter.beats, noteValue: meter.noteValue },
      tempo: Math.round(result.tempo),
      measures: detected.measures,
    };
  }, [detected, result, source, keySig, meter]);

  const togglePreview = async (withRecording: boolean) => {
    if (previewing) {
      player.stop();
      return;
    }
    if (!draftSheet || !detected || !source) return;
    setPreviewing(true);
    await player.play(draftSheet, {
      tempo: draftSheet.tempo ?? 100,
      voicingState,
      customVoicings,
      original: withRecording ? { buffer: source.buffer, beatTimes: detected.sheetBeatTimes, volume: 0.9 } : undefined,
      onPosition: (pos) => {
        setPreviewPos(pos ? pos.measureIndex : null);
        if (!pos) setPreviewing(false);
      },
    });
  };

  const changeTempoBy = (factor: 2 | 0.5) => {
    if (!result) return;
    player.stop();
    const next = changeTempo(result, factor);
    setResult(next);
    setBeatsPerBar(next.meter.beatsPerBar);
  };

  const apply = () => {
    if (!draftSheet || !detected || !source) return;
    player.stop();
    loadLeadSheet(draftSheet);
    setSourceRecording({
      name: source.name,
      buffer: source.buffer,
      beatTimes: detected.sheetBeatTimes,
      beatsPerBar: meter.beats,
    });
    onClose();
  };

  const hasWork = leadSheet.measures.some((m) => m.chords.length > 0);

  const reset = () => {
    analysisRef.current?.abort();
    player.stop();
    setResult(null);
    setSource(null);
    setStep({ kind: 'choose' });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-auto">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Detect chords from audio</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-800 text-xl leading-none" aria-label="Close">
            ×
          </button>
        </div>

        <div className="p-5">
          {step.kind === 'choose' && (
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
                <button onClick={handleStartRecording} className={primary}>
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
                    if (f) handleFile(f);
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
                    onChange={(e) => setDemoId(e.target.value)}
                    className="border border-gray-300 rounded px-2 py-1 text-sm"
                  >
                    {DEMO_SONGS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                  <button onClick={handleDemo} className={button}>
                    Analyse demo
                  </button>
                </div>
              </div>
            </div>
          )}

          {step.kind === 'recording' && (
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
                <button onClick={handleStopRecording} className={primary}>
                  ■ Stop and analyse
                </button>
                <button
                  onClick={() => {
                    recordingRef.current?.cancel();
                    recordingRef.current = null;
                    setStep({ kind: 'choose' });
                  }}
                  className={button}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {step.kind === 'working' && (
            <div className="py-8 flex flex-col items-center gap-3">
              <p className="text-sm text-gray-700">{step.stage}…</p>
              <div className="w-64 h-2 bg-gray-200 rounded overflow-hidden">
                <div className="h-full bg-blue-500 transition-all" style={{ width: `${Math.round(step.fraction * 100)}%` }} />
              </div>
              <button onClick={reset} className={button}>
                Cancel
              </button>
            </div>
          )}

          {step.kind === 'error' && (
            <div className="py-4 flex flex-col gap-3">
              <p className="text-sm text-red-700">{step.message}</p>
              <div>
                <button onClick={reset} className={button}>
                  Back
                </button>
              </div>
            </div>
          )}

          {step.kind === 'review' && result && detected && draftSheet && (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-gray-600">
                From <span className="font-medium">{source?.name}</span>. Listen with the recording to check the
                chords, fix anything below that sounds off, then put it on the lead sheet. You can click any chord
                there to change it afterwards.
              </p>

              <div className="grid grid-cols-3 gap-3 text-sm">
                <label className="flex flex-col gap-1">
                  <span className="text-gray-600">
                    Key <span className="text-gray-400">({keyLabel(result.key)}, {describeConfidence(result.key.confidence)})</span>
                  </span>
                  <select value={keySig} onChange={(e) => setKeySig(e.target.value)} className="border border-gray-300 rounded px-2 py-1">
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
                    onChange={(e) => {
                      player.stop();
                      setBeatsPerBar(Number(e.target.value));
                    }}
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
                    <button onClick={() => changeTempoBy(0.5)} className={button} title="Detected tempo is twice too fast">
                      ½×
                    </button>
                    <button onClick={() => changeTempoBy(2)} className={button} title="Detected tempo is half too slow">
                      2×
                    </button>
                  </div>
                </div>
              </div>

              <div className="border border-gray-200 rounded p-3 bg-gray-50">
                <div className="flex flex-wrap gap-y-2 font-mono text-sm">
                  {detected.measures.map((m, i) => (
                    <div
                      key={m.id}
                      className={`px-2 border-l border-gray-400 min-w-[5rem] ${previewPos === i ? 'bg-yellow-200' : ''}`}
                    >
                      {m.chords.length ? m.chords.map((c) => c.name + (c.beats < beatsPerBar ? ` (${c.beats})` : '')).join('  ') : '—'}
                    </div>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                  {detected.measures.length} bars. A number in brackets is how many beats that chord lasts.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 items-center">
                <button onClick={() => togglePreview(true)} className={button}>
                  {previewing ? '■ Stop' : '▶ Listen with recording'}
                </button>
                {!previewing && (
                  <button onClick={() => togglePreview(false)} className={button}>
                    ▶ Chords only
                  </button>
                )}
                <div className="flex-1" />
                <button onClick={reset} className={button}>
                  Start over
                </button>
                <button
                  onClick={apply}
                  className={primary}
                  title={hasWork ? 'Your current chords will be replaced' : undefined}
                >
                  {hasWork ? 'Replace my sheet with these chords' : 'Use these chords'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
