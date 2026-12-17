// The app fetches the chord-shape library after the page shows; tests want it from the start.
import { loadChordLibrary } from '../lib/guitar';

await loadChordLibrary();
