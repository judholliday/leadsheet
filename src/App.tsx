import { useState, useEffect, lazy, Suspense } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Header } from './components/layout';
import { UndoRedo } from './components/layout/UndoRedo';
import { TransposeMenu } from './components/layout/TransposeMenu';
import { SongsPanel } from './components/layout/SongsPanel';
import { useSongStore } from './store/songStore';
import { ChordInput } from './components/leadsheet';
import { VoiceInput, TranscriptDisplay } from './components/voice';
import { TabEditor } from './components/guitar';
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
      <Header />
      <div className="bg-gray-50 border-b border-gray-200 px-3 sm:px-6 py-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={addMeasure}
            className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            + <span className="sm:hidden">Bar</span>
            <span className="hidden sm:inline">Add Measure</span>
          </button>

          <UndoRedo />

          <TransposeMenu />

          <div className="hidden sm:block w-px h-6 bg-gray-300 mx-2" />

          <button
            onClick={saveFile}
            className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Save
          </button>

          <button
            onClick={loadFile}
            className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            Load
          </button>

          <ExportButton />

          <div className="hidden sm:block w-px h-6 bg-gray-300 mx-2" />

          <button
            onClick={() => setDetectOpen(true)}
            className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            🎧 <span className="sm:hidden">Detect</span>
            <span className="hidden sm:inline">Detect chords from audio</span>
          </button>

          <PlaybackControls />

          <div className="flex-1" />

          <button
            onClick={() => setSongsOpen(true)}
            className="px-3 py-1.5 text-sm font-semibold bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            ♫ Songs
          </button>
        </div>
      </div>

      <div className="flex-1 flex">
        {/* Main content area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Voice and text input */}
          <div className="bg-white border-b border-gray-200 px-3 sm:px-6 py-3 sm:py-4">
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

function LoadingOverlay() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" role="status">
      <span className="rounded bg-white px-4 py-2 text-sm shadow">Loading…</span>
    </div>
  );
}
