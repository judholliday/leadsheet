import { DRUM_VOICES } from '../lib/audio/drumKit';
import type { DrumVoiceId } from '../lib/audio/drumKit';
import type { DrumPadConfig } from '../lib/instruments/drumPads';
import { DEGREE_BUTTONS } from '../lib/instruments/melodic';
import { Panel, Select, Slider, Toggle } from './controls';

const VOICE_OPTIONS = DRUM_VOICES.map((voice) => ({ value: voice.id, label: voice.label }));

export function DrumPanel({
  config,
  levels,
  onChange,
  onLevel,
  onAudition,
}: {
  config: DrumPadConfig;
  levels: Record<string, number>;
  onChange: (update: Partial<DrumPadConfig>) => void;
  onLevel: (voice: DrumVoiceId, level: number) => void;
  onAudition: (voice: DrumVoiceId) => void;
}) {
  const setPad = (row: 'pads' | 'shiftedPads', index: number, voice: DrumVoiceId) => {
    const next = [...config[row]];
    next[index] = voice;
    onChange({ [row]: next } as Partial<DrumPadConfig>);
  };

  return (
    <Panel title="Drum kit" subtitle="Tap a drum to hear it, or remap what sits under each button.">
      <div className="grid grid-cols-4 gap-1.5">
        {DRUM_VOICES.map((voice) => (
          <button
            key={voice.id}
            onClick={() => onAudition(voice.id)}
            className="rounded border border-slate-700 bg-slate-900/60 px-1 py-2 font-mono text-[10px] text-slate-300 hover:border-emerald-400 hover:bg-emerald-400/10 active:bg-emerald-400/25"
          >
            {voice.short}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-2 border-t border-slate-700 pt-3">
        <p className="text-xs font-medium text-slate-300">Pad layout</p>
        {DEGREE_BUTTONS.left.map((button, index) => (
          <div key={button} className="grid grid-cols-[3rem_1fr_1fr] items-center gap-2">
            <span className="font-mono text-[10px] uppercase text-slate-500">
              {button}/{DEGREE_BUTTONS.right[index]}
            </span>
            <Select
              label=""
              value={config.pads[index]}
              options={VOICE_OPTIONS}
              onChange={(value) => setPad('pads', index, value as DrumVoiceId)}
            />
            <Select
              label=""
              value={config.shiftedPads[index]}
              options={VOICE_OPTIONS}
              onChange={(value) => setPad('shiftedPads', index, value as DrumVoiceId)}
            />
          </div>
        ))}
        <p className="text-[10px] text-slate-500">Left column is the plain press, right column is with SR held.</p>
      </div>

      <details className="mt-4 border-t border-slate-700 pt-3">
        <summary className="cursor-pointer text-xs font-medium text-slate-300 hover:text-slate-100">
          Levels
        </summary>
        <div className="mt-2 space-y-2">
          {DRUM_VOICES.map((voice) => (
            <Slider
              key={voice.id}
              label={voice.label}
              value={levels[voice.id] ?? 1}
              min={0}
              max={2}
              step={0.05}
              format={(value) => `${Math.round(value * 100)}%`}
              onChange={(value) => onLevel(voice.id, value)}
            />
          ))}
        </div>
      </details>

      <div className="mt-4 space-y-2 border-t border-slate-700 pt-3">
        <Toggle
          label="Velocity from motion"
          hint="Flick as you press to hit harder."
          checked={config.velocityFromShake}
          onChange={(checked) => onChange({ velocityFromShake: checked })}
        />
        {config.velocityFromShake ? (
          <Slider
            label="Softest possible hit"
            value={config.minVelocity}
            min={0.05}
            max={0.9}
            onChange={(value) => onChange({ minVelocity: value })}
          />
        ) : (
          <Slider
            label="Fixed velocity"
            value={config.fixedVelocity}
            min={0.1}
            max={1}
            onChange={(value) => onChange({ fixedVelocity: value })}
          />
        )}
      </div>
    </Panel>
  );
}
