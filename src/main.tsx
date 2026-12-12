import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Capture beforeinstallprompt early before React mounts
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__IEP_DEFERRED_INSTALL__ = e as Window['__IEP_DEFERRED_INSTALL__'];
});

// Register native PWA service worker cleanly (no crash in restricted WebViews)
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Ignore when service workers are unsupported in restricted environments
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);
