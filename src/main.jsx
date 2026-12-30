import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

const container = document.getElementById('root');
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// The prerendered HTML (scripts/prerender_v16.mjs) is hydrated in place — no blank flash.
const hasInitialData = !!document.getElementById('__INITIAL_DATA__');
if (container) {
  if (hasInitialData) hydrateRoot(container, app);
  else createRoot(container).render(app);
}
