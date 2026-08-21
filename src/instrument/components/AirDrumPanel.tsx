import { DRUM_VOICES } from '../lib/audio/drumKit';
import type { DrumVoiceId } from '../lib/audio/drumKit';
import type { AirDrumConfig } from '../lib/instruments/airDrums';
import { zoneIndexFor } from '../lib/instruments/airDrums';
import { StrikeDetector } from '../lib/gesture/strikeDetector';
import type { ControllerSnapshot } from '../types';
import { Meter, Panel, Select, Slider } from './controls';

const VOICE_OPTIONS = DRUM_VOICES.map((voice) => ({ value: voice.id, label: voice.label }));

/**
 * Air drums need tuning against how you actually swing, so this panel shows
 * the live motion energy and the threshold together - you can watch a real
 * strike and move the line to just under it.
 */
export function AirDrumPanel({
  config,
  snapshot,
  onChange,
}: {
  config: AirDrumConfig;
  snapshot: ControllerSnapshot | null;
  onChange: (update: Partial<AirDrumConfig>) => void;
}) {
  const energy = snapshot ? StrikeDetector.energy(snapshot.accel) : 0;
  const zone = snapshot ? zoneIndexFor(snapshot.orientation.gamma, config.zones.length, config.zoneWidth) : null;

  const setZone = (row: 'zones' | 'shiftedZones', index: number, voice: DrumVoiceId) => {
    const next = [...config[row]];
    next[index] = voice;
    onChange({ [row]: next } as Partial<AirDrumConfig>);
  };

  return (
    <Panel title="Air drums" subtitle="Swing to strike. Tune the threshold against your own playing.">
      <div className="space-y-2">
        <Meter label="Motion energy now" value={Math.min(1, energy / config.ceiling)} tone="amber" />
        <p className="text-[11px] text-slate-500">
          {snapshot
            ? `Aimed at ${DRUM_VOICES.find((v) => v.id === config.zones[zone ?? 0])?.label ?? '-'}`
            : 'Assign air drums to a controller to see live motion here.'}
        </p>
      </div>

      <div className="mt-4 space-y-3 border-t border-slate-700 pt-3">
        <Slider
          label="Strike threshold"
          value={config.threshold}
          min={0.15}
          max={1.5}
          step={0.05}
          format={(value) => `${value.toFixed(2)} g`}
          onChange={(value) => onChange({ threshold: value })}
        />
        <Slider
          label="Full-force hit at"
          value={config.ceiling}
          min={0.8}
          max={4}
          step={0.1}
          format={(value) => `${value.toFixed(1)} g`}
          onChange={(value) => onChange({ ceiling: value })}
        />
        <Slider
          label="Minimum gap between hits"
          value={config.refractoryMs}
          min={40}
          max={300}
          step={5}
          format={(value) => `${Math.round(value)} ms`}
          onChange={(value) => onChange({ refractoryMs: value })}
        />
        <Slider
          label="Zone width"
          value={config.zoneWidth}
          min={10}
          max={60}
          step={1}
          format={(value) => `${Math.round(value)}°`}
          onChange={(value) => onChange({ zoneWidth: value })}
        />
        <p className="text-[10px] text-slate-500">
          Lower the threshold if gentle swings are missed; raise it if you get phantom hits. Widen the zones if you
          keep hitting the wrong drum.
        </p>
      </div>

      <div className="mt-4 space-y-2 border-t border-slate-700 pt-3">
        <p className="text-xs font-medium text-slate-300">Zones, left to right</p>
        {config.zones.map((voice, index) => (
          <div key={index} className="grid grid-cols-[3rem_1fr_1fr] items-center gap-2">
            <span className={`font-mono text-[10px] ${zone === index ? 'text-emerald-300' : 'text-slate-500'}`}>
              {index + 1}
            </span>
            <Select
              label=""
              value={voice}
              options={VOICE_OPTIONS}
              onChange={(value) => setZone('zones', index, value as DrumVoiceId)}
            />
            <Select
              label=""
              value={config.shiftedZones[index]}
              options={VOICE_OPTIONS}
              onChange={(value) => setZone('shiftedZones', index, value as DrumVoiceId)}
            />
          </div>
        ))}
        <p className="text-[10px] text-slate-500">Left column is the plain swing, right column is with SR held.</p>
      </div>
    </Panel>
  );
}
