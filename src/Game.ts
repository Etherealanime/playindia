/**
 * Khelo India — Game.
 *
 * Owns the Three.js renderer, scene, camera, atmosphere, post-processing, world
 * (PatnaWorld), player, vehicles, pedestrians, HUD and the render loop.
 *
 * Quality presets + dynamic pixel-ratio scaling are resolved here from the user's
 * GraphicsSettings, and per-effect toggles flow to Atmosphere / PostFX.
 */
import * as THREE from 'three';
import { createRenderer, type EffectiveQuality, type QualityProfile, PROFILES } from './render/Renderer';
import { Atmosphere } from './render/Atmosphere';
import { PostFX } from './render/postprocess/PostFX';
import { U } from './render/uniforms';
import { PatnaWorld } from './maps/patna';
import { getProceduralTextures, ensureDisplayFonts } from './render/materials/proceduralTextures';
import { createMaterialLibrary } from './render/materials/materialLibrary';
import { Input } from './Input';
import { Player } from './Player';
import { Vehicles } from './Vehicles';
import { Pedestrians } from './Pedestrians';
import { Hud } from './ui/Hud';
import { MobileControls } from './ui/MobileControls';
import type { SimCore } from './wasm/simCore';
import { SaveManager, blankMeta, formatStorage } from './save/SaveManager';
import type { UserSettings, SaveMeta } from './save/types';
import { metaFromSettings } from './save/SaveManager';

const MOBILE_BREAKPOINT = 768;

// Entity count caps per quality profile
const ENTITY_COUNTS = {
  low:  { vehicles: 12, pedestrians: 20, trees: 150 },
  balanced: { vehicles: 24, pedestrians: 40, trees: 300 },
  high:   { vehicles: 45, pedestrians: 70, trees: 500 },
};

function projectPoint(lat: number, lon: number): [number, number] {
  const mPerLon = 111320 * Math.cos((25.6115 * Math.PI) / 180);
  const mPerLat = 110540;
  return [(lon - 85.1435) * mPerLon, (25.6115 - lat) * mPerLat];
}

export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly atmosphere: Atmosphere;
  readonly postFX: PostFX;

  private readonly input: Input;
  private readonly player: Player;
  private readonly hud: Hud;
  private readonly mobile: MobileControls;
  private readonly save: SaveManager;

  private world: PatnaWorld | null = null;
  private vehicles!: Vehicles;
  private pedestrians!: Pedestrians;

  private settings: UserSettings;
  private profile!: QualityProfile;
  private effectQuality!: EffectiveQuality;

  private textures: ReturnType<typeof getProceduralTextures> | null = null;
  private materials!: ReturnType<typeof createMaterialLibrary>;

  private animId: number | null = null;
  private lastTime = 0;
  private fpsSamples: number[] = [];
  private fpsTime = 0;
  private dynamicPixelRatio = 1;

  private saveTimer = 0;
  private readonly saveInterval = 30; // seconds

  constructor(
    canvas: HTMLCanvasElement,
    private readonly simCore: SimCore,
    save: SaveManager,
    settings: UserSettings,
  ) {
    this.canvas = canvas;
    this.save = save;
    this.settings = settings;
    this.effectQuality = this.qualitySettingToEffective(settings.quality);
    this.profile = PROFILES[this.effectQuality];

    this.renderer = createRenderer(canvas, this.profile);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xf0d5b3, 0.00085);
    this.camera = new THREE.PerspectiveCamera(55, canvas.clientWidth / Math.max(1, canvas.clientHeight), 0.3, 1200);

    this.atmosphere = new Atmosphere(this.scene);
    this.postFX = new PostFX(this.renderer, this.scene, this.camera, canvas.clientWidth, canvas.clientHeight, this.renderer.getPixelRatio());

    this.hud = new Hud({ onOpenPause: () => this.onPause(), onInteract: () => this.onInteract() });
    this.input = new Input(document.body);
    // resolveCircle wired lazily once world exists.
    this.player = new Player((x, z, r, b) => this.world!.sim.resolveCircle(x, z, r, b));
    this.mobile = new MobileControls();

    this.hud.setFpsEnabled(this.settings.showFps);
    this.applySettingsFromUser(settings);
  }

  /* ------------------------------------------------------------------ setup */

  async loadMap(mapId: string): Promise<void> {
    if (mapId !== 'patna') throw new Error(`Map ${mapId} is not live`);
    const meta = (await (await fetch('/maps/patna/patna-meta.json')).json()) as import('./maps/types').MapMeta;
    const geojson = (await (await fetch('/maps/patna/patna-slice.geojson')).json()) as any;

    this.textures = await getProceduralTextures(4);
    this.materials = createMaterialLibrary(this.textures);

    // Load display fonts once with a timeout so canvas lettering renders crisply
    // without hanging in headless/browser environments.
    await ensureDisplayFonts().catch(() => {});

    const sim = this.simCore.createSim(Date.now());
    this.world = new PatnaWorld(sim, this.materials, this.textures);
    await this.world.load(meta, geojson);
    this.scene.add(this.world.group);

    const prof = this.profile;
    sim.spawnTraffic(prof.trafficCount, 2026);
    sim.spawnPedestrians(prof.pedCount, 2027);

    this.vehicles = new Vehicles(sim, this.materials.vehiclePaint);
    this.vehicles.init(prof.trafficCount);
    this.vehicles.addToScene(this.scene);
    for (const parked of this.vehicles.getParked()) this.scene.add(parked);
    for (const pv of meta.parkedVehicles) {
      const [x, z] = projectPoint(pv.lat, pv.lon);
      const kind = pv.type === 'car' ? 0 : pv.type === 'auto' ? 2 : 3;
      this.scene.add(this.vehicles.addParked(kind, x, z, pv.yaw, 0));
    }

    this.pedestrians = new Pedestrians(sim, this.materials.clothing);
    this.pedestrians.init(prof.pedCount);
    this.pedestrians.addToScene(this.scene);

    const [sx, sz] = projectPoint(meta.spawn.lat, meta.spawn.lon);
    this.player.spawn(sx, sz, meta.spawn.yaw);

    this.atmosphere.followCamera(this.camera);

    this.onResize();
    window.addEventListener('resize', () => this.onResize());

    if (! (window as any).__kheloMobileCb) {
      (window as any).__kheloMobileCb = true;
      this.mobile.onInput((v: any) => {
        (this as any)._mobileIntent = v;
      });
    }

    this.hud.setVisible(true);
    this.updateHudTime();
  }

  private _mobileIntent: any = null;

  private onResize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.postFX.setSize(w, h, this.renderer.getPixelRatio());
    this.hud.setMinimapData({
      playerX: this.player.state.x, playerZ: this.player.state.z, yaw: this.player.state.yaw,
      bounds: { minX: -4200, minZ: -1900, maxX: 3700, maxZ: 2000 },
    });
  }

  applySettingsFromUser(settings: UserSettings): void {
    this.settings = settings;
    this.effectQuality = this.qualitySettingToEffective(settings.quality);
    this.profile = PROFILES[this.effectQuality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.profile.pixelRatioCap));
    this.dynamicPixelRatio = this.renderer.getPixelRatio();
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = this.effectQuality === 'low' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.needsUpdate = true;
    this.postFX.setSize(this.canvas.clientWidth, this.canvas.clientHeight, this.renderer.getPixelRatio());

    this.atmosphere.applyShadowQuality(
      this.profile.shadowMapSize, this.profile.shadowExtent, this.effectQuality, this.settings.shadows,
    );
    this.atmosphere.setShadowType(this.renderer, this.effectQuality);

    this.postFX.configure({
      bloom: this.settings.bloomGrading && this.profile.postAllowed,
      grading: this.settings.bloomGrading && this.profile.postAllowed,
      night: this.atmosphere.night,
      golden: this.atmosphere.golden,
    }, this.profile.postAllowed);

    U.uWaterDetail.value = this.settings.waterDetail ? 1 : 0;
    this.hud.setFpsEnabled(this.settings.showFps);

    const mobileLike = window.innerWidth < MOBILE_BREAKPOINT || (window.navigator as any).maxTouchPoints > 1;
    this.mobile.setEnabled(mobileLike);
  }

  applySettings(settings: UserSettings): void {
    this.applySettingsFromUser(settings);
  }

  private qualitySettingToEffective(q: string): EffectiveQuality {
    if (q === 'auto') return 'balanced';
    return q as EffectiveQuality;
  }

  /* ------------------------------------------------------------------ main loop */

  resume(): void {
    if (this.animId) return;
    this.lastTime = performance.now();
    this.loop();
  }

  pause(): void {
    if (this.animId) { cancelAnimationFrame(this.animId); this.animId = null; }
  }

  private loop(): void {
    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    dt = Math.min(dt, 0.05);

    const input = this.input.tick();
    const mob = (this as any)._mobileIntent;
    if (mob) {
      input.move = mob.move;
      if (mob.interact) input.interact = true;
      input.sprint = mob.sprint;
      (this as any)._mobileIntent = null;
    }

    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    if (input.look.dx || input.look.dy) {
      this.player.look(input.look.dx, input.look.dy, this.settings.sensitivity);
    }

    const moved = this.player.update(dt, input);
    const driving = this.player.state.driving;
    const sim = this.world!.sim;
    sim.update(dt, this.player.state.x, this.player.state.z, this.player.state.speed, driving);

    this.atmosphere.tick(dt);
    this.atmosphere.setShadowFocus(
      this.player.state.x, this.player.state.z, camDir.x, camDir.z, this.renderer,
    );

    U.uTime.value = now;

    const vCount = this.vehicles.update(this.camera);
    const pCount = this.pedestrians.update(this.camera);
    void vCount; void pCount; void moved;

    this.postFX.configure({
      bloom: this.settings.bloomGrading && this.profile.postAllowed,
      grading: this.settings.bloomGrading && this.profile.postAllowed,
      night: this.atmosphere.night,
      golden: this.atmosphere.golden,
    }, this.profile.postAllowed);
    this.postFX.update(dt);

    this.atmosphere.followCamera(this.camera);
    this.camera.position.copy(this.player.cameraPosition());
    this.camera.lookAt(this.player.cameraTarget());

    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.postFX.render(dt);

    this.updateHudTime();
    this.hud.tick(now);
    this.hud.setMinimapData({
      playerX: this.player.state.x, playerZ: this.player.state.z, yaw: this.player.state.yaw,
      bounds: { minX: -4200, minZ: -1900, maxX: 3700, maxZ: 2000 },
    });

    this.fpsSamples.push(dt);
    this.fpsTime += dt;
    if (this.fpsTime >= 1) {
      const fps = 1 / (this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length);
      this.fpsSamples = []; this.fpsTime = 0;
      this.adjustPixelRatio(fps);
    }

    this.saveTimer += dt;
    if (this.saveTimer >= this.saveInterval) {
      this.saveTimer = 0;
      this.save.write(this.saveMeta()).catch(() => {});
    }

    this.animId = requestAnimationFrame(() => this.loop());
  }

  private adjustPixelRatio(fps: number): void {
    if (this.settings.quality !== 'auto') return;
    const cap = this.profile.pixelRatioCap;
    const min = this.profile.minPixelRatio;
    if (fps < 30 && this.dynamicPixelRatio > min) {
      this.dynamicPixelRatio = Math.max(min, this.dynamicPixelRatio - 0.15);
    } else if (fps > 55 && this.dynamicPixelRatio < cap) {
      this.dynamicPixelRatio = Math.min(cap, this.dynamicPixelRatio + 0.1);
    }
    this.renderer.setPixelRatio(this.dynamicPixelRatio);
    this.postFX.setSize(this.canvas.clientWidth, this.canvas.clientHeight, this.dynamicPixelRatio);
  }

  private updateHudTime(): void {
    const a = this.atmosphere;
    this.hud.setTime(a.clock, a.phaseLabel);
  }

  /* ------------------------------------------------------------------ interactions */

  private onPause(): void {
    // App listens via HUD menu button; the App sets pause state.
    void 0;
  }

  private onInteract(): void {
    void 0;
  }

  /* ------------------------------------------------------------------ save */

  saveMeta(): SaveMeta {
    const s = this.player.state;
    return {
      ...blankMeta(0),
      playerX: s.x,
      playerZ: s.z,
      playerYaw: s.yaw,
      camYaw: s.camYaw,
      camPitch: s.camPitch,
      camDist: s.camDist,
      audio: this.settings.audio ? 1 : 0,
      sensitivity: this.settings.sensitivity,
      timeOfDay: this.atmosphere.hour,
      showFps: this.settings.showFps ? 1 : 0,
    } as SaveMeta;
  }

  getSettings(): UserSettings { return this.settings; }

  dispose(): void {
    this.pause();
    this.world?.dispose();
    this.vehicles?.dispose();
    this.pedestrians?.dispose();
    this.postFX.dispose();
    this.hud.dispose();
    this.mobile.dispose();
  }
}
