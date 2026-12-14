import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { PrivyRoot } from './auth/PrivyRoot.tsx'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrivyRoot>
      <App />
    </PrivyRoot>
  </StrictMode>,
)
