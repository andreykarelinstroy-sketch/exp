import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Prevent third-party browser wallet extensions (e.g., MetaMask inpage.js) from raising
// uncaught errors when injected into sandboxed iframe previews.
window.addEventListener(
  'unhandledrejection',
  (event) => {
    const reason = event.reason as { message?: string; stack?: string } | string | undefined;
    const message = typeof reason === 'string' ? reason : reason?.message || '';
    const stack = typeof reason === 'object' && reason ? reason.stack || '' : '';
    if (
      message.includes('Failed to connect to MetaMask') ||
      stack.includes('chrome-extension://') ||
      stack.includes('moz-extension://') ||
      stack.includes('safari-extension://')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

window.addEventListener(
  'error',
  (event) => {
    const src = event.filename || '';
    const msg = event.message || '';
    const stack =
      event.error && typeof event.error === 'object' && 'stack' in event.error
        ? String((event.error as { stack?: unknown }).stack || '')
        : '';
    if (
      msg.includes('Failed to connect to MetaMask') ||
      stack.includes('chrome-extension://') ||
      src.startsWith('chrome-extension://') ||
      src.startsWith('moz-extension://') ||
      src.startsWith('safari-extension://')
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },
  true
);

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
