import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Capture beforeinstallprompt early before React mounts
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__IEP_DEFERRED_INSTALL__ = e as Window['__IEP_DEFERRED_INSTALL__'];
});

// Register auto-updating PWA service worker cleanly (no crash in restricted WebViews)
try {
  registerSW({ immediate: true });
} catch {
  // Ignore when service workers are unsupported in restricted environments
}

createRoot(document.getElementById('root')!).render(<App />);
