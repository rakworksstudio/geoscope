import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { initLive } from './lib/live.js';
import './styles.css';
import './styles-v6.css';
import './styles-v8.css';
import './styles-v9.css';

// Restore a saved live connection (or probe /api/genrank on serverless hosts) before the
// first render. On plain static hosting this is a no-op and the snapshot loads with 0 extra calls.
initLive();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
