import type { HapticPattern } from '../lib/haptics/patterns';
import { Panel, Slider, Toggle } from './controls';

/**
 * The haptic vocabulary, laid out so each cue can be felt on demand. Cues are
 * grouped by what they are for, since the point of the vocabulary is that
 * different kinds of feedback stay distinguishable from each other.
 */
const GROUPS: { title: string; note: string; match: (id: string) => boolean }[] = [
  {
    title: 'While playing',
    note: 'Fires on every note or hit.',
    match: (id) => id === 'note' || id === 'drumHit',
  },
  {
    title: 'Choosing things',
    note: 'Confirms a change you made, without needing the screen.',
    match: (id) => id.startsWith('instrument.') || id === 'confirm' || id === 'reject' || id.startsWith('detent'),
  },
  {
    title: 'Keeping time',
    note: 'Reserved for the looper: a beat you can feel instead of hear.',
    match: (id) => id.startsWith('beat') || id === 'recordArm',
  },
];

export function HapticsPanel({
  enabled,
  intensity,
  patterns,
  canPreview,
  onEnabled,
  onIntensity,
  onPreview,
}: {
  enabled: boolean;
  intensity: number;
  patterns: HapticPattern[];
  canPreview: boolean;
  onEnabled: (value: boolean) => void;
  onIntensity: (value: number) => void;
  onPreview: (patternId: string) => void;
}) {
  return (
    <Panel title="Feel" subtitle="Vibration as an information channel, not just a buzz.">
      <Toggle label="Haptic feedback" checked={enabled} onChange={onEnabled} />

      <div className="mt-3">
        <Slider
          label="Strength"
          value={intensity}
          min={0}
          max={1}
          format={(value) => `${Math.round(value * 100)}%`}
          onChange={onIntensity}
        />
      </div>

      <p className="mt-3 text-[11px] text-slate-500">
        Cues differ by pitch, count, and rhythm rather than strength, because those are what you can actually tell
        apart through your palm. Switching instrument plays that instrument's number: one pulse for the first, two
        for the second, and so on.
      </p>

      {!canPreview && (
        <p className="mt-3 rounded border border-slate-700 bg-slate-900/60 p-2 text-[11px] text-slate-500">
          Connect a controller to feel these.
        </p>
      )}

      <div className="mt-4 space-y-4">
        {GROUPS.map((group) => {
          const items = patterns.filter((pattern) => group.match(pattern.id));
          if (items.length === 0) return null;
          return (
            <div key={group.title} className="border-t border-slate-700 pt-3">
              <p className="text-xs font-medium text-slate-300">{group.title}</p>
              <p className="mb-2 text-[10px] text-slate-500">{group.note}</p>
              <div className="space-y-1.5">
                {items.map((pattern) => (
                  <button
                    key={pattern.id}
                    onClick={() => onPreview(pattern.id)}
                    disabled={!canPreview || !enabled}
                    className="w-full rounded border border-slate-700 bg-slate-900/60 px-2.5 py-1.5 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-400/10 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-700 disabled:hover:bg-slate-900/60"
                  >
                    <span className="text-xs text-slate-200">{pattern.label}</span>
                    <span className="block text-[10px] text-slate-500">{pattern.description}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
