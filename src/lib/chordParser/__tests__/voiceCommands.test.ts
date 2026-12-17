import { describe, expect, it } from 'vitest';
import { parseCommand } from '../voiceCommands';

describe('parseCommand', () => {
  it.each([
    ['undo', { type: 'undo' }],
    ['Undo that.', { type: 'undo' }],
    ['redo', { type: 'redo' }],
    ['delete that', { type: 'deleteLast' }],
    ['scratch that', { type: 'deleteLast' }],
    ['remove the last chord', { type: 'deleteLast' }],
    ['add a bar', { type: 'addBar' }],
    ['play', { type: 'play' }],
    ['Stop.', { type: 'stop' }],
    ['pause', { type: 'stop' }],
    ['what can I say', { type: 'help' }],
    ['tempo 90', { type: 'tempo', bpm: 90 }],
    ['set the tempo to 120', { type: 'tempo', bpm: 120 }],
    ['tempo ninety five', { type: 'tempo', bpm: 95 }],
    ['80 bpm', { type: 'tempo', bpm: 80 }],
    ['tempo one twenty', { type: 'tempo', bpm: 120 }],
    ['tempo one hundred and twenty', { type: 'tempo', bpm: 120 }],
    ['set the tempo to a hundred', { type: 'tempo', bpm: 100 }],
    ['one forty bpm', { type: 'tempo', bpm: 140 }],
    ['faster', { type: 'tempoBy', change: 10 }],
    ['slow down', { type: 'tempoBy', change: -10 }],
    ['transpose up', { type: 'transpose', semitones: 1 }],
    ['transpose up a whole step', { type: 'transpose', semitones: 2 }],
    ['transpose down 3 half steps', { type: 'transpose', semitones: -3 }],
    ['transpose down two', { type: 'transpose', semitones: -2 }],
    ['transpose to D', { type: 'transposeTo', key: 'D' }],
    ['transpose to the key of B flat', { type: 'transposeTo', key: 'Bb' }],
    ['capo 2', { type: 'capo', fret: 2 }],
    ['put the capo on three', { type: 'capo', fret: 3 }],
    ['no capo', { type: 'capo', fret: 0 }],
    ['chorus', { type: 'section', label: 'Chorus' }],
    ['verse 2', { type: 'section', label: 'Verse 2' }],
    ['pre-chorus', { type: 'section', label: 'Pre-Chorus' }],
    ['section big finish', { type: 'section', label: 'Big Finish' }],
    ['key of G', { type: 'key', key: 'G' }],
    ['three four time', { type: 'time', time: { beats: 3, noteValue: 4 } }],
  ])('%s', (text, expected) => {
    expect(parseCommand(text)).toEqual(expected);
  });

  it.each(['C for two beats', 'G D E minor C', 'A minor', 'tempo 500', 'capo 15', 'hello'])(
    'leaves "%s" alone',
    (text) => {
      expect(parseCommand(text)).toBeNull();
    }
  );
});
