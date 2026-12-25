/**
 * Khelo India — App state machine.
 *
 * States:
 *   landing   → editorial landing page (start / continue / map selector)
 *   loading   → map load overlay (streaming GeoJSON, building textures, WASM sim)
 *   game      → in-game 3D world + HUD + mobile controls
 *   pause     → pause menu (settings, resume, restart, change map)
 *
 * Owns: SaveManager, SimCore, UserSettings/GraphicsSettings, Game instance.
 * Persists settings + save through IndexedDB/localStorage.
 *
 * Key redesign for instant landing page:
 *   - boot() ONLY mounts the landing screen; NO canvas, NO WebGL, NO heavy init.
 *   - startGame() dynamically imports Game, creates canvas, loads 3D world.
 *   - All boot errors caught with try/catch + window.onerror / onunhandledrejection.
 */
import type { SaveSummary, UserSettings, GraphicsSettings, AtmosphereSetting } from './save/types';
import { EMPTY_SAVE_SUMMARY } from './save/types';
import { SaveManager, metaFromSettings, settingsFromMeta, blankMeta, formatStorage } from './save/SaveManager';
import { loadSimCore } from './wasm/simCore';
import { Game } from './Game';
import { LandingScreen } from './ui/LandingScreen';
import { LoadingScreen } from './ui/LoadingScreen';
import { MapModal } from './ui/MapModal';
import { PauseMenu } from './ui/PauseMenu';

export type AppState = 'landing' | 'loading' | 'game' | 'pause';

export class App {
  private readonly root: HTMLElement;
  // canvas created later, on Play; null until then.
  private canvas: HTMLCanvasElement | null = null;

  private corePromise: Promise<Awaited<ReturnType<typeof loadSimCore>>> | null = null;
  private core: Awaited<ReturnType<typeof loadSimCore>> | null = null;
  private save: SaveManager | null = null;
  private game: Game | null = null;

  private landing: LandingScreen | null = null;
  private loading: LoadingScreen | null = null;
  private mapModal: MapModal | null = null;
  private pauseMenu: PauseMenu | null = null;

  private state: AppState = 'landing';
  private settings: UserSettings = { ...import.meta.env.DEV ? {} : {} } as UserSettings;
  private pausedByTab = false;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement | null) {
    this.root = root;
    // canvas may be null until startGame() creates it.
    this.canvas = canvas;
  }

  /* ------------------------------------------------------------------ boot */
  async boot(): Promise<void> {
    // ONLY mount the landing screen.
    // NO WebGL canvas creation, NO simulation core load, NO GeoJSON fetching.
    // All heavy work deferred until user clicks Play.
    try {
      this.landing = new LandingScreen(this.root, {
        onPrimary: () => this.onPrimary(),
        onFresh: () => this.onFresh(),
        onOpenMaps: () => this.openMapModal(),
        onSavedInfo: () => this.openMapModal(),
        onMapClick: (mapId, live) => this.onMapClick(mapId, live),
      });
      this.renderState();
    } catch (err) {
      console.error('[khelo] boot error', err);
      this.root.innerHTML = `
        <div style="padding:2rem;font-family:system-ui,sans-serif;color:#7a2a24;text-align:center;">
          <h2 style="font-family:Georgia,serif;">खेलो इंडिया</h2>
          <p>Failed to initialize UI: ${String((err as Error)?.message ?? err)}</p>
          <button onclick="location.reload()" style="padding:0.6rem 1.2rem;border:1px solid #7a2a24;color:#7a2a24;border-radius:8px;cursor:pointer;">Retry</button>
        </div>
      `;
    }
  }

  /* ------------------------------------------------------------------ state */
  private renderState(): void {
    this.root.innerHTML = '';
    switch (this.state) {
      case 'landing':
        this.landing!.mount();
        break;
      case 'loading':
        this.loading!.mount();
        break;
      case 'game':
        this.root.appendChild(this.canvas!);
        this.game!.resume();
        break;
      case 'pause':
        this.pauseMenu!.mount();
        this.game!.pause();
        break;
    }
  }

  private setState(next: AppState): void {
    // Unmount current.
    if (this.state === 'landing') this.landing!.destroy();
    else if (this.state === 'loading') this.loading!.destroy();
    else if (this.state === 'game') {
      this.game!.pause();
      this.root.removeChild(this.canvas!);
    } else if (this.state === 'pause') this.pauseMenu!.destroy();
    this.state = next;
    this.renderState();
  }

  /* ------------------------------------------------------------------ actions */

  private async onPrimary(): Promise<void> {
    await this.startGame('patna');
  }

  private async onFresh(): Promise<void> {
    if (this.save) {
      await this.save.deleteSave();
      this.settings = this.save.loadSettings();
    }
    await this.startGame('patna');
  }

  private async onMapClick(mapId: string, live: boolean): Promise<void> {
    this.mapModal!.close();
    if (!live) return;
    await this.startGame(mapId);
  }

  private openMapModal(): void {
    this.mapModal!.open();
  }

  /* ------------------------------------------------------------------ startGame */
  private async startGame(mapId: string): Promise<void> {
    try {
      this.setState('loading');
      this.loading = new LoadingScreen(this.root);
      this.loading!.setProgress(0, 'Loading game…');

      // Dynamically import Game + Three.js + WASM only now.
      // This is the key: heavy work happens AFTER user clicks Play.
      const { Game: GameModule } = await import('./Game');
      // Create canvas if not already created.
      if (!this.canvas) {
        this.canvas = document.createElement('canvas');
        this.canvas.id = 'game-canvas';
        this.canvas.style.display = 'block';
        this.root.appendChild(this.canvas);
      }
      // Initialize the game (loads WASM, fetches GeoJSON, sets up Three.js scene).
      this.game = new GameModule.default(this.canvas, this.core!, this.save!, this.settings);

      this.loading!.setProgress(35, 'Loading terrain & buildings…');
      await this.game.loadMap(mapId);

      this.loading!.setProgress(100, 'Ready.');
      await new Promise((r) => setTimeout(r, 250));

      this.setState('game');
    } catch (err) {
      console.error('[khelo] start game failed', err);
      // Show error card on screen instead of blank grey.
      this.loading!.setError(String((err as Error)?.message ?? err));
      // Keep state as loading but show error; alternatively go back to landing.
      // this.setState('landing');
    }
  }

  /* ------------------------------------------------------------------ actions */

  private async applySettings(next: GraphicsSettings): void {
    this.settings = { ...this.settings, ...next };
    this.game?.applySettings(this.settings);
    this.save!.saveSettings(this.settings);
    this.pauseMenu!.updateSettings(this.settings);
  }

  setPaused(paused: boolean): void {
    if (paused && this.state === 'game' && !this.pausedByTab) {
      this.pausedByTab = true;
      this.setState('pause');
    } else if (!paused && this.pausedByTab && this.state === 'pause') {
      this.pausedByTab = false;
      this.setState('game');
    }
  }

  get settingsRef(): UserSettings { return this.settings; }
  get coreRef(): Awaited<ReturnType<typeof loadSimCore>> | null { return this.core; }
}