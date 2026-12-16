import { useEffect, useMemo, useState } from 'react';
import { decodeShare, type SharedSong } from '../../lib/share';
import { Staff } from '../notation/Staff';
import { FretboardDiagram } from '../guitar/FretboardDiagram';
import { getSelectedPosition, getUniqueChordNames } from '../../lib/guitar';
import { shapeName } from '../../lib/sheet/transpose';
import { player } from '../../lib/audio/player';
import { useAudioStore } from '../../store/audioStore';
import { useSongStore } from '../../store/songStore';
import { useVoicingStore } from '../../store/voicingStore';
import { DEFAULT_TEMPO } from '../../store/leadSheetStore';
import { NARROW, useMediaQuery } from '../../hooks/useMediaQuery';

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

function SharedSongView({ song }: { song: SharedSong }) {
  const { sheet, selected, custom } = song;
  const narrow = useMediaQuery(NARROW);
  const isPlaying = useAudioStore((s) => s.isPlaying);
  const setPlaying = useAudioStore((s) => s.setPlaying);
  const setPosition = useAudioStore((s) => s.setPosition);
  const [saved, setSaved] = useState(false);

  // The empty bar the editor keeps at the end for adding chords isn't part of the song.
  const shown = useMemo(() => {
    const measures = [...sheet.measures];
    while (measures.length > 1 && measures[measures.length - 1].chords.length === 0) measures.pop();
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

  const save = () => {
    useVoicingStore.getState().merge(selected, custom);
    if (useSongStore.getState().create(sheet)) setSaved(true);
  };

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <header className="bg-white border-b border-gray-200 px-3 sm:px-6 py-3">
        <h1 className="text-xl sm:text-2xl font-bold break-words">{sheet.title || 'Untitled'}</h1>
        <p className="text-sm text-gray-600 mt-0.5">
          Key {sheet.keySignature}
          {sheet.capo ? ` · Capo ${sheet.capo}` : ''} · {sheet.timeSignature.beats}/{sheet.timeSignature.noteValue} ·{' '}
          {tempo} BPM
        </p>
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
        <Staff leadSheet={shown} readOnly />

        {chords.length > 0 && (
          <section className="mt-4 rounded-lg border border-gray-200 bg-white p-3 sm:p-4">
            <h2 className="text-sm font-semibold text-gray-700 mb-3">
              Chord shapes{sheet.capo ? ` (capo ${sheet.capo})` : ''}
            </h2>
            <div className="flex flex-wrap gap-3 sm:gap-5">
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
          </section>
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
