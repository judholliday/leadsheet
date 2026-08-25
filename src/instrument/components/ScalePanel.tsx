import type { MelodicConfig, TiltAxis } from '../lib/instruments/melodic';
import { NOTE_NAMES, SCALES } from '../lib/music/scales';
import { CIRCLE_OF_FIFTHS, indexForSemitone } from '../lib/music/circleOfFifths';
import { Panel, Select, Slider, Toggle } from './controls';

/**
 * The circle laid out as a clock face, matching where the stick points. Sharps
 * run clockwise from C, flats anticlockwise.
 */
function CircleReadout({ semitone }: { semitone: number }) {
  const active = indexForSemitone(semitone);
  const current = CIRCLE_OF_FIFTHS[active];
  return (
    <div className="mt-2">
      <div className="relative mx-auto h-40 w-40">
        <div className="absolute inset-0 rounded-full border border-slate-700" />
        {CIRCLE_OF_FIFTHS.map((position) => {
        const angle = (position.index / CIRCLE_OF_FIFTHS.length) * 2 * Math.PI;
        const isActive = position.index === active;
        return (
          <span
            key={position.index}
            className={`absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[10px] transition-colors ${
              isActive ? 'bg-emerald-400 font-medium text-slate-900' : 'text-slate-400'
            }`}
            style={{
              // Twelve o'clock is C, running clockwise, so the layout matches
              // the direction the stick points.
              left: `${50 + Math.sin(angle) * 40}%`,
              top: `${50 - Math.cos(angle) * 40}%`,
            }}
          >
            {position.name}
          </span>
        );
      })}
        <span className="absolute inset-0 flex items-center justify-center text-lg font-medium text-slate-100">
          {current.name}
        </span>
      </div>
      <p className="mt-1 text-center text-[10px] text-slate-500">
        {current.accidentals === 0
          ? 'no sharps or flats'
          : `${current.accidentals} ${current.kind}${current.accidentals === 1 ? '' : 's'}`}
        {' · the haptic confirm plays that many pulses'}
      </p>
    </div>
  );
}

export function ScalePanel({
  mapping,
  onChange,
}: {
  mapping: MelodicConfig;
  onChange: (update: Partial<MelodicConfig>) => void;
}) {
  return (
    <Panel title="Synth notes" subtitle="What the buttons play and how motion shapes it.">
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
          label="Change key with the stick"
          hint="Hold the stick click, then point the stick around the circle of fifths."
          checked={mapping.keySelectorEnabled}
          onChange={(checked) => onChange({ keySelectorEnabled: checked })}
        />
        {mapping.keySelectorEnabled && (
          <>
            <Select
              label="Stick behaviour"
              value={mapping.keySelectorMode}
              options={[
                { value: 'absolute' as const, label: 'Point at the key (any key, one move)' },
                { value: 'relative' as const, label: 'Flick to step (one fifth at a time)' },
              ]}
              onChange={(value) => onChange({ keySelectorMode: value })}
            />
            <CircleReadout semitone={mapping.rootSemitone} />
          </>
        )}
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
      </div>
    </Panel>
  );
}
