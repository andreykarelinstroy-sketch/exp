import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

// Prevent third-party browser wallet extensions (e.g., MetaMask inpage.js) from raising
// uncaught errors when injected into sandboxed iframe previews.
window.addEventListener('unhandledrejection', (event) => {
  const reason = event.reason as { message?: string; stack?: string } | string | undefined;
  const message = typeof reason === 'string' ? reason : reason?.message || '';
  const stack = typeof reason === 'object' && reason ? reason.stack || '' : '';
  if (
    message.includes('Failed to connect to MetaMask') ||
    stack.includes('chrome-extension://') ||
    stack.includes('moz-extension://')
  ) {
    event.preventDefault();
  }
});

window.addEventListener('error', (event) => {
  const src = event.filename || '';
  const msg = event.message || '';
  if (
    msg.includes('Failed to connect to MetaMask') ||
    src.startsWith('chrome-extension://') ||
    src.startsWith('moz-extension://')
  ) {
    event.preventDefault();
  }
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
