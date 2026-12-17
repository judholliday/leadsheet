import { useState } from 'react';
import type { Measure, MeasureForm } from '../../types';
import { MAX_ENDING, MAX_LYRICS_LENGTH, MAX_REPEAT_TIMES, MAX_SECTION_LENGTH, SECTION_SUGGESTIONS } from '../../lib/sheet/form';

interface BarFormControlsProps {
  measure: Measure;
  onChange: (updates: Partial<MeasureForm>) => void;
}

/** Section label, repeat signs and ending for one bar. Changes apply at once. */
export function BarFormControls({ measure, onChange }: BarFormControlsProps) {
  // Kept here so spaces typed mid-word survive (the store trims the label).
  const [section, setSection] = useState(measure.section ?? '');
  const [lyrics, setLyrics] = useState(measure.lyrics ?? '');

  return (
    <fieldset className="flex flex-col gap-2 border-t border-gray-200 pt-2 text-xs text-gray-700">
      <legend className="sr-only">Song form</legend>
      <label className="flex items-center gap-2">
        <span className="w-14 font-semibold text-gray-600">Section</span>
        <input
          type="text"
          list="section-suggestions"
          value={section}
          maxLength={MAX_SECTION_LENGTH}
          onChange={(e) => {
            setSection(e.target.value);
            onChange({ section: e.target.value });
          }}
          placeholder="e.g. Verse, Chorus, A"
          className="flex-1 px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-green-500"
        />
        <datalist id="section-suggestions">
          {SECTION_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </label>

      <label className="flex items-center gap-2">
        <span className="w-14 font-semibold text-gray-600">Lyrics</span>
        <input
          type="text"
          value={lyrics}
          maxLength={MAX_LYRICS_LENGTH}
          onChange={(e) => {
            setLyrics(e.target.value);
            onChange({ lyrics: e.target.value });
          }}
          placeholder="Words sung in this bar"
          className="flex-1 px-2 py-1 border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-green-500"
        />
      </label>

      <div className="flex items-center gap-2">
        <span className="w-14 font-semibold text-gray-600">Repeat</span>
        <label className="flex items-center gap-1" title="A repeat starts at the beginning of this bar">
          <input
            type="checkbox"
            checked={!!measure.repeatStart}
            onChange={(e) => onChange({ repeatStart: e.target.checked })}
          />
          Start <span className="font-mono font-bold">|:</span>
        </label>
        <label className="flex items-center gap-1" title="Go back to the repeat start at the end of this bar">
          <input
            type="checkbox"
            checked={!!measure.repeatEnd}
            onChange={(e) => onChange({ repeatEnd: e.target.checked ? 2 : undefined })}
          />
          End <span className="font-mono font-bold">:|</span>
        </label>
        {measure.repeatEnd && (
          <label className="flex items-center gap-1">
            play
            <select
              value={measure.repeatEnd}
              onChange={(e) => onChange({ repeatEnd: Number(e.target.value) })}
              className="border border-gray-300 rounded px-1 py-0.5"
            >
              {Array.from({ length: MAX_REPEAT_TIMES - 1 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n}>
                  {n}×
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <label className="flex items-center gap-2" title="Bars under ending N are played only on pass N of the repeat">
        <span className="w-14 font-semibold text-gray-600">Ending</span>
        <select
          value={measure.ending ?? 0}
          onChange={(e) => onChange({ ending: Number(e.target.value) || undefined })}
          className="border border-gray-300 rounded px-1 py-0.5"
        >
          <option value={0}>None</option>
          {Array.from({ length: MAX_ENDING }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {ordinal(n)} ending
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}

function ordinal(n: number): string {
  return ['1st', '2nd', '3rd', '4th'][n - 1] ?? `${n}th`;
}
