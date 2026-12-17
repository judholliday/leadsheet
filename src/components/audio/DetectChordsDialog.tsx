import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { LeadSheet } from '../../types';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useAudioStore } from '../../store/audioStore';
import { ANALYSIS_SAMPLE_RATE, changeTempo } from '../../lib/audio/analysis';
import type { AnalysisResult } from '../../lib/audio/analysis';
import { buildMeasures } from '../../lib/audio/toLeadSheet';
import { decodeAudio, samplesToBuffer, startRecording, toAnalysisSamples } from '../../lib/audio/decode';
import type { Recording } from '../../lib/audio/decode';
import { runAnalysis } from '../../lib/audio/runAnalysis';
import { DEMO_SONGS } from '../../lib/audio/demoSongs';
import { buildSchedule } from '../../lib/audio/schedule';
import { loadChordLibrary } from '../../lib/guitar';
import { renderSchedule } from '../../lib/audio/guitarSynth';
import { player } from '../../lib/audio/player';
import { useVoicingStore } from '../../store/voicingStore';
import { ChooseStep, ErrorStep, RecordingStep, ReviewStep, WorkingStep } from './DetectSteps';
import { TIME_SIGNATURES as METERS } from '../../lib/sheet/meters';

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
    // Let the progress message paint before the synth runs; the synth plays guitar shapes.
    await Promise.all([new Promise((r) => setTimeout(r, 30)), loadChordLibrary()]);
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
            <ChooseStep
              demoId={demoId}
              onDemoChange={setDemoId}
              onRecord={handleStartRecording}
              onFile={handleFile}
              onDemo={handleDemo}
            />
          )}

          {step.kind === 'recording' && (
            <RecordingStep
              elapsed={elapsed}
              level={level}
              onStop={handleStopRecording}
              onCancel={() => {
                recordingRef.current?.cancel();
                recordingRef.current = null;
                setStep({ kind: 'choose' });
              }}
            />
          )}

          {step.kind === 'working' && <WorkingStep stage={step.stage} fraction={step.fraction} onCancel={reset} />}

          {step.kind === 'error' && <ErrorStep message={step.message} onBack={reset} />}

          {step.kind === 'review' && result && detected && draftSheet && (
            <ReviewStep
              result={result}
              measures={detected.measures}
              sourceName={source?.name}
              keySig={keySig}
              beatsPerBar={beatsPerBar}
              previewing={previewing}
              previewPos={previewPos}
              hasWork={hasWork}
              onKeyChange={setKeySig}
              onBeatsPerBarChange={(beats) => {
                player.stop();
                setBeatsPerBar(beats);
              }}
              onTempoChange={changeTempoBy}
              onPreview={togglePreview}
              onStartOver={reset}
              onApply={apply}
            />
          )}
        </div>
      </div>
    </div>
  );
}
