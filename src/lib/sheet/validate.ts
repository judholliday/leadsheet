/**
 * Check a lead sheet read from a file or from the autosave, filling in what
 * older versions left out. Returns null if it isn't a usable lead sheet, so a
 * bad file can be refused instead of breaking the page.
 */
import type { ChordEntry, LeadSheet, Measure } from '../../types';
import { KEY_SIGNATURES } from '../chordParser';
import { generateId, relayout } from './layout';
import { sanitizeForm } from './form';

const TIME_SIGNATURES = ['2/4', '3/4', '4/4', '6/8'];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function sanitizeLeadSheet(data: unknown): LeadSheet | null {
  if (!isObject(data) || !Array.isArray(data.measures)) return null;

  const ts = isObject(data.timeSignature) ? data.timeSignature : {};
  const timeSignature = TIME_SIGNATURES.includes(`${ts.beats}/${ts.noteValue}`)
    ? { beats: Number(ts.beats), noteValue: Number(ts.noteValue) }
    : { beats: 4, noteValue: 4 };

  const measures: Measure[] = [];
  for (const m of data.measures) {
    if (!isObject(m) || !Array.isArray(m.chords)) return null;
    const chords: ChordEntry[] = [];
    for (const c of m.chords) {
      if (!isObject(c) || typeof c.name !== 'string' || !c.name.trim()) return null;
      const beats = Number(c.beats);
      if (!Number.isFinite(beats) || beats < 1) return null;
      chords.push({
        id: typeof c.id === 'string' ? c.id : generateId(),
        name: c.name.trim(),
        beats: Math.round(beats),
        voicingIndex: Number.isInteger(c.voicingIndex) ? Number(c.voicingIndex) : 0,
        ...(c.tie === true ? { tie: true } : {}),
      });
    }
    measures.push({ ...sanitizeForm(m), id: typeof m.id === 'string' ? m.id : generateId(), chords });
  }
  if (measures.length === 0) measures.push({ id: generateId(), chords: [] });

  const key = typeof data.keySignature === 'string' && KEY_SIGNATURES.includes(data.keySignature) ? data.keySignature : 'C';
  const tempo = Number(data.tempo);
  const capo = Number(data.capo);

  return {
    title: typeof data.title === 'string' ? data.title : 'Untitled Lead Sheet',
    keySignature: key,
    timeSignature,
    ...(Number.isFinite(tempo) && tempo >= 30 && tempo <= 300 ? { tempo } : {}),
    ...(Number.isInteger(capo) && capo >= 1 && capo <= 11 ? { capo } : {}),
    // Re-cut the bars so none is longer than the time signature.
    measures: relayout(measures, timeSignature.beats, timeSignature.beats, true),
  };
}
