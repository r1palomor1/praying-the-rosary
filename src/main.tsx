import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { scheduleStartupSnapshots } from './data-safety/snapshots'
import { loadLetters } from './styles/letters'
import { keepSize } from './utils/noZoom'

keepSize()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Keep a copy of the person's data, once the first screen is up. Never blocks the app.
scheduleStartupSnapshots()

loadLetters()
