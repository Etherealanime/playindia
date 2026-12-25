/**
 * Khelo India — vehicle rendering.
 *
 * Ambient traffic driven by the WASM simulation (InstancedMesh per kind) plus
 * static enterable parked vehicles from map metadata.
 *
 * Vehicle state stride (from sim): kind, x, z, yaw, speed, color, district,
 * letters, number, brake.
 */
import * as THREE from 'three';
import type { SimSimulation } from './wasm/simCore';
import { GeoBuilder } from './render/procedural/GeoBuilder';

const KIND_CAR = 0, KIND_BIKE = 1, KIND_AUTO = 2, KIND_ERICK = 3, KIND_BUS = 4;

const COLOR_BY_INDEX: [number, number, number][] = [
  [1, 1, 1], [0.92, 0.2, 0.18], [0.2, 0.45, 0.85], [0.9, 0.85, 0.25],
  [0.25, 0.6, 0.3], [0.5, 0.4, 0.45], [0.15, 0.15, 0.18], [0.85, 0.6, 0.25],
];

/** Build a low-poly vehicle geometry (body + cabin + wheels) with fixed part colors. */
function buildVehicleGeometry(): THREE.BufferGeometry {
  const gb = new GeoBuilder();
  const body = [1, 1, 1] as [number, number, number];
  const glass = [0.11, 0.15, 0.2] as [number, number, number];
  const wheel = [0.14, 0.15, 0.16] as [number, number, number];
  gb.boxRot(0, 0.75, 0, 0.95, 0.55, 1.05, 0, body);
  gb.boxRot(0, 1.55, 0, 0.7, 0.45, 0.75, 0, body);
  gb.quadUv(
    [-0.7, 1.55, 0.9], [0.7, 1.55, 0.9], [0.7, 1.95, 0.95], [-0.7, 1.95, 0.95],
    [0, 0], [1, 0], [1, 1], [0, 1], glass,
  );
  const wheelPos: [number, number][] = [[-0.85, -0.95], [0.85, -0.95], [-0.85, 0.95], [0.85, 0.95]];
  for (const [wx, wz] of wheelPos) gb.cylinder(wx, 0.15, wz, 0.16, 0.16, 0.34, 8, wheel);
  return gb.build();
}

function buildBikeGeometry(): THREE.BufferGeometry {
  const gb = new GeoBuilder();
  const body = [1, 1, 1]; const wheel = [0.12, 0.13, 0.14];
  gb.boxRot(0, 0.5, 0, 0.25, 0.2, 0.9, 0, body);
  gb.cylinder(-0.25, 0.2, 0, 0.13, 0.13, 0.28, 6, wheel);
  gb.cylinder(0.25, 0.2, 0, 0.13, 0.13, 0.28, 6, wheel);
  return gb.build();
}

function buildAutoGeometry(): THREE.BufferGeometry {
  const gb = new GeoBuilder();
  const body = [1, 1, 1]; const wheel = [0.14, 0.15, 0.16]; const canopy = [0.85, 0.85, 0.85];
  gb.boxRot(0, 0.85, 0, 0.75, 0.6, 1.25, 0, body);
  gb.boxRot(0, 1.6, 0, 0.55, 0.5, 0.65, 0, body);
  gb.boxRot(0, 2.25, 0, 0.85, 0.18, 0.85, 0, canopy);
  const wPos: [number, number][] = [[-0.65, -0.95], [0.65, -0.95], [-0.65, 0.95], [0.65, 0.95]];
  for (const [wx, wz] of wPos) gb.cylinder(wx, 0.25, wz, 0.14, 0.14, 0.34, 6, wheel);
  return gb.build();
}

function buildBusGeometry(): THREE.BufferGeometry {
  const gb = new GeoBuilder();
  const body = [1, 1, 1]; const glass = [0.11, 0.15, 0.2]; const wheel = [0.14, 0.15, 0.16];
  gb.boxRot(0, 1.1, 0, 1.1, 0.75, 2.6, 0, body);
  for (let i = 0; i < 3; i++) {
    gb.quadUv(
      [-1.05, 0.85, -1.1 + i * 0.9], [1.05, 0.85, -1.1 + i * 0.9],
      [1.05, 1.5, -0.28 + i * 0.9], [-1.05, 1.5, -0.28 + i * 0.9],
      [0, 0], [1, 0], [1, 1], [0, 1], glass,
    );
  }
  const wPos: [number, number][] = [[-1.05, -2.0], [1.05, -2.0], [-1.05, 2.0], [1.05, 2.0]];
  for (const [wx, wz] of wPos) gb.cylinder(wx, 0.3, wz, 0.22, 0.22, 0.4, 6, wheel);
  return gb.build();
}

const KIND_GEO: Record<number, THREE.BufferGeometry> = {
  [KIND_CAR]: buildVehicleGeometry(),
  [KIND_BIKE]: buildBikeGeometry(),
  [KIND_AUTO]: buildAutoGeometry(),
  [KIND_ERICK]: buildAutoGeometry(),
  [KIND_BUS]: buildBusGeometry(),
};

const KIND_HALF: Record<number, number> = {
  [KIND_CAR]: 1.2, [KIND_BIKE]: 0.6, [KIND_AUTO]: 1.0, [KIND_ERICK]: 1.0, [KIND_BUS]: 3.0,
};

export class Vehicles {
  private sim: SimSimulation;
  private meshes: (THREE.InstancedMesh | null)[] = [];
  private parked: THREE.Mesh[] = [];
  private dummy = new THREE.Object3D();

  constructor(sim: SimSimulation, private material: THREE.Material) {
    this.sim = sim;
  }

  init(maxCount: number): void {
    for (const kind of [KIND_CAR, KIND_BIKE, KIND_AUTO, KIND_ERICK, KIND_BUS]) {
      const geo = KIND_GEO[kind];
      const mesh = new THREE.InstancedMesh(geo, this.material, maxCount);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const colors = new Float32Array(maxCount * 3);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.name = `veh-${kind}`;
      mesh.frustumCulled = true;
      this.meshes[kind] = mesh;
    }
  }

  addToScene(scene: THREE.Scene): void {
    for (const m of this.meshes) if (m) scene.add(m);
  }

  /** Place a static enterable parked vehicle. Returns the mesh (caller adds to scene). */
  addParked(kind: number, x: number, z: number, yaw: number, colorIdx: number): THREE.Mesh {
    const geo = KIND_GEO[kind];
    const mesh = new THREE.Mesh(geo, (this.material as THREE.MeshStandardMaterial).clone());
    mesh.position.set(x, 0, z);
    mesh.rotation.y = yaw;
    const c = COLOR_BY_INDEX[colorIdx] ?? [1, 1, 1];
    (mesh.material as THREE.MeshStandardMaterial).color.setRGB(c[0], c[1], c[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = 'parked-vehicle';
    this.parked.push(mesh);
    return mesh;
  }

  getParked(): THREE.Mesh[] { return this.parked; }

  /** Update instances from sim state each frame. Returns count rendered. */
  update(camera: THREE.Camera): number {
    const states = this.sim.vehicleStates();
    const stride = this.sim.vehicleStride();
    const count = Math.floor(states.length / stride);
    let totalDrawn = 0;

    const perKind: Record<number, { matrix: number[]; color: number[]; n: number }> = {};
    for (const kind of Object.keys(KIND_GEO).map(Number)) perKind[kind] = { matrix: [], color: [], n: 0 };

    const camPos = camera.position;
    for (let i = 0; i < count; i++) {
      const o = i * stride;
      const kind = states[o] | 0;
      const x = states[o + 1], z = states[o + 2], yaw = states[o + 3];
      const speed = states[o + 4];
      const colorIdx = states[o + 5] | 0;
      const brake = states[o + 9];

      const d = Math.hypot(x - camPos.x, z - camPos.z);
      if (d > 700) continue;
      const kindGeo = KIND_GEO[kind];
      if (!kindGeo) continue;

      const slot = perKind[kind];
      slot.n++;
      const s = 1 + Math.min(speed, 14) * 0.005;
      const m = this.dummy;
      m.position.set(x, 0, z);
      m.rotation.y = yaw;
      m.scale.set(s, s, s);
      m.updateMatrix();
      const mm = m.matrix.elements;
      for (let j = 0; j < 16; j++) slot.matrix.push(mm[j]);
      const c = COLOR_BY_INDEX[colorIdx] ?? [1, 1, 1];
      const b = brake > 0.5 ? 1.0 : 0.0;
      slot.color.push(c[0] * (1 - b * 0.35), c[1] * (1 - b * 0.35), c[2] * (1 - b * 0.2));
      totalDrawn++;
    }

    for (const kind of Object.keys(perKind).map(Number)) {
      const mesh = this.meshes[kind];
      const slot = perKind[kind];
      if (!mesh) continue;
      mesh.count = slot.n;
      if (slot.n === 0) continue;
      const matAttr = mesh.geometry.getAttribute('instanceMatrix') as THREE.InstancedBufferAttribute;
      if (!matAttr || matAttr.count < slot.n) {
        mesh.geometry.setAttribute('instanceMatrix', new THREE.InstancedBufferAttribute(new Float32Array(slot.matrix), 16));
      } else {
        matAttr.set(slot.matrix);
        matAttr.needsUpdate = true;
      }
      const colAttr = mesh.geometry.getAttribute('instanceColor') as THREE.InstancedBufferAttribute;
      colAttr.set(slot.color);
      colAttr.needsUpdate = true;
      mesh.geometry.drawRange.count = slot.n;
    }
    return totalDrawn;
  }

  dispose(): void {
    for (const m of this.meshes) { if (m) { m.geometry.dispose(); m.removeFromParent(); } }
    for (const m of this.parked) m.removeFromParent();
    this.meshes = []; this.parked = [];
  }
}
