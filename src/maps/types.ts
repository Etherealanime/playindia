/** Shared map data contracts for Khelo India's multi-map architecture. */

export interface Projection {
  lat0: number;
  lon0: number;
}

export interface LandmarkDef {
  id: string;
  name: string;
  hindi: string;
  category: string;
  lat: number;
  lon: number;
  triggerRadius: number;
  accent: string;
  icon: string;
  blurb: string;
  fact: string;
}

export interface ParkedVehicleDef {
  id: string;
  type: 'auto' | 'erick' | 'car';
  lat: number;
  lon: number;
  yaw: number;
}

export interface TeaStallDef {
  id: string;
  name: string;
  hindi: string;
  lat: number;
  lon: number;
  yaw: number;
}

export interface Bounds2D {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface MapMeta {
  id: string;
  name: string;
  hindi: string;
  state: string;
  tagline: string;
  description: string;
  projection: { lat0: number; lon0: number };
  spawn: { lat: number; lon: number; yaw: number };
  bounds: Bounds2D;
  mapBounds: Bounds2D;
  landmarks: LandmarkDef[];
  parkedVehicles: ParkedVehicleDef[];
  teaStalls: TeaStallDef[];
  districtLabels: Array<{ name: string; lat: number; lon: number }>;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export interface MapProjection {
  x: number;
  z: number;
  lat: number;
  lon: number;
  project(lon: number, lat: number): WorldPoint;
  unproject(x: number, z: number): { lat: number; lon: number };
  /** Local metres → normalized [0..1] map coordinates. */
  toMap(x: number, z: number): WorldPoint;
}

export function makeProjection(lat0: number, lon0: number): MapProjection {
  const mPerLon = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const mPerLat = 110540;
  return {
    x: 0, z: 0, lat: lat0, lon: lon0,
    project(lon: number, lat: number) {
      return { x: (lon - lon0) * mPerLon, z: (lat0 - lat) * mPerLat };
    },
    unproject(x: number, z: number) {
      return { lon: lon0 + x / mPerLon, lat: lat0 - z / mPerLat };
    },
    toMap(x: number, z: number) {
      return { x, z };
    },
  };
}

export type Projector = ReturnType<typeof makeProjection>;
