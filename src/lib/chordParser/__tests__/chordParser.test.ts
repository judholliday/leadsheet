import { describe, expect, it } from 'vitest';
import { parseChordEntry, parseChordInput, parseChordList, parseVoiceCommand, toKeySignature } from '..';

describe('parseChordInput', () => {
  it.each([
    ['C', 'C', 4],
    ['C 4', 'C', 4],
    ['Gb 2', 'Gb', 2],
    ['Cmaj7 for 2', 'Cmaj7', 2],
    ['Cmaj7 for 2 beats', 'Cmaj7', 2],
    ['F 3 beats', 'F', 3],
    ['am', 'Am', 4],
    ['bb', 'Bb', 4],
    ['G7', 'G7', 4],
    ['G7 2', 'G7', 2],
    ['g 7', 'G7', 4],
    ['G 7 for 2', 'G7', 2],
    ['a minor 7', 'Am7', 4],
    ['a minor 7 for 2', 'Am7', 2],
    ['e flat major', 'Eb', 4],
    ['AM7', 'Amaj7', 4],
    ['CM', 'C', 4],
    ['Cmin7', 'Cm7', 4],
    ['C/E', 'C/E', 4],
    ['c/e 2', 'C/E', 2],
    ['Dm/F', 'Dm/F', 4],
    ['C6/9', 'C6/9', 4],
    ['F♯m', 'F#m', 4],
    ['Bbm7b5 for 1', 'Bbm7b5', 1],
  ])('%s -> %s for %i', (input, name, beats) => {
    expect(parseChordInput(input)).toEqual({ name, beats });
  });

  it('rejects things that are not chords, with a reason', () => {
    expect(parseChordInput('Xyz 4')).toBeNull();
    expect(parseChordEntry('Xyz 4')).toEqual({ error: expect.stringContaining('Xyz') });
    expect(parseChordEntry('H')).toHaveProperty('error');
  });

  it('rejects lengths outside 1 to 32 beats', () => {
    expect(parseChordEntry('C 0')).toEqual({ error: expect.stringContaining('1 to 32') });
    expect(parseChordEntry('C for 40')).toHaveProperty('error');
  });
});

describe('parseChordList', () => {
  it('reads a comma-separated list', () => {
    expect(parseChordList('C 4, Am 4, F 2, G 2')).toEqual({
      chords: [
        { name: 'C', beats: 4 },
        { name: 'Am', beats: 4 },
        { name: 'F', beats: 2 },
        { name: 'G', beats: 2 },
      ],
    });
  });

  it('names the entry that failed', () => {
    expect(parseChordList('C 4, Q 2')).toEqual({ error: expect.stringContaining('"Q 2"') });
    expect(parseChordList('C 4, G 0')).toEqual({ error: expect.stringMatching(/^G 0: /) });
  });
});

describe('parseVoiceCommand', () => {
  it.each([
    ['key of G', 'G'],
    ['key of B flat', 'Bb'],
    ['key of G sharp', 'Ab'],
    ['key of A sharp major', 'Bb'],
    ['key of E minor', 'G'],
    ['key of C sharp minor', 'E'],
  ])('%s -> key %s', (input, key) => {
    expect(parseVoiceCommand(input)).toEqual({ type: 'key', value: key });
  });

  it('reads time signatures it can show', () => {
    expect(parseVoiceCommand('3/4 time')).toEqual({ type: 'time', value: { beats: 3, noteValue: 4 } });
    expect(parseVoiceCommand('time signature 6 8')).toEqual({ type: 'time', value: { beats: 6, noteValue: 8 } });
    expect(parseVoiceCommand('time signature 5/4')).toBeNull();
  });

  it('leaves chords alone', () => {
    expect(parseVoiceCommand('C 4')).toBeNull();
    expect(parseVoiceCommand('G 7')).toBeNull();
  });

  it('maps keys onto the Key menu', () => {
    expect(toKeySignature('D#')).toBe('Eb');
    expect(toKeySignature('F#')).toBe('F#');
    expect(toKeySignature('X')).toBeNull();
  });
});
