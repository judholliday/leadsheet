import { useCallback, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLeadSheetStore } from '../store/leadSheetStore';
import { useAudioStore } from '../store/audioStore';
import { player } from '../lib/audio/player';
import { useVoicingStore, type CustomVoicings, type VoicingSelection } from '../store/voicingStore';
import type { LeadSheet } from '../types';

interface LeadSheetFile {
  version: 1;
  leadSheet: LeadSheet;
  voicingState: VoicingSelection;
  /** Added after version 1 shipped; absent in older files. */
  customVoicings?: CustomVoicings;
}

export function useFileOperations() {
  const { leadSheet, loadLeadSheet } = useLeadSheetStore(
    useShallow((s) => ({
      leadSheet: s.leadSheet,
      loadLeadSheet: s.loadLeadSheet,
    }))
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const saveFile = useCallback(() => {
    const { selected, custom } = useVoicingStore.getState();
    const fileData: LeadSheetFile = {
      version: 1,
      leadSheet,
      voicingState: selected,
      customVoicings: custom,
    };

    const blob = new Blob([JSON.stringify(fileData, null, 2)], {
      type: 'application/json',
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${leadSheet.title.replace(/[^a-z0-9]/gi, '_')}.leadsheet.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [leadSheet]);

  const loadFile = useCallback(() => {
    // Create hidden file input
    if (!fileInputRef.current) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,.leadsheet.json';
      input.style.display = 'none';
      input.onchange = async (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (!file) return;

        try {
          const text = await file.text();
          const data = JSON.parse(text) as Partial<LeadSheetFile>;

          // Stop playback first: it belongs to the sheet being replaced.
          player.stop();
          if (!loadLeadSheet(data.leadSheet)) {
            throw new Error('Invalid file format');
          }
          // A loaded sheet has no recording behind it.
          useAudioStore.getState().setSource(null);
          useVoicingStore.getState().merge(data.voicingState, data.customVoicings);
        } catch (error) {
          console.error('Failed to load file:', error);
          alert('Failed to load file. Please make sure it\'s a valid lead sheet file.');
        }

        // Reset input value so same file can be loaded again
        (e.target as HTMLInputElement).value = '';
      };
      document.body.appendChild(input);
      fileInputRef.current = input;
    }

    fileInputRef.current.click();
  }, [loadLeadSheet]);

  return {
    saveFile,
    loadFile,
  };
}
