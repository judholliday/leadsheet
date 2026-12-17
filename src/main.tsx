import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/layout/ErrorBoundary'
import { SharedView } from './components/share/SharedView'
import { SHARE_PREFIX } from './lib/share'
import { loadChordLibrary } from './lib/guitar'

// A share link opens the song read-only instead of the editor.
const shared = window.location.hash.startsWith(SHARE_PREFIX) ? window.location.hash : null

// Opening a share link in a tab that already has the app open only changes
// the part after "#", which doesn't reload the page: reload so it shows.
window.addEventListener('hashchange', () => {
  if (window.location.hash.startsWith(SHARE_PREFIX) && window.location.hash !== shared) window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {shared ? <SharedView hash={shared} /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)

// Chord shapes are a separate download: start it now, after the page has started drawing.
loadChordLibrary().catch((err) => console.warn('Chord shapes not available:', err))

// Keep a copy of the app on the device, so it opens without a connection.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err) => {
      console.warn('Offline copy not available:', err)
    })
  })
}
