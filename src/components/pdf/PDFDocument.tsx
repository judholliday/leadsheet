import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Svg,
  Line,
  Rect,
  Circle,
  Path,
} from '@react-pdf/renderer';
import type { LeadSheet, Measure as MeasureType } from '../../types';
import type { ChordPosition } from '../../lib/guitar';
import { diagramFretCount } from '../../lib/guitar/tab';

const styles = StyleSheet.create({
  page: {
    padding: 40,
    fontFamily: 'Helvetica',
  },
  header: {
    marginBottom: 10,
    borderBottom: '1pt solid #333',
    paddingBottom: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  metadata: {
    flexDirection: 'row',
    gap: 20,
    fontSize: 12,
    color: '#666',
  },
  diagramsSection: {
    marginTop: 10,
    marginBottom: 20,
    paddingTop: 10,
  },
  diagramsTitle: {
    fontSize: 12,
    fontWeight: 'bold',
    marginBottom: 10,
  },
  diagramsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 15,
  },
  diagramContainer: {
    alignItems: 'center',
    width: 80,
  },
  diagramTitle: {
    fontSize: 10,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  staffNotation: {
    marginTop: 20,
  },
});

interface PDFDocumentProps {
  leadSheet: LeadSheet;
  /** The voicing to print for each chord (what the user selected on screen). */
  getPosition: (chordName: string) => ChordPosition | null;
}

export function LeadSheetPDFDocument({ leadSheet, getPosition }: PDFDocumentProps) {
  const uniqueChords = getUniqueChordNames(leadSheet.measures);

  return (
    <Document>
      <Page size="LETTER" style={styles.page}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>{leadSheet.title}</Text>
          <View style={styles.metadata}>
            <Text>Key: {leadSheet.keySignature}</Text>
            <Text>
              Time: {leadSheet.timeSignature.beats}/{leadSheet.timeSignature.noteValue}
            </Text>
          </View>
        </View>

        {/* Chord Diagrams Legend */}
        {uniqueChords.length > 0 && (
          <View style={styles.diagramsSection}>
            <Text style={styles.diagramsTitle}>Chord Diagrams</Text>
            <View style={styles.diagramsGrid}>
              {uniqueChords.map((chordName) => (
                <View key={chordName} style={styles.diagramContainer}>
                  <Text style={styles.diagramTitle}>{chordName}</Text>
                  <PDFChordDiagram position={getPosition(chordName)} />
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Staff Notation */}
        <View style={styles.staffNotation}>
          <PDFStaffNotation leadSheet={leadSheet} />
        </View>
      </Page>
    </Document>
  );
}

// Staff notation constants
const STAFF = {
  MEASURES_PER_SYSTEM: 4,
  MEASURE_WIDTH: 120,
  STAFF_HEIGHT: 80,
  SYSTEM_SPACING: 100,
  LINE_SPACING: 8,
  MARGIN_LEFT: 10,
};

function PDFStaffNotation({ leadSheet }: { leadSheet: LeadSheet }) {
  const totalSystems = Math.ceil(leadSheet.measures.length / STAFF.MEASURES_PER_SYSTEM);

  return (
    <View>
      {Array.from({ length: totalSystems }).map((_, systemIndex) => {
        const startMeasure = systemIndex * STAFF.MEASURES_PER_SYSTEM;
        const endMeasure = Math.min(startMeasure + STAFF.MEASURES_PER_SYSTEM, leadSheet.measures.length);
        const systemMeasures = leadSheet.measures.slice(startMeasure, endMeasure);

        return (
          <View key={systemIndex} style={{ marginBottom: 20 }}>
            <PDFStaffSystem
              measures={systemMeasures}
              systemIndex={systemIndex}
              startMeasureIndex={startMeasure}
              leadSheet={leadSheet}
            />
          </View>
        );
      })}
    </View>
  );
}

function PDFStaffSystem({
  measures,
  startMeasureIndex,
  leadSheet,
}: {
  measures: MeasureType[];
  systemIndex: number;
  startMeasureIndex: number;
  leadSheet: LeadSheet;
}) {
  const yOffset = 0;

  return (
    <Svg height={STAFF.STAFF_HEIGHT} width={500}>
      {/* Render staff lines */}
      {Array.from({ length: 5 }).map((_, lineIndex) => {
        const y = yOffset + 25 + lineIndex * STAFF.LINE_SPACING;
        return (
          <Line
            key={`staff-line-${lineIndex}`}
            x1={STAFF.MARGIN_LEFT}
            y1={y}
            x2={STAFF.MARGIN_LEFT + measures.length * STAFF.MEASURE_WIDTH}
            y2={y}
            stroke="#000"
            strokeWidth={0.5}
          />
        );
      })}

      {/* Render measures */}
      {measures.map((measure, measureIndex) => {
        const globalIndex = startMeasureIndex + measureIndex;
        const x = STAFF.MARGIN_LEFT + measureIndex * STAFF.MEASURE_WIDTH;
        const isFirst = globalIndex === 0;
        const isLast = globalIndex === leadSheet.measures.length - 1;

        return (
          <PDFMeasureStaff
            key={measure.id}
            measure={measure}
            x={x}
            y={yOffset}
            isFirst={isFirst}
            isLast={isLast}
            leadSheet={leadSheet}
          />
        );
      })}
    </Svg>
  );
}

function PDFMeasureStaff({
  measure,
  x,
  y,
  isFirst,
  isLast,
  leadSheet,
}: {
  measure: MeasureType;
  x: number;
  y: number;
  isFirst: boolean;
  isLast: boolean;
  leadSheet: LeadSheet;
}) {
  const staffTop = y + 25;
  const staffBottom = staffTop + 4 * STAFF.LINE_SPACING;

  return (
    <>
      {/* Bar line at start of measure */}
      <Line
        x1={x}
        y1={staffTop}
        x2={x}
        y2={staffBottom}
        stroke="#000"
        strokeWidth={isFirst ? 1.5 : 0.5}
      />

      {/* Bar line at end of measure */}
      {isLast && (
        <>
          <Line
            x1={x + STAFF.MEASURE_WIDTH - 3}
            y1={staffTop}
            x2={x + STAFF.MEASURE_WIDTH - 3}
            y2={staffBottom}
            stroke="#000"
            strokeWidth={0.5}
          />
          <Line
            x1={x + STAFF.MEASURE_WIDTH}
            y1={staffTop}
            x2={x + STAFF.MEASURE_WIDTH}
            y2={staffBottom}
            stroke="#000"
            strokeWidth={1.5}
          />
        </>
      )}

      {/* Render treble clef symbol on first measure */}
      {isFirst && (
        <Text
          x={x + 5}
          y={staffTop + 28}
          style={{ fontSize: 32, fontFamily: 'Helvetica' }}
        >
          𝄞
        </Text>
      )}

      {/* Key signature */}
      {isFirst && renderKeySignature(x + 25, staffTop, leadSheet.keySignature)}

      {/* Time signature */}
      {isFirst && (
        <>
          <Text
            x={x + 30 + keySignatureWidth(leadSheet.keySignature)}
            y={staffTop + 10}
            style={{ fontSize: 12, fontWeight: 'bold' }}
          >
            {leadSheet.timeSignature.beats}
          </Text>
          <Text
            x={x + 30 + keySignatureWidth(leadSheet.keySignature)}
            y={staffTop + 25}
            style={{ fontSize: 12, fontWeight: 'bold' }}
          >
            {leadSheet.timeSignature.noteValue}
          </Text>
        </>
      )}

      {/* Chord symbols above staff */}
      {measure.chords.map((chord, chordIndex) => {
        const startBeat = measure.chords
          .slice(0, chordIndex)
          .reduce((sum, c) => sum + c.beats, 0);
        const beatRatio = startBeat / leadSheet.timeSignature.beats;
        const chordX = x + 10 + beatRatio * (STAFF.MEASURE_WIDTH - 20);

        return (
          <Text
            key={chord.id}
            x={chordX}
            y={staffTop - 10}
            fill={chord.tie ? '#999' : '#000'}
            style={{ fontSize: 11, fontWeight: 'bold' }}
          >
            {chord.tie ? `(${chord.name})` : chord.name}
          </Text>
        );
      })}
    </>
  );
}

// Staff steps below the top line (each step is half a line space) for each
// accidental of a treble-clef key signature, in the order they are written.
const SHARP_STEPS = [0, 3, -1, 2, 5, 1, 4]; // F C G D A E B
const FLAT_STEPS = [4, 1, 5, 2, 6, 3, 7]; // B E A D G C F
const KEY_ACCIDENTALS: Record<string, number> = {
  C: 0, G: 1, D: 2, A: 3, E: 4, B: 5, 'F#': 6,
  F: -1, Bb: -2, Eb: -3, Ab: -4, Db: -5, Gb: -6,
};
const ACCIDENTAL_SPACING = 6;

/** Width the key signature takes, so the time signature can go after it. */
function keySignatureWidth(keySignature: string): number {
  return Math.abs(KEY_ACCIDENTALS[keySignature] ?? 0) * ACCIDENTAL_SPACING;
}

/**
 * Sharps and flats drawn as lines rather than ♯/♭ characters, which the PDF's
 * built-in Helvetica font doesn't have.
 */
function renderKeySignature(x: number, staffTop: number, keySignature: string) {
  const count = KEY_ACCIDENTALS[keySignature] ?? 0;
  const steps = count > 0 ? SHARP_STEPS : FLAT_STEPS;
  const half = STAFF.LINE_SPACING / 2;
  return steps.slice(0, Math.abs(count)).map((step, i) => {
    const cx = x + i * ACCIDENTAL_SPACING + 3;
    const cy = staffTop + step * half;
    return count > 0 ? (
      <Path
        key={i}
        d={`M ${cx - 1} ${cy - 5} L ${cx - 1} ${cy + 6} M ${cx + 1.5} ${cy - 6} L ${cx + 1.5} ${cy + 5}` +
          ` M ${cx - 3} ${cy - 0.5} L ${cx + 3.5} ${cy - 2.5} M ${cx - 3} ${cy + 2.5} L ${cx + 3.5} ${cy + 0.5}`}
        stroke="#000"
        strokeWidth={0.8}
      />
    ) : (
      <Path
        key={i}
        d={`M ${cx - 2} ${cy - 8} L ${cx - 2} ${cy + 3} C ${cx + 3} ${cy - 1}, ${cx + 3} ${cy - 3.5}, ${cx - 2} ${cy - 1}`}
        stroke="#000"
        strokeWidth={0.9}
        fill="none"
      />
    );
  });
}

function PDFChordDiagram({ position }: { position: ChordPosition | null }) {
  if (!position) {
    return (
      <View style={{ width: 60, height: 70, justifyContent: 'center', alignItems: 'center' }}>
        <Text style={{ fontSize: 8, color: '#999' }}>N/A</Text>
      </View>
    );
  }

  return <ChordDiagramSvg position={position} />;
}

function ChordDiagramSvg({ position }: { position: ChordPosition }) {
  const width = 60;
  const height = 75;
  const padding = 8;
  const stringSpacing = (width - padding * 2) / 5;
  const fretCount = diagramFretCount(position);

  const stringX = (i: number) => padding + i * stringSpacing;
  const fretY = (i: number) => padding + 12 + i * ((height - padding - 20) / fretCount);

  return (
    <Svg width={width} height={height}>
      {/* Nut or position indicator */}
      {position.baseFret === 1 ? (
        <Rect x={padding} y={fretY(0) - 2} width={width - padding * 2} height={3} fill="#333" />
      ) : (
        <Text
          x={2}
          y={fretY(0) + 8}
          style={{ fontSize: 8 }}
        >
          {position.baseFret}
        </Text>
      )}

      {/* Fret lines */}
      {Array.from({ length: fretCount + 1 }).map((_, i) => (
        <Line
          key={`fret-${i}`}
          x1={padding}
          y1={fretY(i)}
          x2={width - padding}
          y2={fretY(i)}
          stroke="#333"
          strokeWidth={0.5}
        />
      ))}

      {/* String lines */}
      {Array.from({ length: 6 }).map((_, i) => (
        <Line
          key={`string-${i}`}
          x1={stringX(i)}
          y1={fretY(0)}
          x2={stringX(i)}
          y2={fretY(fretCount)}
          stroke="#333"
          strokeWidth={0.5}
        />
      ))}

      {/* Finger positions */}
      {position.frets.map((fret, stringIdx) => {
        // frets[] runs low E -> high e, drawn left to right like the on-screen diagrams
        const x = stringX(stringIdx);
        if (fret === -1) {
          // Muted string (X)
          return (
            <Text
              key={`x-${stringIdx}`}
              x={x - 3}
              y={fretY(0) - 3}
              style={{ fontSize: 8 }}
            >
              x
            </Text>
          );
        }
        if (fret === 0) {
          // Open string (O)
          return (
            <Circle
              key={`o-${stringIdx}`}
              cx={x}
              cy={fretY(0) - 5}
              r={3}
              stroke="#333"
              strokeWidth={0.5}
              fill="none"
            />
          );
        }
        // Fretted note
        const y = fretY(fret - 0.5);
        return (
          <Circle
            key={`dot-${stringIdx}`}
            cx={x}
            cy={y}
            r={4}
            fill="#333"
          />
        );
      })}
    </Svg>
  );
}

function getUniqueChordNames(measures: MeasureType[]): string[] {
  const names = new Set<string>();
  for (const measure of measures) {
    for (const chord of measure.chords) {
      names.add(chord.name);
    }
  }
  return Array.from(names);
}
