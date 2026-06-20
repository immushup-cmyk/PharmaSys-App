import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// We removed the local Dexie DB seeding because we are now using Firebase.
// The theme can be managed inside the Settings page or App layout in the future.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
