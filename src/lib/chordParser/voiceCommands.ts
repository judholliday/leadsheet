/**
 * Spoken commands other than chords: "undo", "play", "tempo 90",
 * "transpose up a whole step", "capo 2", "chorus", "key of D".
 */
import type { TimeSignature } from '../../types';
import { parseVoiceCommand, toKeySignature } from '.';
import { toWords } from './spoken';
import { MAX_SECTION_LENGTH } from '../sheet/form';

export type VoiceCommand =
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'deleteLast' }
  | { type: 'addBar' }
  | { type: 'play' }
  | { type: 'stop' }
  | { type: 'help' }
  | { type: 'tempo'; bpm: number }
  /** A change from the current tempo, when someone says "faster" or "slower". */
  | { type: 'tempoBy'; change: number }
  | { type: 'transpose'; semitones: number }
  | { type: 'transposeTo'; key: string }
  | { type: 'capo'; fret: number }
  | { type: 'section'; label: string }
  | { type: 'key'; key: string }
  | { type: 'time'; time: TimeSignature };

export const MIN_TEMPO = 30;
export const MAX_TEMPO = 300;

/** Shown when someone asks what they can say. */
export const VOICE_HELP =
  'Chords: "C for two beats", "G seven, one bar", "two bars of A minor", "C then G then F". ' +
  'Also: "undo", "redo", "delete that", "add a bar", "play", "stop", "tempo 90", "faster", ' +
  '"transpose up a whole step", "transpose to D", "capo 2", "no capo", "key of G", "3/4 time", "verse", "chorus".';

const SECTIONS: Record<string, string> = {
  intro: 'Intro', verse: 'Verse', 'pre chorus': 'Pre-Chorus', prechorus: 'Pre-Chorus', chorus: 'Chorus',
  bridge: 'Bridge', solo: 'Solo', outro: 'Outro', instrumental: 'Instrumental', interlude: 'Interlude',
  tag: 'Tag', ending: 'Ending', coda: 'Coda', refrain: 'Refrain',
};

const capitalize = (text: string) => text.replace(/\b\w/g, (c) => c.toUpperCase());

/** The command in a whole phrase, or null if the phrase isn't one (it may be chords). */
export function parseCommand(text: string): VoiceCommand | null {
  const said = toWords(text).join(' ');
  if (!said) return null;

  if (/^(undo|undo that|go back)$/.test(said)) return { type: 'undo' };
  if (/^redo( that)?$/.test(said)) return { type: 'redo' };
  if (/^(delete|remove|erase|scratch|cancel)( that| the last chord| last chord| the last one| last one)?$/.test(said)) {
    return { type: 'deleteLast' };
  }
  if (/^(add|new|empty)( an?)?( empty| new)? (bar|measure)$/.test(said)) return { type: 'addBar' };
  if (/^(play|play it|play that|play the song|start|start playing|play back|playback)$/.test(said)) return { type: 'play' };
  if (/^(stop|stop it|stop playing|pause)$/.test(said)) return { type: 'stop' };
  if (/^(help|what can i say|commands|voice commands)$/.test(said)) return { type: 'help' };

  // Tempos are often said in two parts: "one twenty" is 120.
  let m = said.match(/^(?:set )?(?:the )?(?:tempo|speed|bpm)(?: to| at| is| of)? (\d+)(?: (\d\d))?(?: bpm| beats per minute)?$/) ??
    said.match(/^(\d+)(?: (\d\d))? (?:bpm|beats per minute)$/);
  if (m) {
    const bpm = m[2] && Number(m[1]) <= 2 ? Number(m[1]) * 100 + Number(m[2]) : m[2] ? NaN : Number(m[1]);
    return bpm >= MIN_TEMPO && bpm <= MAX_TEMPO ? { type: 'tempo', bpm } : null;
  }
  if (/^(faster|speed up|a bit faster|little faster|a little faster)$/.test(said)) return { type: 'tempoBy', change: 10 };
  if (/^(slower|slow down|a bit slower|little slower|a little slower)$/.test(said)) return { type: 'tempoBy', change: -10 };

  // "transpose up", "transpose down 2", "transpose up a whole step", "transpose down 3 half steps"
  m = said.match(/^transpose (up|down)(?: by)?(?: (an?|\d+))?(?: (half steps?|semitones?|whole steps?|steps?|tones?))?$/);
  if (m) {
    const count = m[2] && /^\d+$/.test(m[2]) ? Number(m[2]) : 1;
    const whole = !!m[3] && /^(whole|step|tone)/.test(m[3]);
    const semitones = count * (whole ? 2 : 1);
    if (semitones < 1 || semitones > 11) return null;
    return { type: 'transpose', semitones: m[1] === 'up' ? semitones : -semitones };
  }
  m = said.match(/^transpose (?:it )?to(?: the)?(?: key of)? ([a-g])(?: (sharp|flat|#|b))?(?: (major|minor))?$/);
  if (m) {
    const tonic = m[1].toUpperCase() + (m[2] === 'sharp' || m[2] === '#' ? '#' : m[2] === 'flat' || m[2] === 'b' ? 'b' : '');
    const key = toKeySignature(tonic, m[3] === 'minor');
    return key ? { type: 'transposeTo', key } : null;
  }

  if (/^(no capo|remove (?:the )?capo|capo off|take (?:the )?capo off)$/.test(said)) return { type: 'capo', fret: 0 };
  m = said.match(/^(?:put (?:the )?)?capo(?: on)?(?: fret)? (\d+)$/);
  if (m) {
    const fret = Number(m[1]);
    return fret >= 1 && fret <= 11 ? { type: 'capo', fret } : null;
  }

  m = said.match(/^(?:section |new section |start (?:the )?)?(.+?)( \d+)?$/);
  if (m && SECTIONS[m[1]]) return { type: 'section', label: SECTIONS[m[1]] + (m[2] ?? '') };
  m = said.match(/^(?:section|label) (.+)$/);
  if (m) return { type: 'section', label: capitalize(m[1]).slice(0, MAX_SECTION_LENGTH) };

  const other = parseVoiceCommand(said);
  if (other?.type === 'key') return { type: 'key', key: other.value as string };
  if (other?.type === 'time') return { type: 'time', time: other.value as TimeSignature };
  return null;
}
