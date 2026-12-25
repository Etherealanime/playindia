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
  private readonly canvas: HTMLCanvasElement;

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

  constructor(root: HTMLElement, canvas: HTMLCanvasElement) {
    this.root = root;
    this.canvas = canvas;
  }

  /* ------------------------------------------------------------------ boot */
  async boot(): Promise<void> {
    // 1. Simulation core (WASM preferred, TS fallback).
    this.core = await loadSimCore();

    // 2. Save storage wired to the core.
    this.save = new SaveManager(this.core);

    // 3. Load persisted settings (graphics toggles live here).
    this.settings = this.save.loadSettings();

    // 4. Mount UI shells (lazy-ish, all share this root).
    this.landing = new LandingScreen(this.root, {
      onPrimary: () => this.onPrimary(),
      onFresh: () => this.onFresh(),
      onOpenMaps: () => this.openMapModal(),
      onSavedInfo: () => this.openMapModal(),
      onMapClick: (mapId, live) => this.onMapClick(mapId, live),
    }, EMPTY_SAVE_SUMMARY);
    this.loading = new LoadingScreen(this.root);
    this.mapModal = new MapModal(this.root, (mapId, live) => this.onMapClick(mapId, live));
    this.pauseMenu = new PauseMenu(this.root, this.settings, {
      onResume: () => this.setState('game'),
      onSettings: (s) => this.applySettings(s),
      onRestart: () => this.startGame('patna'),
      onChangeMap: (mapId, live) => this.onMapClick(mapId, live),
    });

    // 5. Show landing + populate saved-journey info.
    this.renderState();
    await this.refreshLandingSave();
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
        this.root.appendChild(this.canvas);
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
      this.root.removeChild(this.canvas);
    } else if (this.state === 'pause') this.pauseMenu!.destroy();
    this.state = next;
    this.renderState();
  }

  private async refreshLandingSave(): Promise<void> {
    if (!this.save) return;
    const loaded = await this.save.load();
    const summary = loaded
      ? loaded.summary
      : { ...importModuleEmptySummary(), exists: false };
    this.landing!.updateSave(summary);
  }

  /* ------------------------------------------------------------------ actions */
  private async onPrimary(): Promise<void> {
    // Continue existing journey or start a fresh one on Patna.
    await this.startGame('patna');
  }

  private async onFresh(): Promise<void> {
    if (this.save) {
      await this.save.deleteSave();
      this.settings = this.save.loadSettings();
      this.pauseMenu!.updateSettings(this.settings);
    }
    await this.startGame('patna');
  }

  private async onMapClick(mapId: string, live: boolean): Promise<void> {
    this.mapModal!.close();
    if (!live) {
      // Coming-soon toast handled by the modal caller.
      return;
    }
    await this.startGame(mapId);
  }

  private openMapModal(): void {
    this.mapModal!.open();
  }

  private async startGame(mapId: string): Promise<void> {
    this.setState('loading');
    this.loading!.setProgress(0, 'Preparing world…');

    try {
      // Build / reuse the 3D game. A new Game per map load keeps chunk state clean.
      if (this.game) this.game.dispose();
      this.game = new Game(this.canvas, this.core!, this.save!, this.settings);

      this.loading!.setProgress(35, 'Loading terrain & buildings…');
      await this.game.loadMap(mapId);

      this.loading!.setProgress(100, 'Ready.');
      await new Promise((r) => setTimeout(r, 250));

      this.settings = this.game.getSettings();
      this.setState('game');

      // Autosave hook is armed inside Game.
      await this.save!.write(this.game.saveMeta());
    } catch (err) {
      console.error('[khelo] start game failed', err);
      this.loading!.setError(String((err as Error)?.message ?? err));
    }
  }

  private applySettings(next: GraphicsSettings): void {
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

function importModuleEmptySummary(): SaveSummary {
  // Inline empty summary so LandingScreen doesn't need a separate import path.
  return {
    exists: false, mapId: 'patna', landmarksFound: 0, landmarksTotal: 10,
    playtimeSeconds: 0, updatedAt: 0, sizeBytes: 0,
  };
}
