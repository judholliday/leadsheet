import { useLeadSheetStore } from '../../store/leadSheetStore';
import { Measure } from './Measure';

interface LeadSheetProps {
  onChordSelect: (chordName: string) => void;
}

export function LeadSheet({ onChordSelect }: LeadSheetProps) {
  const {
    leadSheet,
    currentMeasureIndex,
    setCurrentMeasureIndex,
    updateChord,
    removeChord,
    removeMeasure,
  } = useLeadSheetStore();

  const { measures, timeSignature } = leadSheet;
  const maxBeats = timeSignature.beats;

  return (
    <div className="p-6">
      <div className="grid grid-cols-4 gap-4">
        {measures.map((measure, index) => (
          <Measure
            key={measure.id}
            measure={measure}
            measureIndex={index}
            maxBeats={maxBeats}
            isActive={index === currentMeasureIndex}
            onChordUpdate={(chordId, updates) => updateChord(index, chordId, updates)}
            onChordRemove={(chordId) => removeChord(index, chordId)}
            onChordSelect={onChordSelect}
            onMeasureClick={() => setCurrentMeasureIndex(index)}
            onRemove={() => removeMeasure(index)}
          />
        ))}
      </div>
    </div>
  );
}
