/**
 * Khelo India — loading overlay shown while a map streams in.
 */
import { icon } from '../ui/icons';

export class LoadingScreen {
  private root: HTMLElement;
  private el: HTMLElement | null = null;
  private fill: HTMLElement | null = null;
  private status: HTMLElement | null = null;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  mount(): void {
    this.root.innerHTML = `
      <div id="loading-overlay">
        <div class="loading-card">
          <div class="brand" style="display:flex;align-items:center;gap:0.6rem;margin-bottom:0.4rem;">
            <span class="brand__mark">${icon('sparkle', 34)}</span>
            <span class="brand__text">
              <strong class="deva">खेलो इंडिया</strong><small>KHELO INDIA · Patna</small>
            </span>
          </div>
          <div class="brand__text" style="font-size:0.95rem;color:var(--text);font-weight:700;">Loading Patna</div>
          <div class="loading-bar"><div class="loading-bar__fill" id="loading-fill"></div></div>
          <p id="loading-status">Preparing world…</p>
        </div>
      </div>`;
    this.el = document.getElementById('loading-overlay')!;
    this.fill = document.getElementById('loading-fill')!;
    this.status = document.getElementById('loading-status')!;
  }

  setProgress(pct: number, text: string): void {
    if (this.fill) this.fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
    if (this.status) this.status.textContent = text;
  }

  setError(message: string): void {
    if (this.status) this.status.textContent = 'Failed: ' + message;
    if (this.fill) this.fill.style.background = '#b23a2e';
  }

  destroy(): void {
    this.root.innerHTML = '';
    this.el = null; this.fill = null; this.status = null;
  }
}
