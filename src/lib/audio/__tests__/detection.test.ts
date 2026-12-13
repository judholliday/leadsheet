import { describe, expect, it } from 'vitest';
import { analyzeAudio, ANALYSIS_SAMPLE_RATE, changeTempo, keyLabel } from '../analysis';
import { buildMeasures } from '../toLeadSheet';
import { buildSchedule } from '../schedule';
import { renderSchedule } from '../guitarSynth';
import { DEMO_SONGS } from '../demoSongs';
import type { Measure } from '../../../types';

const SR = ANALYSIS_SAMPLE_RATE;

function expand(measures: Measure[]): string[] {
  return measures.flatMap((m) => m.chords.flatMap((c) => Array(c.beats).fill(c.name)));
}

/** Render a demo with a lead-in of silence and some background noise. */
function renderDemo(id: string, { leadIn = 0.7, noise = 0.01, tempoScale = 1 } = {}) {
  const demo = DEMO_SONGS.find((d) => d.id === id)!;
  const schedule = buildSchedule(demo.sheet, { tempo: demo.tempo * tempoScale, bass: true });
  const audio = renderSchedule(schedule, SR);
  const out = new Float32Array(audio.length + Math.floor(leadIn * SR));
  out.set(audio, Math.floor(leadIn * SR));
  let seed = 1;
  for (let i = 0; i < out.length; i++) {
    seed = (seed * 16807) % 2147483647;
    out[i] += (seed / 2147483647 - 0.5) * 2 * noise;
  }
  return { demo, audio: out };
}

function evaluate(id: string, opts?: Parameters<typeof renderDemo>[1]) {
  const { demo, audio } = renderDemo(id, opts);
  const result = analyzeAudio(audio, SR);
  const detected = buildMeasures(result, result.key.signature);
  const truth = expand(demo.sheet.measures);
  const got = expand(detected.measures);
  let correct = 0;
  for (let i = 0; i < truth.length; i++) if (got[i] === truth[i]) correct++;
  const summary = {
    tempo: Math.round(result.tempo),
    meter: detected.meter.beatsPerBar,
    key: keyLabel(result.key),
    accuracy: correct / truth.length,
    chords: detected.measures.map((m) => m.chords.map((c) => `${c.name}:${c.beats}`).join(' ')).join(' | '),
  };
  console.log(id, JSON.stringify(summary));
  return { demo, result, summary };
}

describe('audio chord detection on demo songs', () => {
  it('pop in G (4/4)', () => {
    const { demo, summary } = evaluate('pop-44');
    expect(Math.abs(summary.tempo - demo.tempo)).toBeLessThan(4);
    expect(summary.meter).toBe(4);
    expect(summary.key).toBe('G major');
    expect(summary.accuracy).toBeGreaterThan(0.9);
  });

  it('waltz in C (3/4)', () => {
    const { demo, summary } = evaluate('waltz-34');
    expect(Math.abs(summary.tempo - demo.tempo)).toBeLessThan(4);
    expect(summary.meter).toBe(3);
    expect(summary.accuracy).toBeGreaterThan(0.85);
  });

  it('jazz turnaround in Bb (two chords per bar)', () => {
    const { demo, summary } = evaluate('jazz-44');
    expect(Math.abs(summary.tempo - demo.tempo)).toBeLessThan(4);
    expect(summary.meter).toBe(4);
    expect(summary.accuracy).toBeGreaterThan(0.7);
  });

  it('copes with a different tempo and more noise', () => {
    const { demo, summary } = evaluate('pop-44', { tempoScale: 1.3, noise: 0.03, leadIn: 1.3 });
    expect(Math.abs(summary.tempo - demo.tempo * 1.3)).toBeLessThan(5);
    expect(summary.accuracy).toBeGreaterThan(0.85);
  });
});

describe('review-step corrections', () => {
  it('can halve and re-double the tempo', () => {
    const { audio } = renderDemo('pop-44');
    const result = analyzeAudio(audio, SR);
    const half = changeTempo(result, 0.5);
    expect(Math.abs(half.tempo - result.tempo / 2)).toBeLessThan(3);
    const back = changeTempo(half, 2);
    expect(Math.abs(back.tempo - result.tempo)).toBeLessThan(3);
    const again = buildMeasures(back, back.key.signature);
    expect(again.measures.slice(0, 4).map((m) => m.chords[0]?.name)).toEqual(['G', 'Em', 'C', 'D']);
  });

  it('regroups beats when the user overrides the time signature', () => {
    const { audio } = renderDemo('waltz-34');
    const result = analyzeAudio(audio, SR);
    const asFour = buildMeasures(result, 'C', 4);
    expect(asFour.meter.beatsPerBar).toBe(4);
    for (const m of asFour.measures.slice(0, -1)) {
      expect(m.chords.reduce((s, c) => s + c.beats, 0)).toBe(4);
    }
  });
});
