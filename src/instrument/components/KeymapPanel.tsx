import { DRUM_VOICES } from '../lib/audio/drumKit';
import type { DrumVoiceId } from '../lib/audio/drumKit';
import type { AirDrumConfig } from '../lib/instruments/airDrums';
import type { DrumPadConfig } from '../lib/instruments/drumPads';
import { DEGREE_BUTTONS, REGISTER_SHIFT, computeDegreeMidi } from '../lib/instruments/melodic';
import type { MelodicConfig } from '../lib/instruments/melodic';
import type { RoutedEvent } from '../lib/mapping/router';
import { midiToName } from '../lib/music/scales';
import type { JoyConSide } from '../types';
import { Panel } from './controls';

const SIDE_LABEL: Record<JoyConSide, string> = {
  left: 'Left Joy-Con',
  right: 'Right Joy-Con',
  unknown: 'Generic controller',
};

function voiceLabel(voice: DrumVoiceId): string {
  return DRUM_VOICES.find((item) => item.id === voice)?.short ?? voice;
}

function Cell({
  top,
  main,
  sub,
  active,
}: {
  top: string;
  main: string;
  sub: string;
  active: boolean;
}) {
  return (
    <div
      className={`rounded border px-2 py-1.5 text-center transition-colors ${
        active ? 'border-emerald-400 bg-emerald-400/10' : 'border-slate-700 bg-slate-900/60'
      }`}
    >
      <p className="font-mono text-[10px] uppercase text-slate-400">{top}</p>
      <p className="text-sm text-slate-100">{main}</p>
      <p className="text-[10px] text-slate-500">{sub}</p>
    </div>
  );
}

function MelodicMap({
  config,
  side,
  lastEvent,
}: {
  config: MelodicConfig;
  side: JoyConSide;
  lastEvent: RoutedEvent | null;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {DEGREE_BUTTONS[side].map((button, index) => (
        <Cell
          key={button}
          top={button}
          main={midiToName(computeDegreeMidi(config, index))}
          sub={`+SR ${midiToName(computeDegreeMidi(config, index + REGISTER_SHIFT))}`}
          active={lastEvent?.event.key.endsWith(`:${button}`) ?? false}
        />
      ))}
    </div>
  );
}

function PadMap({
  config,
  side,
  lastEvent,
}: {
  config: DrumPadConfig;
  side: JoyConSide;
  lastEvent: RoutedEvent | null;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {DEGREE_BUTTONS[side].map((button, index) => (
        <Cell
          key={button}
          top={button}
          main={voiceLabel(config.pads[index])}
          sub={`+SR ${voiceLabel(config.shiftedPads[index])}`}
          active={lastEvent?.event.key.endsWith(`:${button}`) ?? false}
        />
      ))}
    </div>
  );
}

function AirMap({ config, activeZone }: { config: AirDrumConfig; activeZone: number | null }) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {config.zones.map((voice, index) => (
        <Cell
          key={index}
          top={index === 0 ? 'far left' : index === config.zones.length - 1 ? 'far right' : `zone ${index + 1}`}
          main={voiceLabel(voice)}
          sub={`+SR ${voiceLabel(config.shiftedZones[index])}`}
          active={activeZone === index}
        />
      ))}
    </div>
  );
}

const LEGENDS: Record<string, [string, string][]> = {
  melodic: [
    ['SR / L / R', 'Shift up four scale degrees'],
    ['SL / ZL / ZR', 'Sustain, like a piano pedal'],
    ['− / +', 'Octave down / up'],
    ['Stick click', 'Hold, then point the stick to change key'],
    ['Stick ←→', 'Pitch bend'],
    ['Stick ↑↓', 'Filter brightness'],
    ['Tilt', 'Vibrato depth'],
    ['Flick on press', 'Note velocity'],
    ['Home / Capture', 'Next instrument'],
  ],
  drumPads: [
    ['SR / L / R', 'Second row of pads'],
    ['Flick on press', 'Hit harder'],
    ['Home / Capture', 'Next instrument'],
  ],
  airDrums: [
    ['Strike down', 'Hit the drum you are aimed at'],
    ['Roll ←→', 'Pick the drum'],
    ['SR / L / R', 'Second row of drums'],
    ['Swing harder', 'Hit harder'],
    ['Home / Capture', 'Next instrument'],
  ],
};

export function KeymapPanel({
  instrumentId,
  instrumentLabel,
  side,
  melodicConfig,
  drumPadConfig,
  airDrumConfig,
  activeZone,
  lastEvent,
}: {
  instrumentId: string | null;
  instrumentLabel: string;
  side: JoyConSide;
  melodicConfig: MelodicConfig;
  drumPadConfig: DrumPadConfig;
  airDrumConfig: AirDrumConfig;
  activeZone: number | null;
  lastEvent: RoutedEvent | null;
}) {
  if (!instrumentId) {
    return (
      <Panel title="Keymap" subtitle="Shows what each control does on the instrument in your hand.">
        <p className="text-xs text-slate-500">Connect a controller to see its keymap.</p>
      </Panel>
    );
  }

  return (
    <Panel title="Keymap" subtitle={`${instrumentLabel} · ${SIDE_LABEL[side]}`}>
      {instrumentId === 'melodic' && <MelodicMap config={melodicConfig} side={side} lastEvent={lastEvent} />}
      {instrumentId === 'drumPads' && <PadMap config={drumPadConfig} side={side} lastEvent={lastEvent} />}
      {instrumentId === 'airDrums' && <AirMap config={airDrumConfig} activeZone={activeZone} />}

      <dl className="mt-4 space-y-1 border-t border-slate-700 pt-3 text-[11px]">
        {(LEGENDS[instrumentId] ?? []).map(([control, meaning]) => (
          <div key={control} className="flex gap-2">
            <dt className="w-28 shrink-0 font-mono text-slate-400">{control}</dt>
            <dd className="text-slate-500">{meaning}</dd>
          </div>
        ))}
      </dl>

      {lastEvent && (
        <p className="mt-3 rounded bg-slate-900/70 px-3 py-2 text-xs text-slate-300">
          Last hit{' '}
          <span className="font-mono text-emerald-300">
            {lastEvent.event.midi !== undefined ? midiToName(lastEvent.event.midi) : lastEvent.event.voice}
          </span>{' '}
          · velocity {lastEvent.event.velocity.toFixed(2)}
        </p>
      )}
    </Panel>
  );
}
