# Lead Sheet - Interactive Music Notation Editor

A modern web application for creating, editing, and sharing lead sheets in traditional music notation format. Built with React, TypeScript, and VexFlow.

## What is a Lead Sheet?

A lead sheet is a simplified form of musical notation used by musicians to communicate the essential elements of a song: chord progressions, key signature, and time signature. This application displays chords in traditional staff notation with guitar chord diagrams, making it easy to create professional-looking charts.

## Features

### Music Notation
- **Traditional Staff Notation**: Five-line musical staff with treble clef, key signatures, and time signatures
- **Chord Symbols**: Chord names displayed above the staff at the correct beat positions
- **Multiple Systems**: Automatic layout with 4 measures per line
- **Professional Layout**: First measure of each system is wider to accommodate clef and time signature

### Chord Support
- **Comprehensive Chord Library**: All standard chord types including:
  - Major, minor, diminished, augmented
  - Seventh chords (7, maj7, m7, dim7, m7b5)
  - Suspended chords (sus2, sus4, 7sus4)
  - Extended chords (9, 11, 13, maj9, m9, etc.)
  - Add chords (add9, madd9)
  - Slash chords (C/E, C/G, Dm/F, etc.)
- **All Keys**: C, C#/Db, D, Eb/D#, E, F, F#/Gb, G, Ab/G#, A, Bb/A#, B
- **Guitar Diagrams**: Visual chord diagrams with multiple voicing options
- **Interactive Voicing Selection**: Cycle through different fingering positions
- **Custom Voicings (Tab Editor)**: Click any chord diagram, or its **+ tab** button, to enter your own variation:
  - Type a tab from low E to high e: `x32010`, or with spaces for frets of 10 and up: `8 10 10 9 8 8`
  - Or click frets on the fretboard grid; click ○/× above a string to toggle open/muted
  - Optional fingering such as `032010`
  - Custom voicings are listed first, autosaved, included in saved `.leadsheet.json` files, and printed in the PDF
  - Works for chords the built-in library doesn't know (they show **+ Add tab**)

### Input Methods
- **Text Input**: Type chords with flexible syntax:
  - `Cmaj7 for 2` (classic format)
  - `C 4` (simplified)
  - `Gb 2` (minimal)
- **Voice Recognition**: Speak chords using natural language
- **Click to Edit**: Click any chord to edit or delete
- **Click to Add**: Click any measure to add a chord

### Chords from Audio (test version)
- **Detect chords from audio**: Record with the microphone (play your guitar, or play a song from a phone/speaker near the computer), open an audio/video file, or try a built-in demo
- **What it finds**: Tempo, beats, time signature (3/4 vs 4/4), key, and a chord per beat (major, minor, 7, maj7, m7)
- **Review before applying**: Change key or time signature, fix half/double tempo (½× / 2×), and listen to the detected chords together with the recording
- **Runs locally**: Analysis runs in a Web Worker in the browser; no audio is uploaded
- **Expect to fix some chords**: Works best on clear guitar or piano; full band mixes, extended chords (9ths, 13ths) and slash chords are less reliable

### Playback
- **Play the lead sheet**: Strums each chord using the voicing shown in its chord diagram, with a bass note on chord changes
- **Tempo and click**: Set BPM (saved with the sheet) and turn on a metronome click
- **With recording**: After detecting chords, play them over the original recording to check they match
- **Follow along**: The measure being played is highlighted

### Data Management
- **Auto-Save**: Automatically saves to browser localStorage on every change
- **File Export/Import**: Save and load lead sheets as `.leadsheet.json` files
- **PDF Export**: Export professional-quality PDFs with notation and chord diagrams
- **Persistent State**: Work is preserved across browser refreshes

### Time Signatures
- 4/4, 3/4, 2/4, 6/8

## Getting Started

### Prerequisites
- Node.js (v18 or higher recommended)
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview

# Run tests (audio detection is checked against the demo songs)
npm test
```

### Development Server
The app will be available at `http://localhost:5173/`

## Usage

### Creating a Lead Sheet
1. Set the title, key signature, and time signature in the header
2. Add chords using the input field: `Cmaj7 for 2`, `D 4`, etc.
3. Click "Add Measure" to add more measures
4. Click on any measure to add chords
5. Click on any chord to edit or delete it
6. Adjust chord voicings using the arrow buttons under chord diagrams

### Keyboard Shortcuts
- **Escape**: Close any open dialog (edit/add chord)
- **Enter**: Submit chord input

### Voice Input
Click the microphone icon and speak:
- "C major for 2 beats"
- "D minor 7"
- "Key of G"
- "Time signature 3/4"

## Technical Architecture

### Tech Stack
- **Frontend Framework**: React 18 with TypeScript
- **Build Tool**: Vite 7
- **Music Notation**: VexFlow 5.x (SVG rendering)
- **Guitar Diagrams**: SVGuitar
- **Chord Recognition**: Tonal.js for chord parsing
- **Chord Database**: @tombatossals/chords-db
- **PDF Generation**: @react-pdf/renderer
- **State Management**: Zustand
- **Styling**: Tailwind CSS

### Project Structure

```
src/
├── components/
│   ├── guitar/              # Guitar chord diagram components
│   │   ├── ChordDiagram.tsx        # Individual chord diagram with voicing selector
│   │   └── ChordDiagramPanel.tsx   # Sidebar panel showing all unique chords
│   ├── layout/              # App layout components
│   │   └── Header.tsx              # Title, key, and time signature controls
│   ├── leadsheet/           # Legacy grid-based components (deprecated)
│   │   └── ChordInput.tsx          # Text input for adding chords
│   ├── notation/            # Staff notation components
│   │   ├── StaffRenderer.tsx       # Main VexFlow rendering component
│   │   ├── ChordLegend.tsx         # Chord diagram legend above staff
│   │   ├── ChordEditor.tsx         # Inline chord editing dialog
│   │   ├── AddChordDialog.tsx      # Dialog for adding chords to measures
│   │   └── utils/
│   │       └── vexflowHelpers.ts   # Layout calculations and VexFlow utilities
│   ├── pdf/                 # PDF export components
│   │   ├── PDFDocument.tsx         # React-PDF document structure
│   │   └── ExportButton.tsx        # Export to PDF button
│   ├── audio/               # Chord detection dialog and playback controls
│   │   ├── DetectChordsDialog.tsx  # Record/upload/demo -> analyse -> review -> apply
│   │   └── PlaybackControls.tsx    # Play/stop, tempo, click, play with recording
│   └── voice/               # Voice recognition components
│       ├── VoiceInput.tsx          # Microphone button and voice recording
│       └── TranscriptDisplay.tsx   # Real-time voice transcript
├── hooks/
│   └── useFileOperations.ts        # File save/load logic
├── lib/
│   ├── audio/                      # Audio analysis and playback
│   │   ├── analysis.ts             # Beats, tempo, meter, key and chord detection (pure TS)
│   │   ├── analysis.worker.ts      # Runs analysis off the main thread
│   │   ├── toLeadSheet.ts          # Per-beat chords -> measures
│   │   ├── schedule.ts             # Lead sheet -> timed strums and clicks
│   │   ├── guitarSynth.ts          # Karplus-Strong plucked strings
│   │   ├── player.ts               # Web Audio playback
│   │   ├── decode.ts               # File decoding, resampling, microphone recording
│   │   └── demoSongs.ts            # Built-in demo progressions
│   ├── chordParser/                # Chord input parsing
│   │   └── index.ts                # Parse text/voice input to chord data
│   └── guitar/                     # Chord data and voicing logic
│       └── index.ts                # Chord database integration
├── store/
│   └── leadSheetStore.ts           # Zustand store for lead sheet state
├── types/
│   └── index.ts                    # TypeScript type definitions
├── App.tsx                         # Main app component with auto-save
└── main.tsx                        # App entry point
```

### Key Data Models

```typescript
// Lead sheet structure
interface LeadSheet {
  title: string;
  keySignature: string;        // 'C', 'F#', 'Bb', etc.
  timeSignature: TimeSignature;
  measures: Measure[];
}

interface Measure {
  id: string;
  chords: ChordEntry[];
}

interface ChordEntry {
  id: string;
  name: string;                // 'Cmaj7', 'Am', 'D7', etc.
  beats: number;               // Duration in beats
  voicingIndex: number;        // Selected voicing from available positions
}
```

### State Management

The application uses Zustand for global state management (`leadSheetStore.ts`):
- **Lead Sheet Data**: Title, key, time signature, measures, chords
- **Current Measure Index**: For auto-advancing when adding chords
- **Voice Recognition**: Recording state and transcript
- **Actions**: addChord, updateChord, removeChord, addMeasure, etc.

### Auto-Save System

Auto-save is implemented in `App.tsx`:
- **Storage Keys**:
  - `leadsheet-autosave`: Lead sheet data
  - `leadsheet-voicing-state`: Chord voicing selections
- **Load on Mount**: Restores saved state when app opens
- **Save on Change**: Updates localStorage on every state change
- **Clear on New**: Removes autosave when creating new lead sheet

### Music Notation Rendering

VexFlow is used to render traditional music notation:
- **Measure Layout**: 4 measures per system, first measure is 250px wide, others are 150px
- **Chord Symbol Positioning**: Calculated based on beat position within measure
- **First Measure Offset**: 80px padding to avoid clef/key/time signature overlap
- **Clickable Overlays**: HTML elements overlaid on SVG for interactivity

### Chord Database Integration

Chord diagrams use @tombatossals/chords-db:
- **Key Normalization**: Sharp keys (C#, F#) map to "Csharp", "Fsharp" in database
- **Chord Parsing**: Tonal.js parses chord names and returns full type names
- **Type Mapping**: Maps Tonal types ("dominant seventh") to database suffixes ("7")
- **Voicing Ranking**: Sorts voicings by playability (lower frets, fewer barres, more open strings)

## Development Notes for AI Agents

### Common Tasks

#### Adding a New Chord Type
1. Update `SUFFIX_MAP` in `src/lib/guitar/index.ts`
2. Map Tonal.js chord type to chords-db suffix

#### Modifying Layout
1. Update constants in `src/components/notation/utils/vexflowHelpers.ts`
2. Key constants: `MEASURE_WIDTH`, `FIRST_MEASURE_WIDTH`, `CHORD_SYMBOL_Y_OFFSET`

#### Adding New Input Format
1. Update `BEAT_PATTERNS` in `src/lib/chordParser/index.ts`
2. Add regex pattern to match new format

#### Changing Staff Rendering
1. Modify `StaffRenderer.tsx` component
2. VexFlow API: `Stave`, `Renderer`, `setEndBarType()`, etc.

### Important Patterns

1. **Type Imports**: Use `import type { }` for types due to `verbatimModuleSyntax`
2. **Chord Click Handlers**: Use `stopPropagation()` to prevent bubbling to measure click
3. **Z-Index Layers**: Chord symbols (z-20) > Measure areas (z-10) > SVG (base)
4. **Measure Width**: Always use `calculateMeasureWidth(measureIndex)` for dynamic widths

### Known Limitations

- No melody note input (staff displays chords only)
- No lyrics support
- Playback is chords only (strummed guitar sound); no melody
- Audio chord detection is a first version: simple chord types only, 6/8 and 2/4 are never detected automatically (choose them in the review step), and the source recording is kept in memory only (not saved)
- Single staff per system (no multi-instrument)
- Voice recognition requires browser support (Web Speech API)

### Audio Detection Notes

How `src/lib/audio/analysis.ts` works:
1. **Beats**: spectral-flux onset envelope -> tempo by autocorrelation (with a prior around 110 BPM) -> dynamic-programming beat tracker
2. **Chroma**: 8192-point FFT, spectral peaks only, folded into 12 pitch classes, averaged per beat
3. **Meter**: for 3 and 4 beats per bar, find the bar phase where harmonic change and accents line up best (4/4 favoured on near ties)
4. **Chords**: correlation with chord templates that include harmonics, smoothed with Viterbi; chord changes are cheap on downbeats and dearer mid-bar
5. **Key**: which chords are diatonic, how often the home chord appears, first/last chord, plus Krumhansl profiles

`src/lib/audio/__tests__/detection.test.ts` renders the demo songs with the guitar synth and checks tempo, meter, key and chord accuracy. Synthetic audio is easier than real recordings, so treat passing tests as a floor, not proof of real-world accuracy.

### Testing Considerations

- Test with various time signatures (3/4, 4/4, 6/8)
- Test with all key signatures including sharps/flats
- Test chord parsing with different input formats
- Test auto-save across browser refreshes
- Test PDF export with multi-page lead sheets

## Browser Compatibility

- Chrome/Edge: Full support (recommended)
- Firefox: Full support
- Safari: Full support (voice recognition may be limited)

## License

This project was created as a learning exercise. Feel free to use and modify as needed.

## Contributing

This is a personal project, but suggestions and improvements are welcome!
