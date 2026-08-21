import { PRESETS } from '../lib/audio/synth';
import type { SynthParams } from '../lib/audio/synth';
import { Panel, Select, Slider } from './controls';

export function SoundPanel({
  presetId,
  synthParams,
  onPreset,
  onParams,
}: {
  presetId: string;
  synthParams: SynthParams;
  onPreset: (id: string) => void;
  onParams: (update: Partial<SynthParams>) => void;
}) {
  const preset = PRESETS.find((item) => item.id === presetId);

  return (
    <Panel title="Synth voice" subtitle="The sound the melodic instrument plays.">
      <Select
        label="Preset"
        value={presetId}
        options={PRESETS.map((item) => ({ value: item.id, label: item.label }))}
        onChange={onPreset}
      />
      {preset && <p className="mt-1 text-[11px] text-slate-500">{preset.description}</p>}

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
          label="Synth level"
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
    </Panel>
  );
}
