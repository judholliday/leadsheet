import { useEffect, useMemo, useState } from 'react';
import { decodeShare, type SharedSong } from '../../lib/share';
import { Staff } from '../notation/Staff';
import { FretboardDiagram } from '../guitar/FretboardDiagram';
import { getSelectedPosition, getUniqueChordNames } from '../../lib/guitar';
import { useChordLibrary } from '../../hooks/useChordLibrary';
import { useShapesOpen } from '../../hooks/useShapesOpen';
import { shapeName, transposeSheet } from '../../lib/sheet/transpose';
import { useWakeLock } from '../../hooks/useWakeLock';
import { player } from '../../lib/audio/player';
import { useAudioStore } from '../../store/audioStore';
import { useSongStore } from '../../store/songStore';
import { useVoicingStore } from '../../store/voicingStore';
import { DEFAULT_TEMPO } from '../../store/leadSheetStore';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';

const stepButton =
  'h-8 w-8 rounded border border-gray-300 bg-white text-base leading-none hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500';

const button =
  'px-4 py-2 text-sm font-semibold rounded focus:outline-none focus:ring-2 focus:ring-blue-500 whitespace-nowrap';

/** Leave the shared song and open the editor (the app proper). */
function openEditor() {
  window.location.replace(window.location.pathname + window.location.search);
}

/**
 * A song someone sent as a link: shown read-only, to play along with or keep.
 * Nothing here changes the reader's own songs unless they press Save.
 */
export function SharedView({ hash }: { hash: string }) {
  const [song, setSong] = useState<SharedSong | null | 'loading'>('loading');

  useEffect(() => {
    let live = true;
    decodeShare(hash).then((s) => live && setSong(s));
    return () => {
      live = false;
    };
  }, [hash]);

  if (song === 'loading') {
    return <p className="p-6 text-gray-500" role="status">Opening the song…</p>;
  }
  if (!song) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 p-6">
        <div className="max-w-sm bg-white rounded-lg shadow p-6 flex flex-col gap-3">
          <h1 className="text-lg font-bold">This link doesn't open a song</h1>
          <p className="text-sm text-gray-600">It may have been cut short when it was copied. Ask for the link again.</p>
          <button onClick={openEditor} className={`${button} bg-blue-600 text-white hover:bg-blue-700`}>
            Open Lead Sheet
          </button>
        </div>
      </div>
    );
  }
  return <SharedSongView song={song} />;
}

const STAGE_KEY = 'leadsheet-stage';
const CAPOS = Array.from({ length: 10 }, (_, i) => i);

function SharedSongView({ song }: { song: SharedSong }) {
  const { selected, custom } = song;
  const narrow = useMediaQuery(NARROW);
  // Shapes are drawn straight from the library, so redraw when it arrives.
  useChordLibrary();
  const shapes = useShapesOpen();
  // The reader can move the song to their own key and capo; the link stays as sent.
  const [semitones, setSemitones] = useState(0);
  const [capo, setCapo] = useState(song.sheet.capo ?? 0);
  const [stage, setStage] = useState(() => localStorage.getItem(STAGE_KEY) === '1');
  const sheet = useMemo(() => {
    const moved = semitones ? transposeSheet(song.sheet, semitones) : song.sheet;
    return { ...moved, capo: capo || undefined };
  }, [song.sheet, semitones, capo]);
  const changed = semitones !== 0 || capo !== (song.sheet.capo ?? 0);
  const toggleStage = () => {
    setStage((on) => {
      localStorage.setItem(STAGE_KEY, on ? '0' : '1');
      return !on;
    });
  };
  // Stage mode keeps the screen on while the song is up; otherwise just while it plays.
  const isPlaying = useAudioStore((s) => s.isPlaying);
  useWakeLock(stage || isPlaying);
  const setPlaying = useAudioStore((s) => s.setPlaying);
  const setPosition = useAudioStore((s) => s.setPosition);
  const [saved, setSaved] = useState(false);

  // The empty bar the editor keeps at the end for adding chords isn't part of the song.
  const shown = useMemo(() => {
    const measures = [...sheet.measures];
    const isEmpty = (m: (typeof measures)[number]) => m.chords.length === 0 && !m.lyrics && !m.section;
    while (measures.length > 1 && isEmpty(measures[measures.length - 1])) measures.pop();
    return { ...sheet, measures };
  }, [sheet]);
  const chords = useMemo(() => getUniqueChordNames(shown.measures), [shown]);
  const tempo = sheet.tempo ?? DEFAULT_TEMPO;

  useEffect(() => {
    document.title = `${sheet.title} · Lead Sheet`;
    return () => player.stop();
  }, [sheet.title]);

  const toggle = async () => {
    if (isPlaying) {
      player.stop();
      setPlaying(false);
      return;
    }
    setPlaying(true);
    try {
      await player.play(shown, {
        tempo,
        voicingState: selected,
        customVoicings: custom,
        onPosition: (pos) => {
          setPosition(pos);
          if (!pos) setPlaying(false);
        },
      });
    } catch (err) {
      console.error('Playback failed:', err);
      player.stop();
    }
    if (!player.playing) setPlaying(false);
  };

  const stopFirst = () => {
    if (isPlaying) {
      player.stop();
      setPlaying(false);
    }
  };
  const move = (by: number) => {
    stopFirst();
    setSemitones((s) => (((s + by + 6) % 12) + 12) % 12 - 6 || 0);
  };

  const save = () => {
    useVoicingStore.getState().merge(selected, custom);
    if (useSongStore.getState().create(sheet)) setSaved(true);
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-white border-b border-gray-200 px-3 sm:px-6 py-3">
        <h1 className="text-xl sm:text-2xl font-bold break-words">{sheet.title || 'Untitled'}</h1>
        <p className="text-sm text-gray-600 mt-0.5">
          {sheet.timeSignature.beats}/{sheet.timeSignature.noteValue} · {tempo} BPM
          {changed && (
            <>
              {' · '}
              <button
                onClick={() => {
                  stopFirst();
                  setSemitones(0);
                  setCapo(song.sheet.capo ?? 0);
                }}
                className="underline hover:text-gray-800"
              >
                back to key {song.sheet.keySignature}
                {song.sheet.capo ? `, capo ${song.sheet.capo}` : ''}
              </button>
            </>
          )}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-sm">
          <div className="flex items-center gap-1" role="group" aria-label="Key">
            <span className="text-gray-600 mr-1">Key</span>
            <button onClick={() => move(-1)} className={stepButton} aria-label="Key down a half step" title="Down a half step">
              −
            </button>
            <span className="w-9 text-center font-semibold" aria-live="polite">
              {sheet.keySignature}
            </span>
            <button onClick={() => move(1)} className={stepButton} aria-label="Key up a half step" title="Up a half step">
              +
            </button>
          </div>
          <label className="flex items-center gap-1.5 text-gray-600">
            Capo
            <select
              value={capo}
              onChange={(e) => {
                stopFirst();
                setCapo(Number(e.target.value));
              }}
              className="border border-gray-300 rounded px-1.5 py-1 text-gray-900 bg-white"
            >
              {CAPOS.map((c) => (
                <option key={c} value={c}>
                  {c === 0 ? 'None' : c}
                </option>
              ))}
            </select>
          </label>
          <button
            onClick={toggleStage}
            aria-pressed={stage}
            className={`h-8 px-3 rounded border focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              stage ? 'bg-gray-800 text-white border-gray-800 hover:bg-gray-700' : 'bg-white border-gray-300 hover:bg-gray-50'
            }`}
            title="Bigger chords that follow the music, and the screen stays on"
          >
            Stage
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <button
            onClick={toggle}
            className={`${button} ${isPlaying ? 'bg-gray-800 text-white hover:bg-gray-700' : 'bg-green-600 text-white hover:bg-green-700'}`}
          >
            {isPlaying ? '■ Stop' : '▶ Play'}
          </button>
          {saved ? (
            <button onClick={openEditor} className={`${button} bg-blue-600 text-white hover:bg-blue-700`}>
              Saved · Open in my songs
            </button>
          ) : (
            <button onClick={save} className={`${button} bg-white border border-gray-300 hover:bg-gray-50`}>
              Save to my songs
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 p-3 sm:p-6">
        <Staff leadSheet={shown} readOnly scale={stage ? (narrow ? 1.25 : 1.6) : 1} />

        {chords.length > 0 && (
          <details
            className="mt-4 rounded-lg border border-gray-200 bg-white"
            open={shapes.open}
            onToggle={shapes.onToggle}
          >
            <summary className="cursor-pointer select-none px-3 sm:px-4 py-2.5 text-sm font-semibold text-gray-700">
              Chord shapes{' '}
              <span className="font-normal text-gray-500">
                ({chords.length}
                {sheet.capo ? `, capo ${sheet.capo}` : ''})
              </span>
            </summary>
            <div className="flex flex-wrap gap-3 sm:gap-5 px-3 sm:px-4 pb-4">
              {chords.map((name) => {
                const shape = shapeName(name, sheet.capo, sheet.keySignature);
                const position = getSelectedPosition(shape, selected, custom);
                return (
                  <div key={name} className="flex flex-col items-center">
                    <div className="font-bold text-sm mb-1">
                      {name}
                      {sheet.capo ? <span className="font-normal text-gray-500"> · {shape} shape</span> : null}
                    </div>
                    {position ? (
                      <FretboardDiagram position={position} size={narrow ? 'small' : 'medium'} />
                    ) : (
                      <span className="text-xs text-gray-400">No shape</span>
                    )}
                  </div>
                );
              })}
            </div>
          </details>
        )}
      </main>

      <footer className="px-3 sm:px-6 py-4 text-xs text-gray-500">
        Shared from Lead Sheet.{' '}
        <button onClick={openEditor} className="underline hover:text-gray-700">
          Make your own
        </button>
      </footer>
    </div>
  );
}
