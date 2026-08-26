import { PITCH_CLASS_NAMES } from '../lib/listen/chroma';
import type { ListenState, MicDevice } from '../lib/listen/analyzer';
import { Meter, Panel, Select, Toggle } from './controls';

/** Twelve bars of what is sounding, strongest highlighted. */
function Chromagram({ chroma, strongest, active }: { chroma: number[]; strongest: number; active: boolean }) {
  return (
    <div className="flex h-28 items-end gap-1">
      {chroma.map((value, index) => {
        const isStrongest = active && index === strongest && value > 0.05;
        const isAccidental = PITCH_CLASS_NAMES[index].includes('#');
        return (
          <div key={index} className="flex flex-1 flex-col items-center gap-1">
            <div className="flex h-24 w-full items-end rounded-sm bg-slate-900/70">
              <div
                className={`w-full rounded-sm transition-[height] duration-75 ${
                  isStrongest ? 'bg-emerald-400' : isAccidental ? 'bg-slate-600' : 'bg-sky-500/70'
                }`}
                style={{ height: `${Math.max(2, Math.min(1, value) * 100)}%` }}
              />
            </div>
            <span className={`font-mono text-[9px] ${isStrongest ? 'text-emerald-300' : 'text-slate-500'}`}>
              {PITCH_CLASS_NAMES[index]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function ListenPanel({
  supported,
  active,
  state,
  devices,
  deviceId,
  echoCancellation,
  onStart,
  onStop,
  onEchoCancellation,
}: {
  supported: boolean;
  active: boolean;
  state: ListenState;
  devices: MicDevice[];
  deviceId: string | null;
  echoCancellation: boolean;
  onStart: (deviceId?: string) => void;
  onStop: () => void;
  onEchoCancellation: (value: boolean) => void;
}) {
  const tempo = state.tempo;
  const tempoReady = state.readiness >= 0.5;

  return (
    <Panel title="Listen" subtitle="What the room sounds like, as pitch content and tempo.">
      {!supported ? (
        <p className="text-xs text-slate-500">This browser cannot open a microphone.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {active ? (
              <button
                onClick={onStop}
                className="rounded border border-slate-600 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
              >
                Stop listening
              </button>
            ) : (
              <button
                onClick={() => onStart()}
                className="rounded bg-emerald-500 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-emerald-400"
              >
                Start listening
              </button>
            )}
          </div>

          {devices.length > 0 && (
            <div className="mt-3">
              <Select
                label="Input"
                value={deviceId ?? ''}
                options={[
                  { value: '', label: 'Default input' },
                  ...devices.map((device) => ({ value: device.deviceId, label: device.label })),
                ]}
                onChange={(value) => onStart(value === '' ? undefined : value)}
              />
            </div>
          )}

          <div className="mt-3">
            <Toggle
              label="Echo cancellation"
              hint="Off gives truer pitch, but the app may hear its own output. Turn on if you play through speakers."
              checked={echoCancellation}
              onChange={onEchoCancellation}
            />
          </div>

          <div className="mt-4 border-t border-slate-700 pt-3">
            <Meter label="Input level" value={state.level} tone={state.level > 0.9 ? 'amber' : 'sky'} />
            {active && state.level < 0.02 && (
              <p className="mt-1 text-[10px] text-amber-300/80">
                Almost no signal. Check the input is the right one and turn it up.
              </p>
            )}
          </div>

          <div className="mt-4 border-t border-slate-700 pt-3">
            <p className="mb-2 text-xs font-medium text-slate-300">Pitch content</p>
            <Chromagram chroma={state.chroma} strongest={state.strongest} active={active} />
            <p className="mt-2 text-[10px] text-slate-500">
              Every note sounding, folded into twelve pitch classes. The seven tallest bars are usually the key, and
              the strongest is often its root. Shown raw rather than guessed at, because relative majors and minors
              contain exactly the same notes and no algorithm can tell them apart from this alone.
            </p>
          </div>

          <div className="mt-4 border-t border-slate-700 pt-3">
            <p className="text-xs font-medium text-slate-300">Tempo</p>
            {!active ? (
              <p className="mt-1 text-[11px] text-slate-500">Start listening to estimate tempo.</p>
            ) : !tempoReady ? (
              <>
                <p className="mt-1 text-[11px] text-slate-500">Listening... needs a few seconds of playing.</p>
                <div className="mt-1">
                  <Meter label="" value={state.readiness} />
                </div>
              </>
            ) : tempo ? (
              <>
                <p className="mt-1 text-2xl font-semibold text-slate-100">
                  {Math.round(tempo.bpm)}
                  <span className="ml-1 text-xs font-normal text-slate-500">BPM</span>
                </p>
                <div className="mt-1">
                  <Meter
                    label="Confidence"
                    value={tempo.confidence}
                    tone={tempo.confidence > 0.4 ? 'emerald' : 'amber'}
                  />
                </div>
                {tempo.confidence < 0.25 && (
                  <p className="mt-1 text-[10px] text-slate-500">
                    Low confidence. Steady percussion helps; sustained chords alone give it little to lock onto.
                  </p>
                )}
              </>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">No steady pulse found yet.</p>
            )}
          </div>
        </>
      )}
    </Panel>
  );
}
