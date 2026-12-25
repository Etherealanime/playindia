/**
 * Khelo India — player character + third-person camera.
 *
 * Third-person explorer: WASD/joystick move relative to camera look, drag/joystick
 * look rotates the camera, Shift sprints. Collision via WASM resolveCircle against
 * building/road OBBs. Driving state handled by Game (enter/exit parked vehicles).
 */
import * as THREE from 'three';
import type { InputState } from './Input';

export interface PlayerState {
  x: number;
  z: number;
  yaw: number;            // player facing (world, +x east, -z north)
  camYaw: number;         // camera yaw around player
  camPitch: number;       // camera pitch
  camDist: number;        // camera distance
  speed: number;
  driving: boolean;
}

export class Player {
  readonly state: PlayerState = {
    x: 0, z: 0, yaw: 0, camYaw: 0, camPitch: 0.25, camDist: 7.5, speed: 0, driving: false,
  };

  private readonly resolveCircle: (x: number, z: number, radius: number, applyBounds: boolean) => { x: number; z: number; hit: number };

  // Movement tuning
  private walkSpeed = 3.6;
  private sprintSpeed = 6.4;
  private driveSpeed = 11.0;
  private rotateSpeed = 2.6;   // rad/s for player body turn toward move dir
  private camTurn = 1.6;       // rad/s camera follow

  private radius = 0.45;

  constructor(resolveCircle: (x: number, z: number, radius: number, applyBounds: boolean) => Float32Array) {
    this.resolveCircle = (x, z, r, b) => {
      const r2 = resolveCircle(x, z, r, b);
      return { x: r2[0], z: r2[1], hit: r2[2] };
    };
  }

  /** Spawn at a world position. */
  spawn(x: number, z: number, yaw = 0): void {
    this.state.x = x;
    this.state.z = z;
    this.state.yaw = yaw;
    this.state.camYaw = yaw;
  }

  /** Camera world position (third-person behind player). */
  cameraPosition(): THREE.Vector3 {
    const s = this.state;
    // camera is behind the player relative to camYaw
    const cx = s.x - Math.sin(s.camYaw) * s.camDist;
    const cz = s.z - Math.cos(s.camYaw) * s.camDist;
    const cy = 1.55 + Math.sin(Math.max(0, s.camPitch)) * 1.6;
    return new THREE.Vector3(cx, cy, cz);
  }

  /** Look-at target (slightly above player head). */
  cameraTarget(): THREE.Vector3 {
    return new THREE.Vector3(this.state.x, 0.5, this.state.z);
  }

  get y(): number { return 0; } // flat ground; height from terrain could be added

  /** Update player for one frame. Returns whether position changed (for sim). */
  update(dt: number, input: InputState): boolean {
    const s = this.state;
    const moved = input.move.x !== 0 || input.move.z !== 0;

    // Desired move direction in camera space.
    const forward = new THREE.Vector3(-Math.sin(s.camYaw), 0, -Math.cos(s.camYaw));
    const right = new THREE.Vector3(Math.cos(s.camYaw), 0, Math.sin(s.camYaw));
    let dx = forward.z * input.move.z + right.x * input.move.x; // world x
    let dz = forward.x * input.move.z + right.z * input.move.x; // world z
    const len = Math.hypot(dx, dz);
    if (len > 0) { dx /= len; dz /= len; }

    const maxSpeed = s.driving ? this.driveSpeed : (input.sprint ? this.sprintSpeed : this.walkSpeed);
    const accel = s.driving ? 16 : 10;
    const targetSpeed = moved ? maxSpeed : 0;
    s.speed += (targetSpeed - s.speed) * accel * dt;
    if (s.speed < 0.02) s.speed = 0;

    const mx = dx * s.speed * dt;
    const mz = dz * s.speed * dt;

    // Rotate player body toward movement direction (when walking).
    if (moved && !s.driving) {
      const targetYaw = Math.atan2(dx, dz);
      s.yaw += this.angleDelta(s.yaw, targetYaw) * this.rotateSpeed * dt;
    }

    // Collision resolve against static world + bounds.
    const resolved = this.resolveCircle(s.x + mx, s.z + mz, this.radius, true);
    s.x = resolved.x;
    s.z = resolved.z;
    if (resolved.hit) s.speed *= 0.25; // slide damping on hit

    return moved || s.speed > 0.02;
  }

  private angleDelta(a: number, b: number): number {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  /** Apply camera look input (mouse/touch drag). */
  look(dx: number, dy: number, sensitivity: number): void {
    const s = this.state;
    s.camYaw += dx * sensitivity * 0.001;
    s.camPitch = clamp(s.camPitch + dy * sensitivity * 0.001, -0.9, 0.9);
    // keep camYaw sane
    while (s.camYaw > Math.PI) s.camYaw -= Math.PI * 2;
    while (s.camYaw < -Math.PI) s.camYaw += Math.PI * 2;
  }

  setDriving(driving: boolean): void { this.state.driving = driving; }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
