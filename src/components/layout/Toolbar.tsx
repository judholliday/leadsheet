import { useLeadSheetStore } from '../../store/leadSheetStore';

interface ToolbarProps {
  onExportPDF: () => void;
  onSave: () => void;
  onLoad: () => void;
}

export function Toolbar({ onExportPDF, onSave, onLoad }: ToolbarProps) {
  const { addMeasure, resetLeadSheet } = useLeadSheetStore();

  return (
    <div className="bg-gray-50 border-b border-gray-200 px-6 py-2">
      <div className="flex items-center gap-2">
        <button
          onClick={addMeasure}
          className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          + Add Measure
        </button>

        <div className="w-px h-6 bg-gray-300 mx-2" />

        <button
          onClick={onSave}
          className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Save
        </button>

        <button
          onClick={onLoad}
          className="px-3 py-1.5 text-sm bg-white border border-gray-300 rounded hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Load
        </button>

        <button
          onClick={onExportPDF}
          className="px-3 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Export PDF
        </button>

        <div className="flex-1" />

        <button
          onClick={() => {
            if (confirm('Are you sure you want to start over? This will clear all your work.')) {
              resetLeadSheet();
            }
          }}
          className="px-3 py-1.5 text-sm text-red-600 bg-white border border-red-300 rounded hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500"
        >
          New
        </button>
      </div>
    </div>
  );
}
