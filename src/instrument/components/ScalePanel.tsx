import type { MappingConfig, TiltAxis } from '../lib/mapping/engine';
import { NOTE_NAMES, SCALES } from '../lib/music/scales';
import { Panel, Select, Slider, Toggle } from './controls';

export function ScalePanel({
  mapping,
  onChange,
}: {
  mapping: MappingConfig;
  onChange: (update: Partial<MappingConfig>) => void;
}) {
  return (
    <Panel title="Notes" subtitle="What the buttons play and how motion shapes it.">
      <div className="grid grid-cols-2 gap-3">
        <Select
          label="Root"
          value={String(mapping.rootSemitone)}
          options={NOTE_NAMES.map((name, index) => ({ value: String(index), label: name }))}
          onChange={(value) => onChange({ rootSemitone: Number.parseInt(value, 10) })}
        />
        <Select
          label="Scale"
          value={mapping.scaleId}
          options={SCALES.map((scale) => ({ value: scale.id, label: scale.label }))}
          onChange={(value) => onChange({ scaleId: value })}
        />
      </div>

      <div className="mt-3 space-y-3">
        <Slider
          label="Octave"
          value={mapping.baseOctave}
          min={1}
          max={7}
          step={1}
          format={(value) => `C${value}`}
          onChange={(value) => onChange({ baseOctave: value })}
        />
        <Slider
          label="Pitch bend range"
          value={mapping.bendRange}
          min={0}
          max={12}
          step={1}
          format={(value) => `${value} semitone${value === 1 ? '' : 's'}`}
          onChange={(value) => onChange({ bendRange: value })}
        />
      </div>

      <div className="mt-4 space-y-2 border-t border-slate-700 pt-3">
        <Toggle
          label="Velocity from motion"
          hint="Flick the controller as you press to play harder."
          checked={mapping.velocityFromShake}
          onChange={(checked) => onChange({ velocityFromShake: checked })}
        />
        {mapping.velocityFromShake ? (
          <Slider
            label="Softest possible note"
            value={mapping.minVelocity}
            min={0.05}
            max={0.9}
            onChange={(value) => onChange({ minVelocity: value })}
          />
        ) : (
          <Slider
            label="Fixed velocity"
            value={mapping.fixedVelocity}
            min={0.1}
            max={1}
            onChange={(value) => onChange({ fixedVelocity: value })}
          />
        )}

        <Toggle
          label="Stick bends pitch"
          checked={mapping.stickToBend}
          onChange={(checked) => onChange({ stickToBend: checked })}
        />
        <Toggle
          label="Stick opens the filter"
          checked={mapping.stickToCutoff}
          onChange={(checked) => onChange({ stickToCutoff: checked })}
        />
        <Toggle
          label="Tilt adds vibrato"
          checked={mapping.tiltToVibrato}
          onChange={(checked) => onChange({ tiltToVibrato: checked })}
        />
        {mapping.tiltToVibrato && (
          <Select
            label="Tilt axis"
            value={mapping.tiltAxis}
            options={[
              { value: 'beta' as TiltAxis, label: 'Beta (tip forward/back)' },
              { value: 'gamma' as TiltAxis, label: 'Gamma (roll side to side)' },
            ]}
            onChange={(value) => onChange({ tiltAxis: value })}
          />
        )}
        <Toggle
          label="Rumble on every note"
          hint="Haptic feedback in the palm, useful for playing without looking."
          checked={mapping.rumble}
          onChange={(checked) => onChange({ rumble: checked })}
        />
      </div>
    </Panel>
  );
}
