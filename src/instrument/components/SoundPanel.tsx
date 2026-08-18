import { PRESETS } from '../lib/audio/synth';
import type { SynthParams } from '../lib/audio/synth';
import type { MidiPortInfo } from '../lib/midi/output';
import { Panel, Select, Slider, Toggle } from './controls';

export function SoundPanel({
  presetId,
  synthParams,
  synthEnabled,
  midiSupported,
  midiPorts,
  midiPortId,
  onPreset,
  onParams,
  onSynthEnabled,
  onEnableMidi,
  onSelectMidiPort,
}: {
  presetId: string;
  synthParams: SynthParams;
  synthEnabled: boolean;
  midiSupported: boolean;
  midiPorts: MidiPortInfo[];
  midiPortId: string | null;
  onPreset: (id: string) => void;
  onParams: (update: Partial<SynthParams>) => void;
  onSynthEnabled: (enabled: boolean) => void;
  onEnableMidi: () => void;
  onSelectMidiPort: (id: string | null) => void;
}) {
  const preset = PRESETS.find((item) => item.id === presetId);

  return (
    <Panel title="Sound" subtitle="Play the built-in synth, send MIDI to your DAW, or both.">
      <Toggle label="Built-in synth" checked={synthEnabled} onChange={onSynthEnabled} />

      <div className="mt-3">
        <Select
          label="Preset"
          value={presetId}
          options={PRESETS.map((item) => ({ value: item.id, label: item.label }))}
          onChange={onPreset}
        />
        {preset && <p className="mt-1 text-[11px] text-slate-500">{preset.description}</p>}
      </div>

      <div className="mt-3 space-y-3">
        <Select
          label="Waveform"
          value={synthParams.waveform}
          options={[
            { value: 'sawtooth' as OscillatorType, label: 'Sawtooth' },
            { value: 'square' as OscillatorType, label: 'Square' },
            { value: 'triangle' as OscillatorType, label: 'Triangle' },
            { value: 'sine' as OscillatorType, label: 'Sine' },
          ]}
          onChange={(value) => onParams({ waveform: value })}
        />
        <Slider
          label="Volume"
          value={synthParams.volume}
          min={0}
          max={1}
          onChange={(value) => onParams({ volume: value })}
        />
        <Slider
          label="Filter cutoff"
          value={synthParams.cutoff}
          min={120}
          max={8000}
          step={10}
          format={(value) => `${Math.round(value)} Hz`}
          onChange={(value) => onParams({ cutoff: value })}
        />
        <Slider
          label="Resonance"
          value={synthParams.resonance}
          min={0.5}
          max={20}
          step={0.5}
          format={(value) => value.toFixed(1)}
          onChange={(value) => onParams({ resonance: value })}
        />
        <Slider
          label="Attack"
          value={synthParams.attack}
          min={0.002}
          max={1.5}
          step={0.002}
          format={(value) => `${(value * 1000).toFixed(0)} ms`}
          onChange={(value) => onParams({ attack: value })}
        />
        <Slider
          label="Release"
          value={synthParams.release}
          min={0.02}
          max={3}
          step={0.02}
          format={(value) => `${(value * 1000).toFixed(0)} ms`}
          onChange={(value) => onParams({ release: value })}
        />
        <Slider
          label="Oscillator spread"
          value={synthParams.spread}
          min={0}
          max={60}
          step={1}
          format={(value) => `${value} cents`}
          onChange={(value) => onParams({ spread: value })}
        />
      </div>

      <div className="mt-4 border-t border-slate-700 pt-3">
        <p className="text-xs font-medium text-slate-300">MIDI output</p>
        {!midiSupported ? (
          <p className="mt-1 text-[11px] text-slate-500">This browser does not expose Web MIDI.</p>
        ) : midiPorts.length === 0 ? (
          <>
            <button
              onClick={onEnableMidi}
              className="mt-2 rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
            >
              Enable MIDI
            </button>
            <p className="mt-1 text-[11px] text-slate-500">
              Needs a virtual port: IAC Driver on macOS, loopMIDI on Windows, ALSA or JACK on Linux.
            </p>
          </>
        ) : (
          <div className="mt-2">
            <Select
              label="Port"
              value={midiPortId ?? ''}
              options={[{ value: '', label: 'Off' }, ...midiPorts.map((port) => ({ value: port.id, label: port.name }))]}
              onChange={(value) => onSelectMidiPort(value === '' ? null : value)}
            />
          </div>
        )}
      </div>
    </Panel>
  );
}
