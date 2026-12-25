import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Vector2 } from 'three';
import { ColorGradingShader } from '../shaders/grading';

export interface PostConfig {
  bloom: boolean;
  grading: boolean;
  night: number;
  golden: number;
}

/**
 * Selective HDR bloom + custom colour grading + ACES tone mapping.
 *
 * Pipeline: RenderPass (linear HDR) → UnrealBloomPass (thresholded, only emissives,
 * sun glints and headlights) → ColorGradingPass → OutputPass (ACES Filmic + sRGB).
 * In Low/Mobile or when dynamic resolution dips, `bypass()` sends the scene straight
 * to the renderer (which still applies ACES tone mapping directly).
 */
export class PostFX {
  readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly gradePass: ShaderPass;
  private readonly outputPass: OutputPass;
  private readonly renderer: WebGLRenderer;
  private readonly scene: Scene;
  private readonly camera: PerspectiveCamera;
  bloomWanted = true;
  gradingWanted = true;
  enabled = false;
  width = 1;
  height = 1;
  pixelRatio = 1;

  constructor(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, width: number, height: number, pixelRatio: number) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;

    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);

    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    this.bloomPass = new UnrealBloomPass(new Vector2(width, height), 0.42, 0.62, 0.92);
    this.composer.addPass(this.bloomPass);

    this.gradePass = new ShaderPass(ColorGradingShader);
    this.composer.addPass(this.gradePass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);

    this.bloomPass.enabled = true;
    this.gradePass.enabled = true;
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.width = width;
    this.height = height;
    this.pixelRatio = pixelRatio;
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width * pixelRatio, height * pixelRatio);
  }

  /** Update pass enablement from user settings + resolved quality + dynamic downgrade. */
  configure(cfg: PostConfig, postAllowed: boolean): void {
    const usePost = postAllowed && (cfg.bloom || cfg.grading);
    this.enabled = usePost;
    this.bloomPass.enabled = cfg.bloom;
    this.gradePass.enabled = cfg.grading;
    this.outputPass.enabled = true;
    this.bloomPass.strength = 0.34 + cfg.night * 0.36 + cfg.golden * 0.1;
    this.bloomPass.radius = 0.55 + cfg.golden * 0.14;
    this.bloomPass.threshold = 0.9 - cfg.night * 0.08;
    const u = this.gradePass.uniforms;
    const k = cfg.night;
    (u.uHighlightTint.value as number[])[0] = 1.07 + cfg.golden * 0.03;
    (u.uHighlightTint.value as number[])[1] = 1.0 - cfg.golden * 0.01;
    (u.uHighlightTint.value as number[])[2] = 0.9 - k * 0.06;
    (u.uShadowTint.value as number[])[0] = 0.93 - k * 0.05;
    (u.uShadowTint.value as number[])[1] = 0.98;
    (u.uShadowTint.value as number[])[2] = 1.06 + k * 0.06;
    u.uContrast.value = 1.055 + (1 - k) * 0.01;
    u.uSaturation.value = 1.08 - k * 0.06;
    u.uWarmth.value = 0.85 + cfg.golden * 0.5 - k * 0.25;
    u.uVignette.value = 0.3 + k * 0.1;
    u.uLift.value = 0.008 + k * 0.003;
  }

  update(dt: number): void {
    this.gradePass.uniforms.uTime.value = (this.gradePass.uniforms.uTime.value as number) + dt;
  }

  render(dt: number): void {
    if (!this.enabled) {
      // Direct path: ACESFilmic tone mapping + sRGB output handled by WebGLRenderer.
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render(dt);
  }

  dispose(): void {
    this.composer.dispose();
    this.bloomPass.dispose();
  }
}
