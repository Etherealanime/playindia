/**
 * Khelo India — in-game HUD: clock/phase pill, interact prompt, storage indicator,
 * optional FPS readout, and a small 2D minimap canvas.
 */
import type { UserSettings } from '../save/types';
import { icon } from './icons';

export interface HudCallbacks {
  onOpenPause: () => void;
  onInteract?: () => void;
}

export class Hud {
  private readonly container: HTMLElement;
  private readonly cb: HudCallbacks;
  private readonly pill: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly action: HTMLElement;
  private readonly storage: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly minimap: HTMLCanvasElement;
  private readonly mmCtx: CanvasRenderingContext2D;

  private visible = true;
  private actionText = 'Interact';
  private actionKey = 'E';
  private lastFpsTime = 0;
  private frames = 0;

  constructor(cb: HudCallbacks) {
    this.cb = cb;
    this.container = document.createElement('div');
    this.container.id = 'hud';
    this.container.innerHTML = `
      <div class="hud-top">
        <div class="hud-pill" id="hud-pill">
          <span id="hud-clock" class="hud-clock">--:-- AM</span>
          <span id="hud-phase" style="font-size:0.72rem;color:var(--text-muted);font-weight:600;">—</span>
          <button id="hud-menu" class="icon-btn" style="margin-left:0.55rem;">${icon('settings', 16)}</button>
        </div>
        <div id="hud-action" class="hud-action" style="display:none;">
          <kbd id="hud-action-key">E</kbd><span id="hud-action-text">Interact</span>
        </div>
        <div id="hud-storage" style="pointer-events:none;font-size:0.7rem;color:var(--text-muted);background:rgba(255,255,255,0.5);padding:2px 8px;border-radius:6px;border:1px solid var(--line);">Save: 0.0 KB</div>
      </div>
      <div id="hud-fps" class="hud-fps">— FPS</div>
      <canvas id="hud-minimap" width="150" height="150" style="position:absolute;bottom:1rem;right:1rem;width:150px;height:150px;border-radius:10px;border:1px solid rgba(255,255,255,0.55);background:rgba(255,255,255,0.55);backdrop-filter:blur(4px);box-shadow:var(--shadow-md);pointer-events:none;"></canvas>
    `;
    document.body.appendChild(this.container);

    this.pill = document.getElementById('hud-pill')!;
    this.clock = document.getElementById('hud-clock')!;
    this.action = document.getElementById('hud-action')!;
    this.storage = document.getElementById('hud-storage')!;
    this.fps = document.getElementById('hud-fps')!;
    this.minimap = document.getElementById('hud-minimap') as HTMLCanvasElement;
    this.mmCtx = this.minimap.getContext('2d')!;

    document.getElementById('hud-menu')!.addEventListener('click', () => this.cb.onOpenPause());
    document.getElementById('hud-action')!.addEventListener('click', () => this.cb.onInteract?.());

    // Hide FPS unless enabled.
    this.fps.style.display = 'none';
  }

  setVisible(v: boolean): void { this.visible = v; this.container.style.display = v ? '' : 'none'; }

  setFpsEnabled(on: boolean): void { this.fps.style.display = on ? '' : 'none'; }

  setAction(text: string, key = 'E', showing = true): void {
    this.actionText = text; this.actionKey = key;
    (document.getElementById('hud-action-text') as HTMLElement).textContent = text;
    (document.getElementById('hud-action-key') as HTMLElement).textContent = key;
    this.action.style.display = showing ? '' : 'none';
  }

  setStorage(kb: string): void { this.storage.textContent = `Save: ${kb}`; }

  setTime(clock: string, phase: string): void {
    this.clock.textContent = clock;
    document.getElementById('hud-phase')!.textContent = phase;
  }

  tick(now: number): void {
    this.frames++;
    if (now - this.lastFpsTime >= 1000) {
      this.fps.textContent = `${this.frames} FPS`;
      this.frames = 0;
      this.lastFpsTime = now;
    }
  }

  /* Minimap: draw a static slice outline + player dot. Call setMinimapData each frame. */
  setMinimapData({ playerX, playerZ, yaw, bounds, scale = 1 }: {
    playerX: number; playerZ: number; yaw: number; bounds: { minX: number; minZ: number; maxX: number; maxZ: number }; scale?: number;
  }): void {
    const { width, height } = this.minimap;
    const cx = width / 2, cy = height / 2;
    const mmCtx = this.mmCtx;
    mmCtx.clearRect(0, 0, width, height);

    const worldW = bounds.maxX - bounds.minX;
    const worldH = bounds.maxZ - bounds.minZ;
    const fit = Math.min(width / worldW, height / worldH) * 0.82 * scale;
    const ox = cx - ((bounds.minX + bounds.maxX) / 2 - bounds.minX) * fit;
    const oy = cy - ((bounds.minZ + bounds.maxZ) / 2 - bounds.minZ) * fit;

    // Border
    mmCtx.strokeStyle = 'rgba(74,85,104,0.45)';
    mmCtx.lineWidth = 2;
    mmCtx.strokeRect(ox, oy, worldW * fit, worldH * fit);

    // Player dot
    const px = ox + (playerX - bounds.minX) * fit;
    const py = oy + (playerZ - bounds.minZ) * fit;
    mmCtx.fillStyle = '#BF5B36';
    mmCtx.beginPath(); mmCtx.arc(px, py, 4, 0, Math.PI * 2); mmCtx.fill();
    mmCtx.strokeStyle = '#fff'; mmCtx.lineWidth = 1.5; mmCtx.stroke();

    // Heading arrow
    const ax = px + Math.sin(yaw) * 10;
    const ay = py + Math.cos(yaw) * 10;
    mmCtx.beginPath(); mmCtx.moveTo(px, py); mmCtx.lineTo(ax, ay);
    mmCtx.strokeStyle = '#BF5B36'; mmCtx.lineWidth = 2; mmCtx.stroke();
  }

  dispose(): void { this.container.remove(); }
}
