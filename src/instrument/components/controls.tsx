import type { ReactNode } from 'react';

export function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-700 bg-slate-800/60 p-4">
      <header className="mb-3">
        <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-400">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono text-slate-400">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number.parseFloat(event.target.value))}
        className="mt-1 w-full accent-emerald-400"
      />
    </label>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-xs text-slate-300">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 accent-emerald-400"
      />
      <span>
        {label}
        {hint && <span className="block text-slate-500">{hint}</span>}
      </span>
    </label>
  );
}

export function Select<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="block text-xs">
      <span className="text-slate-300">{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
        className="mt-1 w-full rounded border border-slate-600 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Horizontal meter for a 0..1 signal. */
export function Meter({ label, value, tone = 'emerald' }: { label: string; value: number; tone?: 'emerald' | 'sky' | 'amber' }) {
  const width = `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
  const colors = { emerald: 'bg-emerald-400', sky: 'bg-sky-400', amber: 'bg-amber-400' };
  return (
    <div>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{label}</span>
        <span className="font-mono">{value.toFixed(2)}</span>
      </div>
      <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-slate-700">
        <div className={`h-full ${colors[tone]} transition-[width] duration-75`} style={{ width }} />
      </div>
    </div>
  );
}

/** Bipolar meter for a -1..1 signal, centred at rest. */
export function BipolarMeter({ label, value }: { label: string; value: number }) {
  const clamped = Math.max(-1, Math.min(1, value));
  const width = `${Math.abs(clamped) * 50}%`;
  const left = clamped >= 0 ? '50%' : `${50 - Math.abs(clamped) * 50}%`;
  return (
    <div>
      <div className="flex justify-between text-[10px] text-slate-400">
        <span>{label}</span>
        <span className="font-mono">{clamped.toFixed(2)}</span>
      </div>
      <div className="relative mt-0.5 h-1.5 rounded-full bg-slate-700">
        <div className="absolute inset-y-0 left-1/2 w-px bg-slate-500" />
        <div className="absolute inset-y-0 rounded-full bg-sky-400 transition-[width,left] duration-75" style={{ width, left }} />
      </div>
    </div>
  );
}
