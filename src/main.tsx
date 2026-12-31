import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Recover once if a standalone PWA tries to load a stale hashed chunk after a redeploy
const RELOAD_KEY = 'poster-archive-chunk-reload';
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    if (!sessionStorage.getItem(RELOAD_KEY)) {
      sessionStorage.setItem(RELOAD_KEY, '1');
      window.location.reload();
    }
  } catch {
    window.location.reload();
  }
});

// Register service worker in production builds and proactively check for updates
if (import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        registration.update().catch(() => {});
      }
    },
    onRegisterError(err) {
      console.warn('Service worker registration skipped:', err);
    },
  });
} else if ('serviceWorker' in navigator) {
  // Clean up any stale dev-sw.js left over from earlier preview sessions
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => {
      regs.forEach((reg) => {
        if (reg.active?.scriptURL.includes('dev-sw')) {
          reg.unregister().catch(() => {});
        }
      });
    })
    .catch(() => {});
}

// Clear one-time reload marker after successful boot
window.setTimeout(() => {
  try {
    sessionStorage.removeItem(RELOAD_KEY);
  } catch {
    // ignore
  }
}, 5000);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>,
);
