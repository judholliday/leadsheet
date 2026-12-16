import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ErrorBoundary } from './components/layout/ErrorBoundary'
import { SharedView } from './components/share/SharedView'
import { SHARE_PREFIX } from './lib/share'

// A share link opens the song read-only instead of the editor.
const shared = window.location.hash.startsWith(SHARE_PREFIX) ? window.location.hash : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      {shared ? <SharedView hash={shared} /> : <App />}
    </ErrorBoundary>
  </StrictMode>,
)
