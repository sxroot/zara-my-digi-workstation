import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { demo } from './lib/demo';

// Apply the stored theme before the first paint.
document.documentElement.dataset.theme = demo.prefs.theme;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
