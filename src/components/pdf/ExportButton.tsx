import { useState } from 'react';
import { pdf } from '@react-pdf/renderer';
import { LeadSheetPDFDocument } from './PDFDocument';
import { useLeadSheetStore } from '../../store/leadSheetStore';
import { getSelectedPosition, useVoicingStore } from '../../store/voicingStore';

export function ExportButton() {
  const { leadSheet } = useLeadSheetStore();
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const { selected, custom } = useVoicingStore.getState();
      const blob = await pdf(
        <LeadSheetPDFDocument
          leadSheet={leadSheet}
          getPosition={(name) => getSelectedPosition(name, selected, custom)}
        />
      ).toBlob();

      // Create download link
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${leadSheet.title.replace(/[^a-z0-9]/gi, '_')}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export PDF:', error);
      alert('Failed to export PDF. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <button
      onClick={handleExport}
      disabled={isExporting}
      className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {isExporting ? 'Exporting...' : 'Export PDF'}
    </button>
  );
}
