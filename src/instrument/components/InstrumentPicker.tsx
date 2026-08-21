import type { InstrumentInfo } from '../hooks/useInstrument';
import type { ConnectedController } from '../lib/joycon/connection';
import { Panel, Select } from './controls';

/**
 * Per-controller instrument assignment. Each hand chooses independently, so
 * one Joy-Con can play drums while the other plays the synth.
 */
export function InstrumentPicker({
  controllers,
  instruments,
  assignments,
  onAssign,
}: {
  controllers: ConnectedController[];
  instruments: InstrumentInfo[];
  assignments: Record<number, string>;
  onAssign: (controllerId: number, instrumentId: string) => void;
}) {
  return (
    <Panel title="Instruments" subtitle="Each hand plays whatever you give it.">
      {controllers.length === 0 ? (
        <p className="text-xs text-slate-500">
          Connect a controller to assign it an instrument. Left hand starts on drums, right hand on the synth.
        </p>
      ) : (
        <div className="space-y-3">
          {controllers.map((controller) => {
            const assigned = assignments[controller.id];
            const info = instruments.find((item) => item.id === assigned);
            return (
              <div key={controller.id} className="rounded border border-slate-700 bg-slate-900/50 p-3">
                <p className="mb-2 text-xs text-slate-400">
                  {controller.productName} · Player {controller.id + 1}
                </p>
                <Select
                  label="Playing"
                  value={assigned ?? ''}
                  options={instruments.map((item) => ({ value: item.id, label: item.label }))}
                  onChange={(value) => onAssign(controller.id, value)}
                />
                {info && <p className="mt-1 text-[11px] text-slate-500">{info.description}</p>}
              </div>
            );
          })}
          <p className="text-[11px] text-slate-500">
            Home (right) or Capture (left) cycles instruments without touching the keyboard. The player LEDs show
            which one each hand is holding.
          </p>
        </div>
      )}
    </Panel>
  );
}
