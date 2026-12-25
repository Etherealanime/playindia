/**
 * Khelo India — pedestrian rendering.
 *
 * Crowd driven by the WASM simulation (InstancedMesh: one draw call). Each ped is
 * a tiny low-poly figure (body + head) with per-instance clothing color + matrix.
 *
 * Ped state stride: kind, variant, x, z, yaw, phase, moving, speed.
 */
import * as THREE from 'three';
import type { SimSimulation } from './wasm/simCore';
import { GeoBuilder } from './render/procedural/GeoBuilder';

const PED_STRIDE = 8;

function buildPedGeometry(): THREE.BufferGeometry {
  const gb = new GeoBuilder();
  const body = [1, 1, 1]; const head = [0.95, 0.82, 0.72]; const hair = [0.13, 0.09, 0.07];
  // Body (capsule-ish: box)
  gb.boxRot(0, 0.78, 0, 0.22, 0.5, 0.16, 0, body);
  // Head
  gb.cylinder(0, 1.42, 0, 0.16, 0.16, 0.2, 8, head);
  // hair cap
  gb.cylinder(0, 1.5, 0, 0.17, 0.17, 0.06, 8, hair);
  // arms (thin boxes at sides)
  gb.boxRot(-0.32, 0.9, 0, 0.07, 0.28, 0.07, 0, body);
  gb.boxRot(0.32, 0.9, 0, 0.07, 0.28, 0.07, 0, body);
  return gb.build();
}

const pedGeo = buildPedGeometry();

const CLOTHING: [number, number, number][] = [
  [0.2, 0.45, 0.85], [0.9, 0.85, 0.25], [0.25, 0.6, 0.3], [0.7, 0.35, 0.3],
  [0.5, 0.4, 0.45], [0.85, 0.6, 0.25], [0.15, 0.15, 0.18], [0.92, 0.2, 0.18],
];

export class Pedestrians {
  private sim: SimSimulation;
  private mesh: THREE.InstancedMesh | null = null;
  private dummy = new THREE.Object3D();

  constructor(sim: SimSimulation, private material: THREE.Material) {
    this.sim = sim;
  }

  init(maxCount: number): void {
    const mesh = new THREE.InstancedMesh(pedGeo, this.material, maxCount);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const colors = new Float32Array(maxCount * 3);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.name = 'pedestrians';
    this.mesh = mesh;
  }

  addToScene(scene: THREE.Scene): void {
    if (this.mesh) scene.add(this.mesh);
  }

  update(camera: THREE.Camera): number {
    const states = this.sim.pedStates();
    const stride = this.sim.pedStride();
    const count = Math.floor(states.length / stride);
    const camPos = camera.position;
    const matrix: number[] = [];
    const color: number[] = [];
    let n = 0;

    for (let i = 0; i < count; i++) {
      const o = i * stride;
      const x = states[o + 2], z = states[o + 3], yaw = states[o + 4];
      const variant = states[o + 1] | 0;
      const moving = states[o + 6] > 0.5;
      const d = Math.hypot(x - camPos.x, z - camPos.z);
      if (d > 220) continue;
      n++;
      const m = this.dummy;
      m.position.set(x, 0, z);
      m.rotation.y = yaw;
      m.scale.set(1, moving ? 1.0 : 0.95, 1);
      m.updateMatrix();
      const mm = m.matrix.elements;
      for (let j = 0; j < 16; j++) matrix.push(mm[j]);
      const c = CLOTHING[variant % CLOTHING.length];
      color.push(c[0], c[1], c[2]);
    }

    if (!this.mesh) return 0;
    this.mesh.count = n;
    if (n === 0) return 0;
    const matAttr = this.mesh.geometry.getAttribute('instanceMatrix') as THREE.InstancedBufferAttribute;
    if (!matAttr || matAttr.count < n) {
      this.mesh.geometry.setAttribute('instanceMatrix', new THREE.InstancedBufferAttribute(new Float32Array(matrix), 16));
    } else {
      matAttr.set(matrix);
      matAttr.needsUpdate = true;
    }
    const colAttr = this.mesh.geometry.getAttribute('instanceColor') as THREE.InstancedBufferAttribute;
    colAttr.set(color);
    colAttr.needsUpdate = true;
    this.mesh.geometry.drawRange.count = n;
    return n;
  }

  dispose(): void {
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.removeFromParent(); }
    this.mesh = null;
  }
}
