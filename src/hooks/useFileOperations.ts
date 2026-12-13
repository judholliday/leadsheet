import { useCallback, useRef } from 'react';
import { useLeadSheetStore } from '../store/leadSheetStore';
import { useAudioStore } from '../store/audioStore';
import type { LeadSheet } from '../types';

interface LeadSheetFile {
  version: 1;
  leadSheet: LeadSheet;
  voicingState: Record<string, number>;
}

export function useFileOperations(
  voicingState: Record<string, number>,
  setVoicingState: (state: Record<string, number>) => void
) {
  const { leadSheet, loadLeadSheet } = useLeadSheetStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const saveFile = useCallback(() => {
    const fileData: LeadSheetFile = {
      version: 1,
      leadSheet,
      voicingState,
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
  }, [leadSheet, voicingState]);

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
          const data = JSON.parse(text) as LeadSheetFile;

          // Validate structure
          if (!data.leadSheet || !data.leadSheet.measures) {
            throw new Error('Invalid file format');
          }

          loadLeadSheet(data.leadSheet);
          // A loaded sheet has no recording behind it.
          useAudioStore.getState().setSource(null);
          if (data.voicingState) {
            setVoicingState(data.voicingState);
          }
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
  }, [loadLeadSheet, setVoicingState]);

  return {
    saveFile,
    loadFile,
  };
}
