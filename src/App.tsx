import { useState, useCallback, useEffect } from 'react';
import { Header } from './components/layout';
import { ChordInput } from './components/leadsheet';
import { VoiceInput, TranscriptDisplay } from './components/voice';
import { ChordDiagramPanel } from './components/guitar';
import { ExportButton } from './components/pdf';
import { StaffRenderer } from './components/notation/StaffRenderer';
import { ChordLegend } from './components/notation/ChordLegend';
import { useFileOperations } from './hooks';
import { InstrumentView } from './instrument/InstrumentView';
import { useLeadSheetStore } from './store/leadSheetStore';

type AppView = 'leadsheet' | 'instrument';

const AUTOSAVE_KEY = 'leadsheet-autosave';
const VOICING_STATE_KEY = 'leadsheet-voicing-state';

function App() {
  const [view, setView] = useState<AppView>('leadsheet');
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const [voicingState, setVoicingState] = useState<Record<string, number>>({});

  const { leadSheet, addMeasure, resetLeadSheet, loadLeadSheet } = useLeadSheetStore();

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const savedLeadSheet = localStorage.getItem(AUTOSAVE_KEY);
      const savedVoicingState = localStorage.getItem(VOICING_STATE_KEY);

      if (savedLeadSheet) {
        const parsed = JSON.parse(savedLeadSheet);
        loadLeadSheet(parsed);
      }

      if (savedVoicingState) {
        setVoicingState(JSON.parse(savedVoicingState));
      }
    } catch (error) {
      console.error('Failed to load autosave:', error);
    }
  }, [loadLeadSheet]);

  // Auto-save to localStorage on changes
  useEffect(() => {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(leadSheet));
    } catch (error) {
      console.error('Failed to autosave lead sheet:', error);
    }
  }, [leadSheet]);

  // Auto-save voicing state
  useEffect(() => {
    try {
      localStorage.setItem(VOICING_STATE_KEY, JSON.stringify(voicingState));
    } catch (error) {
      console.error('Failed to autosave voicing state:', error);
    }
  }, [voicingState]);

  const handleVoicingChange = useCallback((chordName: string, index: number) => {
    setVoicingState((prev) => ({ ...prev, [chordName]: index }));
  }, []);

  const { saveFile, loadFile } = useFileOperations(voicingState, setVoicingState);

  const handleNew = useCallback(() => {
    if (confirm('Are you sure you want to start over? This will clear all your work.')) {
      resetLeadSheet();
      setVoicingState({});
      setSelectedChord(null);
      // Clear autosave
      localStorage.removeItem(AUTOSAVE_KEY);
      localStorage.removeItem(VOICING_STATE_KEY);
    }
  }, [resetLeadSheet]);

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col">
      <Header />
      <nav className="flex gap-1 border-b border-gray-200 bg-white px-6">
        {([
          ['leadsheet', 'Lead Sheet'],
          ['instrument', 'Joy-Con Instrument'],
        ] as [AppView, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setView(id)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm transition-colors ${
              view === id
                ? 'border-blue-500 font-medium text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-800'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {view === 'leadsheet' ? (
        <>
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
              <ChordLegend
                measures={leadSheet.measures}
                voicingState={voicingState}
                onVoicingChange={handleVoicingChange}
              />
              <StaffRenderer leadSheet={leadSheet} />
            </div>
          </div>

          {/* Chord diagrams sidebar */}
          <div className="w-80 bg-white border-l border-gray-200 overflow-auto">
            <ChordDiagramPanel
              voicingState={voicingState}
              onVoicingChange={handleVoicingChange}
              selectedChord={selectedChord}
            />
          </div>
        </div>
        </>
      ) : (
        <div className="flex-1 overflow-auto bg-slate-900">
          <InstrumentView />
        </div>
      )}
    </div>
  );
}

export default App;
