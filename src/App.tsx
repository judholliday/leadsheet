import { useState, useEffect, lazy, Suspense } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Header } from './components/layout';
import { UndoRedo } from './components/layout/UndoRedo';
import { TransposeMenu } from './components/layout/TransposeMenu';
import { SongsPanel } from './components/layout/SongsPanel';
import { MoreMenu } from './components/layout/MoreMenu';
import { FoldedBar } from './components/layout/FoldedBar';
import { NARROW, useMediaQuery } from './hooks/useMediaQuery';
import { ShareButton } from './components/share/ShareButton';
import { useSongStore } from './store/songStore';
import { ChordInput } from './components/leadsheet';
import { VoiceInput, TranscriptDisplay } from './components/voice';
import { TabEditor } from './components/guitar';
import { LyricsButton } from './components/leadsheet/LyricsButton';
import { ExportButton } from './components/pdf';
import { PlaybackControls } from './components/audio/PlaybackControls';
import { Staff } from './components/notation/Staff';
import { ChordLegend } from './components/notation/ChordLegend';
import { useFileOperations } from './hooks';
import { AUTOSAVE_KEY, useLeadSheetStore } from './store/leadSheetStore';

// Chord detection is only loaded when it's opened.
const DetectChordsDialog = lazy(() =>
  import('./components/audio/DetectChordsDialog').then((m) => ({ default: m.DetectChordsDialog }))
);

function App() {
  const [detectOpen, setDetectOpen] = useState(false);

  // The store reads the autosave when it is created (see leadSheetStore)
  const { leadSheet, addMeasure } = useLeadSheetStore(
    useShallow((s) => ({
      leadSheet: s.leadSheet,
      addMeasure: s.addMeasure,
    }))
  );
  const [songsOpen, setSongsOpen] = useState(false);

  // On a phone the controls can fold away, leaving a slim bar, so the music
  // gets the screen. They're hidden rather than removed, so playback and
  // listening carry on.
  const narrow = useMediaQuery(NARROW);
  const [folded, setFolded] = useState(() => localStorage.getItem(FOLD_KEY) === '1');
  const fold = (next: boolean) => {
    setFolded(next);
    localStorage.setItem(FOLD_KEY, next ? '1' : '0');
    window.scrollTo({ top: 0 });
  };
  const hideControls = narrow && folded;

  // Auto-save to localStorage on changes
  useEffect(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(leadSheet));
      useSongStore.getState().saveCurrent(leadSheet);
    } catch (error) {
      console.error('Failed to autosave lead sheet:', error);
    }
  }, [leadSheet]);

  const { saveFile, loadFile } = useFileOperations();


  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      {hideControls && <FoldedBar onUnfold={() => fold(false)} />}
      <div className={hideControls ? 'hidden' : 'contents'}>
      <Header onFold={narrow ? () => fold(true) : undefined} />
      <div className="bg-gray-50 border-b border-gray-200 px-3 sm:px-6 py-2 flex flex-col gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => setSongsOpen(true)} className={`${toolButton} font-semibold`}>
            ♫ Songs
          </button>

          <UndoRedo />

          <ShareButton />

          <div className="hidden sm:block w-px h-6 bg-gray-300 mx-1" />

          <MoreMenu>
            <button onClick={addMeasure} className={toolButton}>
              + Add bar
            </button>
            <TransposeMenu />
            <LyricsButton className={toolButton} />
            <button onClick={saveFile} className={toolButton} title="Download this song as a file">
              Save file
            </button>
            <button onClick={loadFile} className={toolButton} title="Open a song file as a new song">
              Open file
            </button>
            <ExportButton />
            <button onClick={() => setDetectOpen(true)} className={toolButton}>
              🎧 Detect chords from audio
            </button>
          </MoreMenu>
        </div>

        <PlaybackControls />
      </div>
      </div>

      <div className="flex-1 flex">
        {/* Main content area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Voice and text input */}
          <div className={`bg-white border-b border-gray-200 px-3 sm:px-6 py-3 sm:py-4 ${hideControls ? 'hidden' : ''}`}>
            <div className="flex flex-col gap-3 sm:gap-4">
              <div className="flex items-center gap-4 flex-wrap">
                <VoiceInput />
                <TranscriptDisplay />
              </div>
              <ChordInput />
            </div>
          </div>

          {/* Lead sheet staff notation */}
          <div className="flex-1 overflow-auto p-3 sm:p-6">
            <Staff leadSheet={leadSheet} />
            <ChordLegend measures={leadSheet.measures} keySignature={leadSheet.keySignature} capo={leadSheet.capo} />
          </div>
        </div>

      </div>

      {detectOpen && (
        <Suspense fallback={<LoadingOverlay />}>
          <DetectChordsDialog onClose={() => setDetectOpen(false)} />
        </Suspense>
      )}
      <TabEditor />
      {songsOpen && <SongsPanel onClose={() => setSongsOpen(false)} />}
    </div>
  );
}

export default App;

const FOLD_KEY = 'leadsheet-controls-folded';

const toolButton =
  'px-3 py-1.5 text-sm whitespace-nowrap bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500';

function LoadingOverlay() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" role="status">
      <span className="rounded bg-white px-4 py-2 text-sm shadow">Loading…</span>
    </div>
  );
}
