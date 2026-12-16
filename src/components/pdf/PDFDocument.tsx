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
  G,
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

/** Left edge of the bar at `index` within a line. */
function measureX(index: number): number {
  return STAFF.MARGIN_LEFT + (index === 0 ? 0 : STAFF.FIRST_MEASURE_WIDTH + (index - 1) * STAFF.MEASURE_WIDTH);
}

function measureWidth(index: number): number {
  return index === 0 ? STAFF.FIRST_MEASURE_WIDTH : STAFF.MEASURE_WIDTH;
}

// Staff notation constants
const STAFF = {
  MEASURES_PER_SYSTEM: 4,
  MEASURE_WIDTH: 110,
  /** The first bar of each line is wider, to fit the clef, key and time signature. */
  FIRST_MEASURE_WIDTH: 160,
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
    <Svg height={STAFF.STAFF_HEIGHT} width={measureX(STAFF.MEASURES_PER_SYSTEM) + 2}>
      {/* Render staff lines */}
      {Array.from({ length: 5 }).map((_, lineIndex) => {
        const y = yOffset + 25 + lineIndex * STAFF.LINE_SPACING;
        return (
          <Line
            key={`staff-line-${lineIndex}`}
            x1={STAFF.MARGIN_LEFT}
            y1={y}
            x2={measureX(measures.length)}
            y2={y}
            stroke="#000"
            strokeWidth={0.5}
          />
        );
      })}

      {/* Render measures */}
      {measures.map((measure, measureIndex) => {
        const globalIndex = startMeasureIndex + measureIndex;
        const x = measureX(measureIndex);
        // Every line starts with the clef and key; only the first also has the time signature.
        const isFirst = measureIndex === 0;
        const showTime = globalIndex === 0;
        const isLast = globalIndex === leadSheet.measures.length - 1;

        return (
          <PDFMeasureStaff
            key={measure.id}
            measure={measure}
            x={x}
            width={measureWidth(measureIndex)}
            y={yOffset}
            isFirst={isFirst}
            showTime={showTime}
            isLineEnd={measureIndex === measures.length - 1}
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
  width,
  y,
  isFirst,
  showTime,
  isLineEnd,
  isLast,
  leadSheet,
}: {
  measure: MeasureType;
  x: number;
  width: number;
  y: number;
  /** First bar of a line: draws the clef and key signature. */
  isFirst: boolean;
  /** First bar of the piece: also draws the time signature. */
  showTime: boolean;
  /** Last bar of a line. */
  isLineEnd: boolean;
  isLast: boolean;
  leadSheet: LeadSheet;
}) {
  const staffTop = y + 25;
  const staffBottom = staffTop + 4 * STAFF.LINE_SPACING;
  const timeX = x + 34 + keySignatureWidth(leadSheet.keySignature);
  // Chords in a line's first bar start after the clef, key and time signature.
  const chordStart = isFirst ? timeX - x + (showTime ? 14 : 0) : 10;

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

      {/* Plain bar line closing a line that the piece continues after */}
      {isLineEnd && !isLast && (
        <Line x1={x + width} y1={staffTop} x2={x + width} y2={staffBottom} stroke="#000" strokeWidth={0.5} />
      )}

      {/* Final bar line at the end of the piece */}
      {isLast && (
        <>
          <Line
            x1={x + width - 3}
            y1={staffTop}
            x2={x + width - 3}
            y2={staffBottom}
            stroke="#000"
            strokeWidth={0.5}
          />
          <Line
            x1={x + width}
            y1={staffTop}
            x2={x + width}
            y2={staffBottom}
            stroke="#000"
            strokeWidth={1.5}
          />
        </>
      )}

      {/* Treble clef on the first measure of each line */}
      {isFirst && renderTrebleClef(x + 5, staffTop)}

      {/* Key signature */}
      {isFirst && renderKeySignature(x + 29, staffTop, leadSheet.keySignature)}

      {/* Time signature */}
      {showTime && (
        <>
          <Text
            x={timeX}
            y={staffTop + 10}
            style={{ fontSize: 12, fontWeight: 'bold' }}
          >
            {leadSheet.timeSignature.beats}
          </Text>
          <Text
            x={timeX}
            y={staffTop + 25}
            style={{ fontSize: 12, fontWeight: 'bold' }}
          >
            {leadSheet.timeSignature.noteValue}
          </Text>
        </>
      )}

      {/* Chord symbols above staff */}
      {(() => {
        const beatWidth = (width - chordStart - 10) / leadSheet.timeSignature.beats;
        const labels = measure.chords.map((chord, chordIndex) => {
          // Room up to the next chord in this bar (the last one may run on a little).
          const isLast = chordIndex === measure.chords.length - 1;
          const room = chord.beats * beatWidth + (isLast ? 10 : -3);
          return fitLabel(chord.tie ? `(${chord.name})` : chord.name, room, chord.tie);
        });
        // Too crowded for one line: stagger every other label upwards.
        const stagger = labels.some((l) => !l.fits);
        return measure.chords.map((chord, chordIndex) => {
        const startBeat = measure.chords
          .slice(0, chordIndex)
          .reduce((sum, c) => sum + c.beats, 0);
        const chordX = x + chordStart + startBeat * beatWidth;
        const label = labels[chordIndex];
        const raise = stagger && chordIndex % 2 === 1 ? 10 : 0;

        return (
          <Text
            key={chord.id}
            x={chordX}
            y={staffTop - 10 - raise}
            fill={chord.tie ? '#999' : '#000'}
            style={{ fontSize: label.size, fontWeight: 'bold' }}
          >
            {label.text}
          </Text>
        );
        });
      })()}
    </>
  );
}

/** Rough width of Helvetica Bold text, in points. */
const textWidth = (text: string, size: number) => text.length * size * 0.68;

/**
 * Shrink a chord label to fit the room it has; a held-over chord that still
 * doesn't fit becomes a dash, since its name is in the bar before.
 */
function fitLabel(text: string, room: number, isTie = false): { text: string; size: number; fits: boolean } {
  for (const size of [11, 10, 9, 8]) if (textWidth(text, size) <= room) return { text, size, fits: true };
  if (isTie) return { text: '–', size: 11, fits: true };
  return { text, size: 9, fits: false };
}

/**
 * Treble clef outline (SMuFL gClef, U+E050) from the Bravura font by Steinberg
 * Media Technologies GmbH, licensed under the SIL Open Font License 1.1
 * (https://openfontlicense.org). Font units: 1000 per em, one staff space is
 * 250, y points up, and y = 0 is the G line the clef curls around.
 * It's drawn as a path because the PDF's built-in fonts have no clef character.
 */
const G_CLEF_PATH =
  'M376 415Q375 424 376 427Q378 430 382 434Q465 510 518 605Q570 700 572 815Q572 881 555 942Q538 1002 507 1048Q495 1066 480 1081Q464 1097 455 1098Q444 1097 425 1082Q406 1067 390 1050Q335 987 313 903Q291 819 292 739Q292 695 296 651Q301 607 306 575Q308 567 307 562Q306 558 297 551Q184 463 95 350Q5 237 0 87Q0 -48 90 -148Q180 -247 364 -252Q382 -252 400 -250Q418 -249 433 -246Q441 -244 444 -245Q447 -246 448 -255Q458 -307 466 -363Q474 -419 475 -456Q471 -563 418 -594Q365 -625 316 -622Q276 -621 256 -612Q236 -603 236 -593Q236 -588 243 -584Q251 -581 268 -576Q293 -570 313 -547Q334 -525 335 -482Q335 -440 310 -410Q285 -381 239 -380Q188 -381 160 -414Q132 -447 132 -495Q130 -548 170 -601Q211 -654 322 -658Q378 -661 446 -622Q513 -582 519 -458Q518 -413 509 -353Q499 -293 490 -244Q488 -236 491 -233Q493 -231 503 -227Q580 -196 625 -135Q670 -74 671 11Q670 110 606 180Q542 249 430 252Q411 251 407 254Q402 257 401 270ZM470 943Q495 943 512 923Q529 902 530 861Q527 778 473 710Q419 643 356 591Q351 586 348 588Q344 589 343 599Q340 619 339 643Q337 667 337 691Q340 809 381 876Q422 942 470 943ZM361 262Q364 249 361 245Q359 242 346 238Q279 214 241 162Q202 109 201 44Q202 -24 233 -70Q264 -115 316 -133Q322 -135 330 -137Q337 -139 343 -139Q349 -139 352 -136Q355 -133 355 -128Q355 -123 350 -120Q346 -117 340 -115Q308 -101 288 -72Q269 -43 268 -8Q269 35 295 66Q322 96 368 109Q380 112 383 111Q387 109 388 101L438 -197Q440 -205 437 -207Q435 -209 424 -211Q412 -213 398 -215Q383 -216 368 -216Q235 -214 158 -150Q82 -86 80 20Q78 64 95 123Q113 181 173 252Q218 301 254 334Q291 366 326 394Q333 400 336 399Q339 398 340 390ZM430 103Q428 112 430 115Q432 118 441 117Q503 110 545 66Q587 21 589 -46Q588 -94 563 -130Q538 -167 495 -188Q486 -193 483 -192Q480 -191 479 -182Z';

function renderTrebleClef(x: number, staffTop: number) {
  const scale = STAFF.LINE_SPACING / 250;
  const gLineY = staffTop + 3 * STAFF.LINE_SPACING; // second line from the bottom
  return (
    <G transform={`translate(${x} ${gLineY}) scale(${scale} ${-scale})`}>
      <Path d={G_CLEF_PATH} fill="#000" />
    </G>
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
