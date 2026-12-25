import {
  DoubleSide,
  FrontSide,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  type MeshStandardMaterialParameters,
} from 'three';
import type { ProceduralTextures } from './proceduralTextures';
import { applyClothWind, applyFoliageWind, type WindMaterial } from '../shaders/wind';
import { createPondMaterial, createWaterMaterial } from '../shaders/water';

export interface MaterialLibrary {
  facade: MeshStandardMaterial;
  signs: MeshStandardMaterial;
  cloth: MeshLambertMaterial;
  flag: MeshStandardMaterial;
  far: MeshLambertMaterial;
  asphalt: MeshStandardMaterial;
  paver: MeshStandardMaterial;
  ground: MeshStandardMaterial;
  grass: MeshStandardMaterial;
  foliage: MeshLambertMaterial;
  grassTufts: MeshLambertMaterial;
  water: ReturnType<typeof createWaterMaterial>;
  pond: ReturnType<typeof createPondMaterial>;
  concrete: MeshStandardMaterial;
  painted: MeshStandardMaterial;
  metal: MeshStandardMaterial;
  redBrick: MeshStandardMaterial;
  lampGlow: MeshBasicMaterial;
  vehiclePaint: MeshStandardMaterial;
  vehicleDark: MeshStandardMaterial;
  vehicleGlass: MeshStandardMaterial;
  vehicleLight: MeshBasicMaterial;
  plate: MeshBasicMaterial;
  skin: MeshLambertMaterial;
  clothing: MeshLambertMaterial;
  hair: MeshLambertMaterial;
  bird: MeshLambertMaterial;
  scatter: MeshStandardMaterial;
}

/** Creates the whole shared material library (one compiled program per family). */
export function createMaterialLibrary(tx: ProceduralTextures): MaterialLibrary {
  const facade = new MeshStandardMaterial({
    name: 'PatnaFacade',
    map: tx.facade.map,
    roughnessMap: tx.facade.roughnessMap,
    normalMap: tx.facade.normalMap,
    emissiveMap: tx.facade.emissiveMap,
    emissive: 0xffb468,
    emissiveIntensity: 0,
    vertexColors: true,
    roughness: 1.0,
    metalness: 0.0,
  });
  facade.normalScale.set(0.85, 0.85);

  const signs = new MeshStandardMaterial({
    name: 'PatnaSigns',
    map: tx.signs,
    emissiveMap: tx.signs,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    vertexColors: true,
    roughness: 0.6,
    metalness: 0.0,
  });

  const cloth = new MeshLambertMaterial({
    name: 'PatnaCloth',
    map: tx.laundry,
    vertexColors: true,
    side: DoubleSide,
  });
  applyClothWind(cloth as WindMaterial, { amp: 0.6, mode: 'hang' });

  const flag = new MeshStandardMaterial({
    name: 'PatnaTricolour',
    map: tx.tricolour,
    side: DoubleSide,
    roughness: 0.85,
    metalness: 0,
  });
  applyClothWind(flag as WindMaterial, { amp: 1.35, mode: 'hoist' });

  const far = new MeshLambertMaterial({ name: 'PatnaFar', vertexColors: true });

  const makeGroundMat = (name: string, set: ProceduralTextures['asphalt'], normalScale: number, extra: Partial<MeshStandardMaterialParameters> = {}) => {
    const m = new MeshStandardMaterial({
      name,
      map: set.map,
      roughnessMap: set.roughnessMap,
      normalMap: set.normalMap,
      vertexColors: true,
      roughness: 1.0,
      metalness: 0.0,
      ...extra,
    });
    m.normalScale.set(normalScale, normalScale);
    return m;
  };

  const asphalt = makeGroundMat('PatnaAsphalt', tx.asphalt, 0.7);
  const paver = makeGroundMat('PatnaPaver', tx.paver, 1.0);
  const ground = makeGroundMat('PatnaGround', tx.ground, 0.9);
  const grass = makeGroundMat('PatnaLawn', tx.grass, 0.8);

  const foliage = new MeshLambertMaterial({ name: 'PatnaFoliage', vertexColors: true });
  applyFoliageWind(foliage as WindMaterial, { sway: 0.3, baseHeight: 1.5, span: 4.4 });

  const grassTufts = new MeshLambertMaterial({ name: 'PatnaGrassTufts', vertexColors: true, side: DoubleSide });
  applyFoliageWind(grassTufts as WindMaterial, { sway: 0.16, baseHeight: 0.0, span: 0.62 });

  const water = createWaterMaterial();
  const pond = createPondMaterial();

  const concrete = new MeshStandardMaterial({ name: 'PatnaConcrete', color: 0xcfc6b6, roughness: 0.92, metalness: 0.02, vertexColors: true });
  const painted = new MeshStandardMaterial({ name: 'PatnaPainted', color: 0xffffff, roughness: 0.62, metalness: 0.05, vertexColors: true });
  const metal = new MeshStandardMaterial({ name: 'PatnaMetal', color: 0x8b9196, roughness: 0.48, metalness: 0.55, vertexColors: true });
  const redBrick = new MeshStandardMaterial({
    name: 'PatnaRedBrick',
    color: 0xb65a44,
    roughness: 0.9,
    metalness: 0.0,
    vertexColors: true,
    map: tx.facade.map,
  });

  const lampGlow = new MeshBasicMaterial({ name: 'PatnaLampGlow', color: 0xfff1c9, vertexColors: true, toneMapped: false });

  const vehiclePaint = new MeshStandardMaterial({ name: 'VehiclePaint', color: 0xffffff, roughness: 0.42, metalness: 0.25 });
  const vehicleDark = new MeshStandardMaterial({ name: 'VehicleDark', color: 0x24262a, roughness: 0.7, metalness: 0.2 });
  const vehicleGlass = new MeshStandardMaterial({ name: 'VehicleGlass', color: 0x1c2733, roughness: 0.18, metalness: 0.35 });
  const vehicleLight = new MeshBasicMaterial({ name: 'VehicleLight', color: 0xffffff, vertexColors: true, toneMapped: false });
  const plate = new MeshBasicMaterial({ name: 'VehiclePlate', map: tx.plates, toneMapped: true });

  const skin = new MeshLambertMaterial({ name: 'PedSkin', color: 0xffffff });
  const clothing = new MeshLambertMaterial({ name: 'PedClothing', color: 0xffffff });
  const hair = new MeshLambertMaterial({ name: 'PedHair', color: 0x1a1512 });
  const bird = new MeshLambertMaterial({ name: 'Birds', color: 0x2a2622, side: DoubleSide });

  const scatter = new MeshStandardMaterial({ name: 'PatnaScatter', color: 0xffffff, roughness: 0.8, metalness: 0.0, vertexColors: true });

  return {
    facade, signs, cloth, flag, far, asphalt, paver, ground, grass, foliage, grassTufts, water, pond,
    concrete, painted, metal, redBrick, lampGlow, vehiclePaint, vehicleDark, vehicleGlass, vehicleLight, plate,
    skin, clothing, hair, bird, scatter,
  };
}

/** Approximate GPU texture footprint in MB (for the pause menu "engine report"). */
export function estimateTextureMemoryMB(tx: ProceduralTextures): number {
  const sizes: Array<[number, number, number]> = [
    [1024, 1024, 4], // facade albedo/rough/normal/emissive
    [1024, 512, 1], // signs
    [512, 512, 1], // laundry
    [512, 128, 1], // plates
    [512, 512, 12], // asphalt, paver, ground, grass × 3 maps
    [384, 256, 1], // tricolour
    [1024, 256, 2], // gateway + station signs
    [512, 160, 1], // hub
    [128, 128, 3], // sprites
  ];
  let bytes = 0;
  for (const [w, h, n] of sizes) bytes += w * h * 4 * n * 1.34; // + mip chain
  void tx;
  return bytes / (1024 * 1024);
}

export const FRONT = FrontSide;
