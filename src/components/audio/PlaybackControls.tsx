import { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLeadSheetStore, DEFAULT_TEMPO } from '../../store/leadSheetStore';
import { useAudioStore } from '../../store/audioStore';
import { player } from '../../lib/audio/player';
import { useVoicingStore } from '../../store/voicingStore';
import { hasRepeats } from '../../lib/sheet/form';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';
import { useDismiss } from '../../hooks/useDismiss';
import { useWakeLock } from '../../hooks/useWakeLock';

/** Click, count-in and loop: inline on a big screen, behind an Options button on a phone. */
function PlaybackOptions({ children }: { children: React.ReactNode }) {
  const narrow = useMediaQuery(NARROW);
  const [open, setOpen] = useState(false);
  if (!narrow) return <>{children}</>;
  return (
    <div className="relative playback-options">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        Options ▾
      </button>
      {open && <OptionsPanel onClose={() => setOpen(false)}>{children}</OptionsPanel>}
    </div>
  );
}

function OptionsPanel({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  useDismiss('.playback-options', onClose);
  return (
    <div className="absolute right-0 top-full mt-1 z-40 w-56 rounded-lg border border-gray-200 bg-white p-3 shadow-lg flex flex-col gap-3 [&_input[type=checkbox]]:size-5">
      {children}
    </div>
  );
}

export function PlaybackControls() {
  const { selected: voicingState, custom: customVoicings } = useVoicingStore(
    useShallow((s) => ({
      selected: s.selected,
      custom: s.custom,
    }))
  );
  const { leadSheet, setTempo } = useLeadSheetStore(
    useShallow((s) => ({
      leadSheet: s.leadSheet,
      setTempo: s.setTempo,
    }))
  );
  const {
    source,
    isPlaying,
    metronome,
    withRecording,
    countIn,
    loop,
    setPlaying,
    setPosition,
    setMetronome,
    setWithRecording,
    setCountIn,
    setLoop,
  } = useAudioStore(
    useShallow((s) => ({
      countIn: s.countIn,
      loop: s.loop,
      setCountIn: s.setCountIn,
      setLoop: s.setLoop,
      source: s.source,
      isPlaying: s.isPlaying,
      metronome: s.metronome,
      withRecording: s.withRecording,
      setPlaying: s.setPlaying,
      setPosition: s.setPosition,
      setMetronome: s.setMetronome,
      setWithRecording: s.setWithRecording,
    }))
  );

  const tempo = leadSheet.tempo ?? DEFAULT_TEMPO;
  const hasChords = leadSheet.measures.some((m) => m.chords.length > 0);
  // The recording only lines up while the sheet keeps the same bar length and is played straight through.
  const barLengthChanged = !!source && source.beatsPerBar !== leadSheet.timeSignature.beats;
  const repeats = hasRepeats(leadSheet.measures);
  const recordingUsable = !!source && !barLengthChanged && !repeats;
  const bars = leadSheet.measures.length;
  // Loop bars, kept inside the sheet as it changes.
  const loopFrom = Math.min(Math.max(1, loop.from), bars);
  const loopTo = Math.min(Math.max(loopFrom, loop.to), bars);
  const useRecording = recordingUsable && withRecording && !loop.on;

  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => player.stop(), []);
  useWakeLock(isPlaying);

  const toggle = async () => {
    if (isPlaying) {
      player.stop();
      setPlaying(false);
      return;
    }
    setError(null);
    setPlaying(true);
    try {
      await player.play(leadSheet, {
        tempo,
        voicingState,
        customVoicings,
        metronome,
        countIn,
        loop: loop.on ? { from: loopFrom - 1, to: loopTo - 1 } : undefined,
        original: useRecording ? { buffer: source!.buffer, beatTimes: source!.beatTimes } : undefined,
        onPosition: (pos) => {
          setPosition(pos);
          if (!pos) setPlaying(false);
        },
      });
    } catch (err) {
      console.error('Playback failed:', err);
      player.stop();
      setError(err instanceof Error ? err.message : String(err));
    }
    // Stopped while starting, or failed: don't leave the button on "Stop".
    if (!player.playing) setPlaying(false);
  };

  // Play or stop when asked by voice. The latest state is read through a ref,
  // so a re-render doesn't act on the same request again.
  const request = useAudioStore((s) => s.request);
  const latest = useRef({ toggle, isPlaying, hasChords });
  useEffect(() => {
    latest.current = { toggle, isPlaying, hasChords };
  });
  useEffect(() => {
    useAudioStore.setState({ togglePlayback: () => void latest.current.toggle() });
    return () => useAudioStore.setState({ togglePlayback: null });
  }, []);
  useEffect(() => {
    if (!request) return;
    const { toggle: run, isPlaying: playing, hasChords: canPlay } = latest.current;
    if (request.kind === 'play' && !playing && canPlay) void run();
    if (request.kind === 'stop' && playing) void run();
  }, [request]);

  return (
    <div className="flex items-center gap-x-3 gap-y-2 text-sm flex-wrap">
      <button
        onClick={toggle}
        disabled={!hasChords}
        className={`px-4 py-1.5 whitespace-nowrap font-semibold rounded focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 ${
          isPlaying ? 'bg-gray-800 text-white hover:bg-gray-700' : 'bg-green-600 text-white hover:bg-green-700'
        }`}
        title={hasChords ? 'Play the chords' : 'Add some chords first'}
      >
        {isPlaying ? '■ Stop' : '▶ Play'}
      </button>
      <label className="flex items-center gap-1 text-gray-600" title={useRecording ? 'Following the recording’s tempo' : ''}>
        <input
          type="number"
          min={30}
          max={300}
          value={tempo}
          disabled={isPlaying || useRecording}
          onChange={(e) => {
            const v = Number(e.target.value);
            if (v >= 30 && v <= 300) setTempo(v);
          }}
          className="w-16 border border-gray-300 rounded px-1 py-1 disabled:bg-gray-100"
        />
        BPM
      </label>
      <PlaybackOptions>
      <label className="flex items-center gap-1 text-gray-600">
        <input type="checkbox" checked={metronome} disabled={isPlaying} onChange={(e) => setMetronome(e.target.checked)} />
        Click
      </label>
      <label className="flex items-center gap-1 text-gray-600" title="One bar of clicks before the music starts">
        <input type="checkbox" checked={countIn} disabled={isPlaying} onChange={(e) => setCountIn(e.target.checked)} />
        Count-in
      </label>
      <span className="flex items-center gap-1 text-gray-600">
        <label className="flex items-center gap-1" title="Play some bars over and over until you press Stop">
          <input type="checkbox" checked={loop.on} disabled={isPlaying} onChange={(e) => setLoop({ on: e.target.checked })} />
          Loop
        </label>
        {loop.on && (
          <>
            <span className="sr-only">from bar</span>
            <input
              type="number"
              min={1}
              max={bars}
              value={loopFrom}
              disabled={isPlaying}
              onChange={(e) => setLoop({ from: Number(e.target.value) || 1 })}
              className="w-12 border border-gray-300 rounded px-1 py-1 disabled:bg-gray-100"
              aria-label="Loop from bar"
            />
            –
            <input
              type="number"
              min={1}
              max={bars}
              value={loopTo}
              disabled={isPlaying}
              onChange={(e) => setLoop({ to: Number(e.target.value) || 1 })}
              className="w-12 border border-gray-300 rounded px-1 py-1 disabled:bg-gray-100"
              aria-label="Loop to bar"
            />
          </>
        )}
      </span>
      </PlaybackOptions>
      {source && (
        <label
          className="flex items-center gap-1 text-gray-600"
          title={
            recordingUsable
              ? source.name
              : barLengthChanged
                ? 'The time signature was changed, so the recording no longer lines up'
                : 'The sheet has repeats or endings, so the recording no longer lines up'
          }
        >
          <input
            type="checkbox"
            checked={useRecording}
            disabled={isPlaying || !recordingUsable}
            onChange={(e) => setWithRecording(e.target.checked)}
          />
          With recording
        </label>
      )}
      {error && (
        <span role="alert" className="text-red-600" title={error}>
          Couldn't play: {error}
        </span>
      )}
    </div>
  );
}
