import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles-v11.css';

const container = document.getElementById('root');
// The pre-rendered HTML is already in #root for search engines and first paint.
// The interactive app takes over the same node on load.
if (container) container.innerHTML = '';
createRoot(container).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
