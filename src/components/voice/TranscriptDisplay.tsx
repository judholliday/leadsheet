import { useLeadSheetStore } from '../../store/leadSheetStore';
import { useShallow } from 'zustand/react/shallow';

export function TranscriptDisplay() {
  const { transcript } = useLeadSheetStore(useShallow((s) => ({ transcript: s.transcript })));

  if (!transcript) return null;

  return (
    <div className="bg-gray-100 rounded p-3">
      <div className="text-xs text-gray-500 mb-1">Last recognized:</div>
      <div className="text-sm">{transcript}</div>
    </div>
  );
}
