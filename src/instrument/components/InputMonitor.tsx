import type { ConnectedController } from '../lib/joycon/connection';
import type { ButtonName, ControllerSnapshot } from '../types';
import { BipolarMeter, Meter, Panel } from './controls';

const DISPLAY_BUTTONS: ButtonName[] = [
  'up',
  'down',
  'left',
  'right',
  'x',
  'y',
  'a',
  'b',
  'l',
  'zl',
  'r',
  'zr',
  'sl',
  'sr',
  'minus',
  'plus',
  'stick',
];

function ButtonChip({ name, pressed }: { name: string; pressed: boolean }) {
  return (
    <span
      className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase transition-colors ${
        pressed ? 'bg-emerald-400 text-slate-900' : 'bg-slate-700/70 text-slate-500'
      }`}
    >
      {name}
    </span>
  );
}

/** 2D dot showing live stick position. */
function StickPad({ x, y }: { x: number; y: number }) {
  return (
    <div className="relative h-16 w-16 rounded-full border border-slate-600 bg-slate-900">
      <div className="absolute inset-x-0 top-1/2 h-px bg-slate-700" />
      <div className="absolute inset-y-0 left-1/2 w-px bg-slate-700" />
      <div
        className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400"
        style={{
          // Screen Y grows downward, so invert the stick's vertical axis.
          left: `${50 + x * 45}%`,
          top: `${50 - y * 45}%`,
        }}
      />
    </div>
  );
}

export function InputMonitor({
  controllers,
  snapshots,
}: {
  controllers: ConnectedController[];
  snapshots: Record<number, ControllerSnapshot>;
}) {
  return (
    <Panel title="Live input" subtitle="Everything the controller is reporting, at a glance.">
      {controllers.length === 0 ? (
        <p className="text-xs text-slate-500">Connect a controller to see its buttons, stick, and motion here.</p>
      ) : (
        <div className="space-y-4">
          {controllers.map((controller) => {
            const snapshot = snapshots[controller.id];
            if (!snapshot) {
              return (
                <p key={controller.id} className="text-xs text-slate-500">
                  Waiting for data from {controller.productName}...
                </p>
              );
            }
            return (
              <div key={controller.id} className="rounded border border-slate-700 bg-slate-900/50 p-3">
                <p className="mb-2 text-xs font-medium text-slate-300">
                  {controller.productName}
                  <span className="ml-2 text-slate-500">Player {controller.id + 1}</span>
                </p>

                <div className="flex flex-wrap gap-1">
                  {DISPLAY_BUTTONS.map((name) => (
                    <ButtonChip key={name} name={name} pressed={snapshot.buttons[name]} />
                  ))}
                </div>

                <div className="mt-3 flex gap-4">
                  <StickPad x={snapshot.stick.x} y={snapshot.stick.y} />
                  <div className="flex-1 space-y-1.5">
                    <BipolarMeter label="Stick X → pitch bend" value={snapshot.stick.x} />
                    <BipolarMeter label="Stick Y → filter" value={snapshot.stick.y} />
                    <Meter label="Shake → velocity" value={snapshot.shake} tone="amber" />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3 font-mono text-[10px] text-slate-500">
                  <div>
                    <p className="text-slate-400">Tilt°</p>
                    <p>α {snapshot.orientation.alpha.toFixed(0)}</p>
                    <p>β {snapshot.orientation.beta.toFixed(0)}</p>
                    <p>γ {snapshot.orientation.gamma.toFixed(0)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Accel g</p>
                    <p>x {snapshot.accel.x.toFixed(2)}</p>
                    <p>y {snapshot.accel.y.toFixed(2)}</p>
                    <p>z {snapshot.accel.z.toFixed(2)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Gyro °/s</p>
                    <p>x {snapshot.gyro.x.toFixed(0)}</p>
                    <p>y {snapshot.gyro.y.toFixed(0)}</p>
                    <p>z {snapshot.gyro.z.toFixed(0)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}
