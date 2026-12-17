/**
 * Carry out a spoken command on the sheet, playback or history, and say what
 * happened (for the line under the voice button).
 */
import { useLeadSheetStore, DEFAULT_TEMPO } from '../../store/leadSheetStore';
import { useHistoryStore } from '../../store/historyStore';
import { useAudioStore } from '../../store/audioStore';
import { lastChord, nextChordBar } from '../../lib/sheet/layout';
import { semitonesBetween } from '../../lib/sheet/transpose';
import { MAX_TEMPO, MIN_TEMPO, VOICE_HELP, type VoiceCommand } from '../../lib/chordParser/voiceCommands';

export interface Feedback {
  ok: boolean;
  text: string;
}

export function runVoiceCommand(command: VoiceCommand): Feedback {
  const sheetStore = useLeadSheetStore.getState();
  const sheet = sheetStore.leadSheet;
  const history = useHistoryStore.getState();

  switch (command.type) {
    case 'undo':
      if (!history.past.length) return { ok: false, text: 'Nothing to undo' };
      history.undo();
      return { ok: true, text: 'Undone' };
    case 'redo':
      if (!history.future.length) return { ok: false, text: 'Nothing to redo' };
      history.redo();
      return { ok: true, text: 'Redone' };
    case 'deleteLast': {
      const last = lastChord(sheet.measures);
      if (!last) return { ok: false, text: 'No chords to delete' };
      sheetStore.removeChord(last.measureIndex, last.chord.id);
      return { ok: true, text: `Deleted ${last.chord.name}` };
    }
    case 'addBar':
      sheetStore.addMeasure();
      return { ok: true, text: `Added bar ${sheet.measures.length + 1}` };
    case 'play':
      if (!sheet.measures.some((m) => m.chords.length)) return { ok: false, text: 'Add some chords first' };
      useAudioStore.getState().requestPlayback('play');
      return { ok: true, text: 'Playing' };
    case 'stop':
      useAudioStore.getState().requestPlayback('stop');
      return { ok: true, text: 'Stopped' };
    case 'help':
      return { ok: true, text: VOICE_HELP };
    case 'tempo':
      sheetStore.setTempo(command.bpm);
      return { ok: true, text: `Tempo ${command.bpm}` };
    case 'tempoBy': {
      const bpm = Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, (sheet.tempo ?? DEFAULT_TEMPO) + command.change));
      sheetStore.setTempo(bpm);
      return { ok: true, text: `Tempo ${bpm}` };
    }
    case 'transpose':
      sheetStore.transpose(command.semitones);
      return { ok: true, text: `Transposed to ${useLeadSheetStore.getState().leadSheet.keySignature}` };
    case 'transposeTo':
      if (command.key === sheet.keySignature) return { ok: true, text: `Already in ${command.key}` };
      sheetStore.transpose(semitonesBetween(sheet.keySignature, command.key), command.key);
      return { ok: true, text: `Transposed to ${command.key}` };
    case 'capo':
      sheetStore.setCapo(command.fret);
      return { ok: true, text: command.fret ? `Capo ${command.fret}` : 'No capo' };
    case 'section': {
      let bar = nextChordBar(sheet.measures, sheet.timeSignature.beats);
      if (bar >= sheet.measures.length) {
        sheetStore.addMeasure();
        bar = useLeadSheetStore.getState().leadSheet.measures.length - 1;
      }
      sheetStore.setMeasureForm(bar, { section: command.label });
      return { ok: true, text: `${command.label} starts at bar ${bar + 1}` };
    }
    case 'key':
      sheetStore.setKeySignature(command.key);
      return { ok: true, text: `Key set to ${command.key}` };
    case 'time':
      sheetStore.setTimeSignature(command.time);
      return { ok: true, text: `Time set to ${command.time.beats}/${command.time.noteValue}` };
  }
}
