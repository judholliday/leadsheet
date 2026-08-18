import type { ConnectedController } from '../lib/joycon/connection';
import { Panel } from './controls';

export function ConnectPanel({
  webHidSupported,
  controllers,
  audioReady,
  error,
  onConnect,
  onPanic,
}: {
  webHidSupported: boolean;
  controllers: ConnectedController[];
  audioReady: boolean;
  error: string | null;
  onConnect: () => void;
  onPanic: () => void;
}) {
  return (
    <Panel title="Controllers" subtitle="Joy-Cons connect over Bluetooth, then pair here via WebHID.">
      {!webHidSupported && (
        <p className="mb-3 rounded border border-amber-600/50 bg-amber-950/40 p-2 text-xs text-amber-200">
          This browser has no WebHID support, so the Joy-Cons cannot be reached. Chrome or Edge is required.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          onClick={onConnect}
          disabled={!webHidSupported}
          className="rounded bg-emerald-500 px-3 py-1.5 text-sm font-medium text-slate-900 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Connect a Joy-Con
        </button>
        <button
          onClick={onPanic}
          className="rounded border border-slate-600 px-3 py-1.5 text-sm text-slate-200 hover:bg-slate-700"
        >
          All notes off
        </button>
      </div>

      <ol className="mt-3 space-y-1 text-xs text-slate-400">
        <li>1. Hold the small sync button on the Joy-Con rail until the lights run.</li>
        <li>2. Pair it in your operating system's Bluetooth settings.</li>
        <li>3. Click connect above and pick it from the browser prompt.</li>
      </ol>

      <div className="mt-3 space-y-2">
        {controllers.length === 0 ? (
          <p className="text-xs text-slate-500">No controllers connected yet.</p>
        ) : (
          controllers.map((controller) => (
            <div
              key={controller.id}
              className="flex items-center justify-between rounded border border-slate-700 bg-slate-900/60 px-3 py-2"
            >
              <div>
                <p className="text-sm text-slate-100">{controller.productName}</p>
                <p className="text-[11px] text-slate-500">
                  Player {controller.id + 1} · {controller.side === 'unknown' ? 'generic' : `${controller.side} side`}
                </p>
              </div>
              <span className="rounded bg-slate-700 px-2 py-0.5 text-[11px] text-slate-300">
                {controller.battery ?? 'battery unknown'}
              </span>
            </div>
          ))
        )}
      </div>

      {!audioReady && (
        <p className="mt-3 text-xs text-slate-500">
          Audio starts on your first click, because browsers refuse to open an audio context without a gesture.
        </p>
      )}

      {error && (
        <p className="mt-3 rounded border border-red-700/60 bg-red-950/40 p-2 text-xs text-red-200">{error}</p>
      )}
    </Panel>
  );
}
