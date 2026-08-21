import type { MidiPortInfo } from '../lib/midi/output';
import { Panel, Select, Slider, Toggle } from './controls';

export function OutputPanel({
  masterVolume,
  rumble,
  midiSupported,
  midiPorts,
  midiPortId,
  onMasterVolume,
  onRumble,
  onEnableMidi,
  onSelectMidiPort,
  onPanic,
}: {
  masterVolume: number;
  rumble: boolean;
  midiSupported: boolean;
  midiPorts: MidiPortInfo[];
  midiPortId: string | null;
  onMasterVolume: (value: number) => void;
  onRumble: (value: boolean) => void;
  onEnableMidi: () => void;
  onSelectMidiPort: (id: string | null) => void;
  onPanic: () => void;
}) {
  return (
    <Panel title="Output" subtitle="Overall level, haptics, and where the notes go.">
      <Slider label="Master volume" value={masterVolume} min={0} max={1} onChange={onMasterVolume} />

      <div className="mt-3">
        <Toggle
          label="Rumble on every hit"
          hint="Haptic feedback in the palm, useful for playing without looking."
          checked={rumble}
          onChange={onRumble}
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
            <p className="mt-1 text-[11px] text-slate-500">
              Melody goes out on channel 1, drums on channel 10 using the General MIDI key map.
            </p>
          </div>
        )}
      </div>

      <button
        onClick={onPanic}
        className="mt-4 w-full rounded border border-slate-600 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
      >
        All notes off
      </button>
    </Panel>
  );
}
