import { useState } from 'react';
import { AirDrumPanel } from './components/AirDrumPanel';
import { ConnectPanel } from './components/ConnectPanel';
import { DrumPanel } from './components/DrumPanel';
import { InputMonitor } from './components/InputMonitor';
import { InstrumentPicker } from './components/InstrumentPicker';
import { KeymapPanel } from './components/KeymapPanel';
import { ListenPanel } from './components/ListenPanel';
import { HapticsPanel } from './components/HapticsPanel';
import { OutputPanel } from './components/OutputPanel';
import { ScalePanel } from './components/ScalePanel';
import { SoundPanel } from './components/SoundPanel';
import { useInstrument } from './hooks/useInstrument';
import { zoneIndexFor } from './lib/instruments/airDrums';

type SettingsTab = 'drums' | 'air' | 'synth' | 'feel' | 'listen' | 'output';

const TABS: [SettingsTab, string][] = [
  ['drums', 'Drums'],
  ['air', 'Air'],
  ['synth', 'Synth'],
  ['feel', 'Feel'],
  ['listen', 'Listen'],
  ['output', 'Output'],
];

/**
 * Standalone Joy-Con instrument. Self-contained: it shares the app shell but
 * none of the lead sheet state, so the two can evolve independently.
 */
export function InstrumentView() {
  const instrument = useInstrument();
  const [tab, setTab] = useState<SettingsTab>('drums');

  // Show the keymap for whichever hand played most recently, so it follows
  // your attention rather than needing to be selected.
  const focusedId = instrument.lastEvent?.event.controllerId ?? instrument.controllers[0]?.id ?? null;
  const focused = instrument.controllers.find((item) => item.id === focusedId) ?? null;
  const focusedInstrumentId = focusedId !== null ? (instrument.assignments[focusedId] ?? null) : null;
  const focusedInfo = instrument.instruments.find((item) => item.id === focusedInstrumentId);
  const focusedSnapshot = focusedId !== null ? (instrument.snapshots[focusedId] ?? null) : null;

  // The controller currently on air drums drives the tuning panel's live meter.
  const airControllerId = Object.entries(instrument.assignments).find(([, id]) => id === 'airDrums')?.[0];
  const airSnapshot = airControllerId ? (instrument.snapshots[Number(airControllerId)] ?? null) : null;

  const activeZone =
    focusedInstrumentId === 'airDrums' && focusedSnapshot
      ? zoneIndexFor(
          focusedSnapshot.orientation.gamma,
          instrument.airDrumConfig.zones.length,
          instrument.airDrumConfig.zoneWidth,
        )
      : null;

  return (
    <div className="min-h-full bg-slate-900 p-6 text-slate-100">
      <div className="mx-auto max-w-6xl">
        <header className="mb-5">
          <h1 className="text-xl font-semibold">Joy-Con Instrument</h1>
          <p className="mt-1 text-sm text-slate-400">
            Give each hand an instrument, then play with buttons or by striking in the air.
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
            />
            <InstrumentPicker
              controllers={instrument.controllers}
              instruments={instrument.instruments}
              assignments={instrument.assignments}
              onAssign={instrument.setAssignment}
            />
          </div>

          <div className="space-y-4">
            <KeymapPanel
              instrumentId={focusedInstrumentId}
              instrumentLabel={focusedInfo?.label ?? ''}
              side={focused?.side ?? 'left'}
              melodicConfig={instrument.melodicConfig}
              drumPadConfig={instrument.drumPadConfig}
              airDrumConfig={instrument.airDrumConfig}
              activeZone={activeZone}
              lastEvent={instrument.lastEvent}
            />
            <InputMonitor controllers={instrument.controllers} snapshots={instrument.snapshots} />
          </div>

          <div className="space-y-4">
            <div className="flex gap-1 rounded-lg border border-slate-700 bg-slate-800/60 p-1">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`flex-1 rounded px-2 py-1.5 text-xs transition-colors ${
                    tab === id ? 'bg-emerald-500 font-medium text-slate-900' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'drums' && (
              <DrumPanel
                config={instrument.drumPadConfig}
                levels={instrument.drumLevels}
                onChange={instrument.setDrumPadConfig}
                onLevel={instrument.setDrumLevel}
                onAudition={instrument.auditionDrum}
              />
            )}
            {tab === 'air' && (
              <AirDrumPanel
                config={instrument.airDrumConfig}
                snapshot={airSnapshot}
                onChange={instrument.setAirDrumConfig}
              />
            )}
            {tab === 'synth' && (
              <>
                <ScalePanel mapping={instrument.melodicConfig} onChange={instrument.setMelodicConfig} />
                <SoundPanel
                  presetId={instrument.presetId}
                  synthParams={instrument.synthParams}
                  onPreset={instrument.applyPreset}
                  onParams={instrument.setSynthParams}
                />
              </>
            )}
            {tab === 'feel' && (
              <HapticsPanel
                enabled={instrument.hapticsEnabled}
                intensity={instrument.hapticIntensity}
                patterns={instrument.hapticPatterns}
                canPreview={instrument.controllers.length > 0}
                onEnabled={instrument.setHapticsEnabled}
                onIntensity={instrument.setHapticIntensity}
                onPreview={instrument.previewHaptic}
              />
            )}
            {tab === 'listen' && (
              <ListenPanel
                supported={instrument.listenSupported}
                active={instrument.listenActive}
                state={instrument.listenState}
                devices={instrument.micDevices}
                deviceId={instrument.micDeviceId}
                echoCancellation={instrument.micEchoCancellation}
                onStart={(deviceId) => void instrument.startListening(deviceId)}
                onStop={instrument.stopListening}
                onEchoCancellation={instrument.setMicEchoCancellation}
              />
            )}
            {tab === 'output' && (
              <OutputPanel
                masterVolume={instrument.masterVolume}
                midiSupported={instrument.midiSupported}
                midiPorts={instrument.midiPorts}
                midiPortId={instrument.midiPortId}
                onMasterVolume={instrument.setMasterVolume}
                onEnableMidi={() => void instrument.enableMidi()}
                onSelectMidiPort={instrument.selectMidiPort}
                onPanic={instrument.panic}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
