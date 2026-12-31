import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './v16/components/ErrorBoundary.jsx';
import './styles.css';

const container = document.getElementById('root');
const app = (
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

// The prerendered HTML (scripts/prerender.mjs) is hydrated in place — no blank flash.
const hasInitialData = !!document.getElementById('__INITIAL_DATA__');
if (container) {
  if (hasInitialData) hydrateRoot(container, app);
  else createRoot(container).render(app);
}
