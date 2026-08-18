import { DEGREE_BUTTONS, REGISTER_SHIFT, computeDegreeMidi } from '../lib/mapping/engine';
import type { MappingConfig, NoteEvent } from '../lib/mapping/engine';
import { midiToName } from '../lib/music/scales';
import type { JoyConSide } from '../types';
import { Panel } from './controls';

const SIDE_LABEL: Record<JoyConSide, string> = {
  left: 'Left Joy-Con',
  right: 'Right Joy-Con',
  unknown: 'Generic controller',
};

function KeyRow({
  mapping,
  side,
  lastNote,
}: {
  mapping: MappingConfig;
  side: JoyConSide;
  lastNote: NoteEvent | null;
}) {
  const buttons = DEGREE_BUTTONS[side];

  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-slate-300">{SIDE_LABEL[side]}</p>
      <div className="grid grid-cols-4 gap-1.5">
        {buttons.map((button, index) => {
          const lowMidi = computeDegreeMidi(mapping, index);
          const highMidi = computeDegreeMidi(mapping, index + REGISTER_SHIFT);
          const isRecent = lastNote?.button === button;
          return (
            <div
              key={button}
              className={`rounded border px-2 py-1.5 text-center transition-colors ${
                isRecent ? 'border-emerald-400 bg-emerald-400/10' : 'border-slate-700 bg-slate-900/60'
              }`}
            >
              <p className="font-mono text-[10px] uppercase text-slate-400">{button}</p>
              <p className="text-sm text-slate-100">{midiToName(lowMidi)}</p>
              <p className="text-[10px] text-slate-500">+SR {midiToName(highMidi)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MappingGuide({ mapping, lastNote }: { mapping: MappingConfig; lastNote: NoteEvent | null }) {
  return (
    <Panel title="Keymap" subtitle="Four buttons per hand, doubled to a full octave by the shift button.">
      <div className="space-y-3">
        <KeyRow mapping={mapping} side="left" lastNote={lastNote} />
        <KeyRow mapping={mapping} side="right" lastNote={lastNote} />
      </div>

      <dl className="mt-4 space-y-1 border-t border-slate-700 pt-3 text-[11px]">
        {[
          ['SR / L / R', 'Shift up four scale degrees'],
          ['SL / ZL / ZR', 'Sustain, like a piano pedal'],
          ['− / +', 'Octave down / up'],
          ['Stick ←→', 'Pitch bend'],
          ['Stick ↑↓', 'Filter brightness'],
          ['Tilt', 'Vibrato depth'],
          ['Flick on press', 'Note velocity'],
        ].map(([control, meaning]) => (
          <div key={control} className="flex gap-2">
            <dt className="w-28 shrink-0 font-mono text-slate-400">{control}</dt>
            <dd className="text-slate-500">{meaning}</dd>
          </div>
        ))}
      </dl>

      {lastNote && (
        <p className="mt-3 rounded bg-slate-900/70 px-3 py-2 text-xs text-slate-300">
          Last note <span className="font-mono text-emerald-300">{midiToName(lastNote.midi)}</span> · degree{' '}
          {lastNote.degree + 1} · velocity {lastNote.velocity.toFixed(2)}
        </p>
      )}
    </Panel>
  );
}
