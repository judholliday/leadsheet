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
  Polygon,
} from '@react-pdf/renderer';
import type { LeadSheet, Measure as MeasureType } from '../../types';
import type { ChordPosition } from '../../lib/guitar';
import { diagramFretCount } from '../../lib/guitar/tab';
import { G_CLEF_PATH, clefTransform, keySignaturePaths, keySignatureSpaces, repeatSign, slashPoints } from '../../lib/sheet/engraving';
import { endingSpan } from '../../lib/sheet/form';
import { shapeName } from '../../lib/sheet/transpose';
import { fitLabel, layoutStaff, staggered, wrapText, type BarPlace } from '../../lib/sheet/staffLayout';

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
            {leadSheet.capo ? <Text>Capo {leadSheet.capo}</Text> : null}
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
                  <Text style={styles.diagramTitle}>
                    {chordName}
                    {leadSheet.capo ? ` (${shapeName(chordName, leadSheet.capo, leadSheet.keySignature)})` : ''}
                  </Text>
                  <PDFChordDiagram position={getPosition(shapeName(chordName, leadSheet.capo, leadSheet.keySignature))} />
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

// Staff notation sizes, in points
const STAFF = {
  WIDTH: 500,
  BARS_PER_LINE: 4,
  SPACE: 8,
  /** Room above the top line for chord names. */
  TOP: 25,
  HEIGHT: 80,
};
/** Average Helvetica Bold character width at size 1. */
const CHAR_WIDTH = 0.68;

function PDFStaffNotation({ leadSheet }: { leadSheet: LeadSheet }) {
  const { beats } = leadSheet.timeSignature;
  const bars = layoutStaff(leadSheet.measures, beats, leadSheet.keySignature, {
    width: STAFF.WIDTH,
    space: STAFF.SPACE,
    barsPerLine: STAFF.BARS_PER_LINE,
  });
  const lines = Array.from({ length: Math.ceil(bars.length / STAFF.BARS_PER_LINE) }, (_, i) =>
    bars.filter((b) => b.line === i)
  );

  return (
    <View>
      {lines.map((lineBars, i) => (
        <View key={i} style={{ marginBottom: 20 }} wrap={false}>
          <PDFStaffLine bars={lineBars} leadSheet={leadSheet} />
        </View>
      ))}
    </View>
  );
}

/** Extra height above a line for ending brackets and for section labels, if it has any. */
const ENDING_ROOM = 11;
const SECTION_ROOM = 13;
/** Extra height under a line for its lyrics, if it has any. */
const LYRICS_ROOM = 16;
const LYRICS_SIZE = 8;
/** Average Helvetica character width at size 1. */
const LYRICS_CHAR_WIDTH = 0.5;

function PDFStaffLine({ bars, leadSheet }: { bars: BarPlace[]; leadSheet: LeadSheet }) {
  const space = STAFF.SPACE;
  const measures = leadSheet.measures;
  const hasEnding = bars.some((b) => measures[b.index].ending);
  const hasSection = bars.some((b) => measures[b.index].section);
  const formRoom = (hasEnding ? ENDING_ROOM : 0) + (hasSection ? SECTION_ROOM : 0);
  const lyricsRoom = bars.some((b) => measures[b.index].lyrics) ? LYRICS_ROOM : 0;
  const top = STAFF.TOP + formRoom;
  const bottom = top + 4 * space;
  const last = bars[bars.length - 1];
  const end = last.x + last.width;
  const first = bars[0];
  const keyX = 3.4 * space;
  const timeX = keyX + keySignatureSpaces(leadSheet.keySignature) * space + 0.5 * space;

  return (
    <Svg height={STAFF.HEIGHT + formRoom + lyricsRoom} width={STAFF.WIDTH + 2}>
      {[0, 1, 2, 3, 4].map((i) => (
        <Line key={i} x1={0} y1={top + i * space} x2={end} y2={top + i * space} stroke="#000" strokeWidth={0.5} />
      ))}
      <Line x1={0} y1={top} x2={0} y2={bottom} stroke="#000" strokeWidth={1} />

      <G transform={clefTransform(0.5 * space, top, space)}>
        <Path d={G_CLEF_PATH} fill="#000" />
      </G>
      {keySignaturePaths(leadSheet.keySignature, keyX, top, space).map((d, i) => (
        <Path key={i} d={d} stroke="#000" strokeWidth={0.85} fill="none" />
      ))}
      {first.index === 0 && (
        <>
          <Text x={timeX} y={top + 1.25 * space} style={{ fontSize: 12, fontWeight: 'bold' }}>
            {leadSheet.timeSignature.beats}
          </Text>
          <Text x={timeX} y={top + 3.2 * space} style={{ fontSize: 12, fontWeight: 'bold' }}>
            {leadSheet.timeSignature.noteValue}
          </Text>
        </>
      )}

      {bars.map((bar) => {
        const right = bar.x + bar.width;
        const labels = bar.chords.map((c) =>
          fitLabel(c.chord, c.room + (c.isLast ? 10 : -3), [11, 10, 9, 8], CHAR_WIDTH)
        );
        const lift = staggered(labels);
        const measure = measures[bar.index];
        return (
          <G key={bar.index}>
            {measure.repeatEnd ? (
              <PDFRepeatSign kind="end" x={right} top={top} />
            ) : bar.isLast ? (
              <>
                <Line x1={right - 3} y1={top} x2={right - 3} y2={bottom} stroke="#000" strokeWidth={0.5} />
                <Line x1={right} y1={top} x2={right} y2={bottom} stroke="#000" strokeWidth={1.5} />
              </>
            ) : (
              <Line x1={right} y1={top} x2={right} y2={bottom} stroke="#000" strokeWidth={0.5} />
            )}
            {bar.slashX.map((cx, i) => (
              <Polygon key={i} points={slashPoints(cx, top, space)} fill="#000" />
            ))}
            {measure.lyrics &&
              wrapText(
                measure.lyrics,
                (right - bar.contentX - ((measure.repeatEnd ?? 0) > 2 ? 16 : 2)) / (LYRICS_SIZE * LYRICS_CHAR_WIDTH),
                2
              ).map((line, i) => (
                <Text key={`lyrics-${i}`} x={bar.contentX - 2} y={bottom + 11 + i * 10} style={{ fontSize: LYRICS_SIZE }}>
                  {line}
                </Text>
              ))}
            {bar.chords.map((c, i) => (
              <Text
                key={c.chord.id}
                x={c.x}
                y={top - 8 - (lift[i] ? 10 : 0)}
                fill={c.chord.tie ? '#999' : '#000'}
                style={{ fontSize: labels[i].size, fontWeight: 'bold' }}
              >
                {labels[i].text}
              </Text>
            ))}
          </G>
        );
      })}
      {bars.map((bar) => (
        <PDFBarForm key={`form-${bar.index}`} bar={bar} measures={measures} top={top} hasEnding={hasEnding} />
      ))}
    </Svg>
  );
}

function PDFRepeatSign({ kind, x, top }: { kind: 'start' | 'end'; x: number; top: number }) {
  const sign = repeatSign(kind, x, top, STAFF.SPACE);
  const bottom = top + 4 * STAFF.SPACE;
  return (
    <>
      <Line x1={sign.thick} y1={top} x2={sign.thick} y2={bottom} stroke="#000" strokeWidth={sign.thickWidth} />
      <Line x1={sign.thin} y1={top} x2={sign.thin} y2={bottom} stroke="#000" strokeWidth={0.5} />
      {sign.dots.map((d, i) => (
        <Circle key={i} cx={d.cx} cy={d.cy} r={sign.dotRadius} fill="#000" />
      ))}
    </>
  );
}

/** A bar's repeat start, ending bracket, section label and repeat count. */
function PDFBarForm({
  bar,
  measures,
  top,
  hasEnding,
}: {
  bar: BarPlace;
  measures: MeasureType[];
  top: number;
  /** The line has ending brackets, so section labels go above them. */
  hasEnding: boolean;
}) {
  const measure = measures[bar.index];
  const span = endingSpan(measures, bar.index);
  const right = bar.x + bar.width;
  const bottom = top + 4 * STAFF.SPACE;
  const bracketY = top - 19;
  const x1 = bar.startX + (span?.start ? 2 : 0);
  const x2 = right - (span?.closed ? 3 : 0);
  const sectionBaseline = top - 21 - (hasEnding ? 10 : 0);
  const sectionX = bar.isLineStart ? 0 : bar.startX - 2;
  return (
    <>
      {measure.repeatStart && <PDFRepeatSign kind="start" x={bar.startX} top={top} />}
      {span && <Line x1={x1} y1={bracketY} x2={x2} y2={bracketY} stroke="#000" strokeWidth={0.8} />}
      {span?.start && <Line x1={x1} y1={bracketY} x2={x1} y2={bracketY + 4} stroke="#000" strokeWidth={0.8} />}
      {span?.closed && <Line x1={x2} y1={bracketY} x2={x2} y2={bracketY + 4} stroke="#000" strokeWidth={0.8} />}
      {span?.start && (
        <Text x={x1 + 3} y={bracketY - 2} style={{ fontSize: 8, fontWeight: 'bold' }}>
          {`${measure.ending}.`}
        </Text>
      )}
      {measure.section && (
        <>
          <Rect
            x={sectionX}
            y={sectionBaseline - 9}
            width={measure.section.length * 5.8 + 6}
            height={12}
            stroke="#000"
            strokeWidth={0.9}
            fill="#fff"
          />
          <Text x={sectionX + 3} y={sectionBaseline} style={{ fontSize: 9, fontWeight: 'bold' }}>
            {measure.section}
          </Text>
        </>
      )}
      {(measure.repeatEnd ?? 0) > 2 && (
        <Text x={right - 14} y={bottom + 9} style={{ fontSize: 8, fontWeight: 'bold' }}>
          {`x${measure.repeatEnd}`}
        </Text>
      )}
    </>
  );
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
