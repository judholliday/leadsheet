import { useState, useCallback, useEffect } from 'react';
import { Header } from './components/layout';
import { ChordInput } from './components/leadsheet';
import { VoiceInput, TranscriptDisplay } from './components/voice';
import { ChordDiagramPanel, TabEditor } from './components/guitar';
import { ExportButton } from './components/pdf';
import { DetectChordsDialog, PlaybackControls } from './components/audio';
import { useAudioStore } from './store/audioStore';
import { player } from './lib/audio/player';
import { StaffRenderer } from './components/notation/StaffRenderer';
import { ChordLegend } from './components/notation/ChordLegend';
import { useFileOperations } from './hooks';
import { AUTOSAVE_KEY, useLeadSheetStore } from './store/leadSheetStore';
import { useVoicingStore } from './store/voicingStore';

function App() {
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const [detectOpen, setDetectOpen] = useState(false);
  const setSourceRecording = useAudioStore((s) => s.setSource);

  // The store reads the autosave when it is created (see leadSheetStore)
  const { leadSheet, addMeasure, resetLeadSheet } = useLeadSheetStore();

  // Auto-save to localStorage on changes
  useEffect(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(leadSheet));
    } catch (error) {
      console.error('Failed to autosave lead sheet:', error);
    }
  }, [leadSheet]);

  // Voicing choices and custom tabs persist themselves (see voicingStore)
  const resetVoicings = useVoicingStore((s) => s.reset);

  const { saveFile, loadFile } = useFileOperations();

  const handleNew = useCallback(() => {
    if (confirm('Are you sure you want to start over? This will clear all your work.')) {
      player.stop();
      resetLeadSheet();
      setSourceRecording(null);
      resetVoicings();
      setSelectedChord(null);
      // Clear autosave
      localStorage.removeItem(AUTOSAVE_KEY);
    }
  }, [resetLeadSheet, resetVoicings, setSourceRecording]);

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <Header />
      <div className="bg-gray-50 border-b border-gray-200 px-6 py-2">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={addMeasure}
            className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            + Add Measure
          </button>

          <div className="w-px h-6 bg-gray-300 mx-2" />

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

          <div className="w-px h-6 bg-gray-300 mx-2" />

          <button
            onClick={() => setDetectOpen(true)}
            className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            🎧 Detect chords from audio
          </button>

          <PlaybackControls />

          <div className="flex-1" />

          <button
            onClick={handleNew}
            className="px-3 py-1.5 text-sm text-red-600 bg-white border border-red-300 rounded hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            New
          </button>
        </div>
      </div>

      <div className="flex-1 flex">
        {/* Main content area */}
        <div className="flex-1 flex flex-col">
          {/* Voice and text input */}
          <div className="bg-white border-b border-gray-200 px-6 py-4">
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-4 flex-wrap">
                <VoiceInput />
                <TranscriptDisplay />
              </div>
              <ChordInput />
            </div>
          </div>

          {/* Lead sheet staff notation */}
          <div className="flex-1 overflow-auto p-6">
            <ChordLegend measures={leadSheet.measures} />
            <StaffRenderer leadSheet={leadSheet} />
          </div>
        </div>

        {/* Chord diagrams sidebar */}
        <div className="w-80 bg-white border-l border-gray-200 overflow-auto">
          <ChordDiagramPanel selectedChord={selectedChord} />
        </div>
      </div>

      {detectOpen && <DetectChordsDialog onClose={() => setDetectOpen(false)} />}
      <TabEditor />
    </div>
  );
}

export default App;
