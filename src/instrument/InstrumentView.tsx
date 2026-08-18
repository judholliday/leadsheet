import { ConnectPanel } from './components/ConnectPanel';
import { InputMonitor } from './components/InputMonitor';
import { MappingGuide } from './components/MappingGuide';
import { ScalePanel } from './components/ScalePanel';
import { SoundPanel } from './components/SoundPanel';
import { useInstrument } from './hooks/useInstrument';

/**
 * Standalone Joy-Con instrument. Self-contained: it shares the app shell but
 * none of the lead sheet state, so the two can evolve independently.
 */
export function InstrumentView() {
  const instrument = useInstrument();

  return (
    <div className="min-h-full bg-slate-900 p-6 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5">
          <h1 className="text-xl font-semibold">Joy-Con Instrument</h1>
          <p className="mt-1 text-sm text-slate-400">
            Play scales with the face buttons, bend with the stick, and shape the tone by moving the controller.
          </p>
        </header>

        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-4">
            <ConnectPanel
              webHidSupported={instrument.webHidSupported}
              controllers={instrument.controllers}
              audioReady={instrument.audioReady}
              error={instrument.error}
              onConnect={() => void instrument.connect()}
              onPanic={instrument.panic}
            />
            <ScalePanel mapping={instrument.mapping} onChange={instrument.setMapping} />
          </div>

          <div className="space-y-4">
            <MappingGuide mapping={instrument.mapping} lastNote={instrument.lastNote} />
            <InputMonitor controllers={instrument.controllers} snapshots={instrument.snapshots} />
          </div>

          <div className="space-y-4">
            <SoundPanel
              presetId={instrument.presetId}
              synthParams={instrument.synthParams}
              synthEnabled={instrument.synthEnabled}
              midiSupported={instrument.midiSupported}
              midiPorts={instrument.midiPorts}
              midiPortId={instrument.midiPortId}
              onPreset={instrument.applyPreset}
              onParams={instrument.setSynthParams}
              onSynthEnabled={instrument.setSynthEnabled}
              onEnableMidi={() => void instrument.enableMidi()}
              onSelectMidiPort={instrument.selectMidiPort}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
