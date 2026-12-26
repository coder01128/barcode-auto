// Keep this import first: it removes ?unlock= from the address before analytics starts
import { unlockChecked } from './utils/unlock'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

unlockChecked.then(() => {
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
