/**
 * Khelo India — main entry point.
 *
 * Boot order:
 *  1. Import display fonts (@fontsource CSS + Devanagari).
 *  2. Create the WebGL canvas sized to the viewport.
 *  3. Mount the App state machine (landing → loading → game → pause).
 *  4. Handle resize + visibility (pause on tab hide).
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

declare global {
  interface Window { __kheloApp?: App; }
}

function bootstrap() {
  const appEl = document.getElementById('app');
  if (!appEl) throw new Error('#app element missing');

  // Create the Three.js canvas up front so CSS can measure it; Game takes ownership.
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  canvas.style.display = 'block';
  appEl.appendChild(canvas);

  const app = new App(appEl, canvas);
  app.boot().catch((err) => {
    console.error('[khelo] boot failed', err);
    appEl.innerHTML = `
      <div style="padding:2rem;font-family:system-ui, sans-serif;color:#7a2a24;text-align:center;">
        <h2 style="font-family:Georgia,serif;">खेलो इंडिया</h2>
        <p>Failed to start: ${String((err as Error)?.message ?? err)}</p>
        <button onclick="location.reload()" style="padding:0.6rem 1.2rem;border:1px solid #7a2a24;color:#7a2a24;border-radius:8px;cursor:pointer;">Retry</button>
      </div>`;
  });
  window.__kheloApp = app;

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
