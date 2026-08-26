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

### Input Methods
- **Text Input**: Type chords with flexible syntax:
  - `Cmaj7 for 2` (classic format)
  - `C 4` (simplified)
  - `Gb 2` (minimal)
- **Voice Recognition**: Speak chords using natural language
- **Click to Edit**: Click any chord to edit or delete
- **Click to Add**: Click any measure to add a chord

### Data Management
- **Auto-Save**: Automatically saves to browser localStorage on every change
- **File Export/Import**: Save and load lead sheets as `.leadsheet.json` files
- **PDF Export**: Export professional-quality PDFs with notation and chord diagrams
- **Persistent State**: Work is preserved across browser refreshes

### Time Signatures
- 4/4, 3/4, 2/4, 6/8

## Joy-Con Instrument

A second mode in the same app (the **Joy-Con Instrument** tab) turns Nintendo Switch
Joy-Cons into playable instruments. It is self-contained and shares no state with the
lead sheet editor.

### Requirements

- **Chrome or Edge.** The controllers are driven over WebHID, which Firefox and Safari
  do not implement. The app detects this and says so rather than failing silently.
- **Switch 1 Joy-Cons**, paired over Bluetooth. Switch 2 Joy-Cons changed the protocol
  and are not supported.

### Connecting

1. Hold the small sync button on the Joy-Con rail until the lights run.
2. Pair it in the operating system's Bluetooth settings.
3. Open the Joy-Con Instrument tab and click **Connect a Joy-Con**, then pick it from
   the browser prompt.

Granting access is remembered, so on later visits the controller is picked up
automatically without the prompt.

### Instruments

Each controller is assigned an instrument **independently**, so one hand can play drums
while the other plays the synth. By default the left Joy-Con starts on drum pads and the
right on the melodic synth. Switch either from the on-screen picker, or on the hardware
with **Home** (right Joy-Con) / **Capture** (left) - the player LEDs show which
instrument that hand is holding.

| Instrument | How it plays |
| --- | --- |
| **Drum pads** | Four face buttons are drum pads; SR gives a second row of four. |
| **Air drums** | Strike downward to hit; roll left and right to choose the drum. |
| **Melodic synth** | Face buttons play scale degrees; stick bends, tilt adds vibrato. |

Shared across all three: **SR / L / R** shifts to the second row or register,
**flicking as you trigger** sets velocity, and rumble ticks on every hit.

Melodic-only: **SL / ZL / ZR** sustain, **−/+** shift octave, **stick** bends pitch and
opens the filter, **tilt** adds vibrato.

### Changing key mid-performance

Hold the **stick click** and point the stick around the circle of fifths; twelve o'clock
is C and it runs clockwise, so any key is one movement away. Releasing confirms.

The circle is the right shape for a thumbstick because neighbouring positions are the
closely related keys - small movements are small musical moves. Two settings: *point at
the key* (absolute, fastest) or *flick to step* (relative, harder to overshoot).

It is built to be used without looking. Each step plays a detent cue, pitched so
sharpwards and flatwards feel different, and releasing plays the **key signature**: as
many pulses as the key has accidentals, bright for sharps and deep for flats, with a
single pulse for C. Two bright pulses means you landed on D.

While the stick is selecting a key it does not also bend pitch, so the two uses of the
stick never fight.

### Tuning the air drums

Air drums need calibrating against how you actually swing, so the **Air** tab shows live
motion energy next to the threshold that triggers a hit. Watch the meter while playing:
lower the threshold if gentle swings are missed, raise it if you get phantom hits, and
widen the zones if you keep hitting the wrong drum.

### Haptic feedback

Vibration is treated as an information channel rather than a buzz. The Joy-Con's HD
rumble takes a frequency pair as well as an amplitude, so cues carry *pitch*, and the
vocabulary distinguishes them by pitch, count, and rhythm - which is what people can
actually tell apart through a palm - rather than by strength.

Switching instrument plays that instrument's number: one pulse for the first, two for
the second, and so on, so a switch made on the controller is identifiable without
looking. The **Feel** tab lists every cue with a button to play it on a connected
controller.

Cues live in a registry (`lib/haptics/patterns.ts`) and new ones are added with
`registerPattern()`, so features register their own rather than editing the vocabulary.
Cues carry a priority: one in progress is only displaced by another of equal or higher
priority, so a deliberate signal cannot be swallowed by a stream of note ticks. Beat and
record-arm cues are already defined for the looper.

`HapticEngine` drives all of this from a single timer and writes to the hardware only on
step boundaries. Every rumble command is an HID output report, so firing per input
packet would flood the Bluetooth link and make the haptics lag the playing they
describe.

### Listening (the Listen tab)

With a microphone connected, the app reports what the room sounds like. It needs a
mic permission and shows an input picker, so an audio interface can be used instead of
the built-in mic.

**Pitch content** is shown as a chromagram: every note sounding, folded onto twelve
pitch classes regardless of octave. The seven tallest bars are usually the key and the
strongest is often its root - but it is shown raw rather than converted into a guess,
deliberately. Relative majors and minors contain exactly the same seven notes, so
nothing in the pitch content can separate C major from A minor; neighbouring fifths
share six of seven. An instrument that silently retuned itself on that basis would be
worse than useless live. Reading the bars yourself and setting the key on the circle of
fifths is both faster and more trustworthy.

**Tempo** comes from spectral flux - the frame-to-frame rise in energy, which spikes
when something is struck - autocorrelated to find the lag where the onset pattern
repeats. It needs a few seconds of playing before it commits, and reports a confidence
alongside the figure. Percussion helps; sustained chords alone give it little to lock
onto. Autocorrelation is equally happy at half and double the real tempo, so estimates
are weighted toward the middle of the range to break that tie.

Two analysers run in parallel because the two jobs want opposite windows: chroma needs a
long one to resolve low notes (semitones near C2 are only a few Hz apart), while onset
detection needs a short one or transients smear. The microphone is never connected to
the output - that would be a feedback loop - and speech processing (noise suppression,
auto gain) is off by default because it wrecks music.

Beat *phase* is not tracked yet; the tempo figure is intended to feed the looper's clock
when that is built.

### Sound output

- **Built-in synthesis.** Drums are synthesized in the 808 lineage - oscillators with
  pitch drops for the skins, filtered noise for the metal - with per-voice levels and a
  closed hat that chokes a ringing open hat. The melodic synth is two detuned
  oscillators through a resonant lowpass with a velocity-driven filter envelope.
  Every drum voice has a sample slot (`DrumKit.setSample`) that takes priority over
  synthesis when filled, so adding samples later is a UI change rather than a rewrite.
- **Web MIDI.** Mirrors everything played to a MIDI port: melody on channel 1, drums on
  channel 10 using the General MIDI key map. Needs a virtual port - IAC Driver on macOS,
  loopMIDI on Windows, ALSA or JACK on Linux.

### Structure

```
src/instrument/
├── InstrumentView.tsx           # Layout for the instrument tab
├── types.ts                     # Normalized controller model
├── hooks/
│   └── useInstrument.ts         # Wires controllers, instruments, and outputs together
├── lib/
│   ├── joycon/
│   │   ├── connection.ts        # WebHID lifecycle and controller adoption
│   │   └── normalize.ts         # Raw packets to a normalized snapshot
│   ├── audio/
│   │   ├── engine.ts            # Shared AudioContext and master bus
│   │   ├── drumKit.ts           # Synthesized drums, with sample slots
│   │   └── synth.ts             # Polyphonic melodic synth
│   ├── gesture/strikeDetector.ts  # Air-drum strike detection
│   ├── instruments/             # Instrument interface and the three instruments
│   ├── mapping/router.ts        # Per-controller instrument assignment
│   ├── midi/                    # Web MIDI port and event mirror
│   └── music/scales.ts          # Scales and degree-to-pitch maths
└── components/                  # Connect, instruments, keymap, tuning, output panels
```

### Design notes

Worth knowing before changing any of this:

- **Instruments split reading input from making sound.** `read()` turns a controller
  packet into `InstrumentEvent`s; `render()` turns an event into audio. Keeping them
  separate is what will let a looper record events and replay them through `render()` -
  which means what gets recorded is the *performance*, not audio, so quantization can
  stay non-destructive and a pattern can be replayed through a different instrument
  than it was played on.
- **One AudioContext and one HID hub per page**, held as module singletons. Both wrap
  page-scoped resources, and it means a remount cannot open a second audio context or
  double-wire a controller.
- **`joy-con-webhid` attaches `navigator.hid` listeners as an import side effect**, so
  it is imported dynamically and only after WebHID is confirmed present. A static import
  would blank the whole app in Firefox and Safari.
- **The driver only auto-adopts paired controllers on `DOMContentLoaded`**, which has
  passed by the time React mounts, so `JoyConHub.start()` adopts them instead.
- **Controller packets reach the audio path synchronously**; the live input display
  samples them on a 30fps timer so React never renders between a hit and its sound.

### Not built yet

A looper is the intended next step: tap tempo and free-form recording, layered patterns
switched as scenes, per-layer undo. The event-based instrument design above exists to
support it.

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
│   └── voice/               # Voice recognition components
│       ├── VoiceInput.tsx          # Microphone button and voice recording
│       └── TranscriptDisplay.tsx   # Real-time voice transcript
├── hooks/
│   └── useFileOperations.ts        # File save/load logic
├── lib/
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
- No playback of the lead sheet itself (the Joy-Con instrument is independent of it)
- Single staff per system (no multi-instrument)
- Voice recognition requires browser support (Web Speech API)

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
