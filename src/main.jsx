import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles-v11.css';

const container = document.getElementById('root');
const app = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// v12: the prerendered HTML (scripts/prerender.mjs) is hydrated in place instead of being
// wiped and re-rendered, so there is no blank/"불러오는 중" flash (CLS ≈ 0).
// Pages without __INITIAL_DATA__ (the 404 page) mount client-side as before.
const hasInitialData = !!document.getElementById('__INITIAL_DATA__');

if (container) {
  if (hasInitialData) {
    hydrateRoot(container, app);
  } else {
    createRoot(container).render(app);
  }
}
