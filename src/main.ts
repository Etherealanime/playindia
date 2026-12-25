/**
 * Khelo India — main entry point.
 *
 * Boot sequence (redesigned for instant landing page):
 *  1. Import display fonts (non-blocking stylesheet loads).
 *  2. Create the app container; render ONLY the lightweight Landing Screen.
 *  3. NO WebGL canvas, NO Three.js, NO WASM initialization on page load.
 *  4. Game / Three.js / WebAssembly load dynamically via import() AFTER user clicks Play.
 *
 * A pure-TypeScript simulation fallback is used when WASM cannot load.
 */
import './styles/tokens.css';
import './styles/game.css';
import '@fontsource-variable/fraunces/index.css';
import '@fontsource-variable/manrope/index.css';
import '@fontsource/noto-sans-devanagari/400.css';
import '@fontsource/tiro-devanagari-hindi/400.css';

import { App } from './App';

// Minimal bootstrap: create app element, mount landing screen.
// NO canvas creation, NO WebGL, NO heavy JS on initial load.
function bootstrap() {
  const appEl = document.getElementById('app');
  if (!appEl) throw new Error('#app element missing');

  // Immediately mount the landing screen — no canvas, no WebGL, instant paint.
  const app = new App(appEl, null); // pass null canvas; created later on Play
  app.boot().catch((err) => {
    console.error('[khelo] boot failed', err);
    // Fallback: show error card instead of blank screen
    appEl.innerHTML = `
      <div style="padding:2rem;font-family:system-ui,sans-serif;color:#7a2a24;text-align:center;">
        <h2 style="font-family:Georgia,serif;">खेलो इंडिया</h2>
        <p>Failed to start: ${String((err as Error)?.message ?? err)}</p>
        <button onclick="location.reload()" style="padding:0.6rem 1.2rem;border:1px solid #7a2a24;color:#7a2a24;border-radius:8px;cursor:pointer;">Retry</button>
      </div>
    `;
  });
  window.__kheloApp = app;

  // *** Error boundaries: catch unhandled JS errors and promise rejections ***
  window.onerror = (message, source, lineno, col, error) => {
    console.error('[khelo] unhandled error:', message, source, lineno, col, error);
    // If we're still in landing state, show error card
    if (window.__kheloApp && window.__kheloApp instanceof App && window.__kheloApp.state === 'landing') {
      const appEl = document.getElementById('app');
      if (appEl) {
        appEl.innerHTML = `
          <div style="padding:2rem;font-family:system-ui,sans-serif;color:#7a2a24;text-align:center;">
            <h2 style="font-family:Georgia,serif;">खेलो इंडिया</h2>
            <p>Runtime error: ${String(message)}</p>
            <button onclick="location.reload()" style="padding:0.6rem 1.2rem;border:1px solid #7a2a24;color:#7a2a24;border-radius:8px;cursor:pointer;">Retry</button>
          </div>
        `;
      }
    }
    return false; // prevent default error handling
  };

  window.onunhandledrejection = (event) => {
    console.error('[khelo] unhandled promise rejection:', event.reason);
    // If we're in landing state, show simplified error
    if (window.__kheloApp && window.__kheloApp instanceof App && window.__kheloApp.state === 'landing') {
      const appEl = document.getElementById('app');
      if (appEl) {
        appEl.innerHTML = `
          <div style="padding:2rem;font-family:system-ui,sans-serif;color:#7a2a24;text-align:center;">
            <h2 style="font-family:Georgia,serif;">खेलो इंडिया</h2>
            <p>Promise error during startup</p>
            <button onclick="location.reload()" style="padding:0.6rem 1.2rem;border:1px solid #7a2a24;color:#7a2a24;border-radius:8px;cursor:pointer;">Retry</button>
          </div>
        `;
      }
    }
  };

  // Pause simulation when the tab is hidden (save state, stop looping).
  const onVis = () => app.setPaused(document.visibilityState === 'hidden');
  document.addEventListener('visibilitychange', onVis, { passive: true });
  window.addEventListener('beforeunload', () => app.setPaused(true), { passive: true });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  else bootstrap();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}