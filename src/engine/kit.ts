import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Palette } from "../config/palette";
import { normalMapFor, plasterTexture } from "./textures";

/**
 * Building blocks for hand-assembled scenes: cached materials, world-scaled
 * UVs (so textures keep a constant size on any box), and static batching.
 */

const matCache = new Map<string, THREE.MeshStandardMaterial>();

export interface MatOpts {
  rough?: number;
  metal?: number;
  emissive?: number;
  emissiveIntensity?: number;
  map?: THREE.Texture | null;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  alphaTest?: number;
  flat?: boolean;
}

export function mat(color: number, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = JSON.stringify([color, o.rough, o.metal, o.emissive, o.emissiveIntensity, o.map?.uuid, o.transparent, o.opacity, o.side, o.alphaTest, o.flat]);
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: o.rough ?? 0.85,
      metalness: o.metal ?? 0,
      emissive: o.emissive ?? 0x000000,
      emissiveIntensity: o.emissiveIntensity ?? 1,
      map: o.map ?? null,
      transparent: o.transparent ?? false,
      opacity: o.opacity ?? 1,
      side: o.side ?? THREE.FrontSide,
      alphaTest: o.alphaTest ?? 0,
      flatShading: o.flat ?? false,
    });
    const relief = o.map?.userData?.relief as number | undefined;
    if (relief && o.map) {
      const n = normalMapFor(o.map, relief);
      if (n) {
        m.normalMap = n;
        m.normalScale.set(1, 1);
      }
    }
    matCache.set(key, m);
  }
  return m;
}

export function plaster(color: number): THREE.MeshStandardMaterial {
  return mat(color, { map: plasterTexture(), rough: 0.95 });
}

/** Emissive material that blooms. */
export function glow(color: number, intensity = 2.5): THREE.MeshStandardMaterial {
  return mat(color, { emissive: color, emissiveIntensity: intensity, rough: 0.6 });
}

/** Scale a BoxGeometry's UVs so 1 texture repeat = `tile` metres on every face. */
export function worldBox(w: number, h: number, d: number, tile = 2): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * su) / tile, (uv.getY(i) * sv) / tile);
    }
  }
  return g;
}

export function mesh(
  geo: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  opts: { cast?: boolean; receive?: boolean; rotY?: number; parent?: THREE.Object3D; isStatic?: boolean } = {},
): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  if (opts.rotY) m.rotation.y = opts.rotY;
  m.castShadow = opts.cast ?? true;
  m.receiveShadow = opts.receive ?? true;
  m.userData.static = opts.isStatic ?? true;
  opts.parent?.add(m);
  return m;
}

/** Box positioned by its centre. */
export function box(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  opts: { tile?: number; rotY?: number; cast?: boolean; receive?: boolean } = {},
): THREE.Mesh {
  return mesh(worldBox(w, h, d, opts.tile ?? 2), material, x, y, z, { ...opts, parent });
}

export function cyl(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  seg = 16,
): THREE.Mesh {
  return mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), material, x, y, z, { parent });
}

export function sphere(parent: THREE.Object3D, r: number, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1): THREE.Mesh {
  const m = mesh(new THREE.SphereGeometry(r, 16, 12), material, x, y, z, { parent });
  m.scale.set(sx, sy, sz);
  return m;
}

/**
 * Merge every static mesh under `root` that shares a material into one draw
 * call. Keeps scenes with thousands of hand-placed pieces fast.
 */
export function batchStatic(root: THREE.Object3D): number {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { material: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean }>();
  const remove: THREE.Mesh[] = [];
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.userData.static || Array.isArray(m.material)) return;
    if ((m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh) return;
    const g = m.geometry;
    if (!g.index || !g.attributes.normal || !g.attributes.uv) return;
    const key = `${m.material.uuid}|${m.castShadow}|${m.receiveShadow}`;
    let grp = groups.get(key);
    if (!grp) {
      grp = { material: m.material, geos: [], cast: m.castShadow, receive: m.receiveShadow };
      groups.set(key, grp);
    }
    const geo = g.clone();
    for (const name of Object.keys(geo.attributes)) if (!["position", "normal", "uv"].includes(name)) geo.deleteAttribute(name);
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    grp.geos.push(geo);
    remove.push(m);
  });
  for (const m of remove) m.parent?.remove(m);
  let count = 0;
  for (const grp of groups.values()) {
    const merged = mergeGeometries(grp.geos, false);
    if (!merged) continue;
    const mm = new THREE.Mesh(merged, grp.material);
    mm.castShadow = grp.cast;
    mm.receiveShadow = grp.receive;
    mm.name = "batch";
    root.add(mm);
    for (const g of grp.geos) g.dispose();
    count++;
  }
  return count;
}

/** Common props --------------------------------------------------------- */

export function crate(parent: THREE.Object3D, x: number, y: number, z: number, s = 0.9, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  const wood = mat(Palette.wood, { rough: 0.9 });
  const dark = mat(Palette.woodDark, { rough: 0.9 });
  box(g, s, s, s, wood, 0, s / 2, 0, { tile: 1 });
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) box(g, 0.08, s + 0.02, 0.08, dark, (sx * (s - 0.06)) / 2, s / 2, (sz * (s - 0.06)) / 2);
  box(g, s + 0.02, 0.08, s + 0.02, dark, 0, s - 0.04, 0);
  box(g, s + 0.02, 0.08, s + 0.02, dark, 0, 0.04, 0);
  parent.add(g);
  return g;
}

export function flowerPot(parent: THREE.Object3D, x: number, y: number, z: number, flower: number, s = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  cyl(g, 0.2, 0.14, 0.3, mat(Palette.terracotta, { rough: 0.9 }), 0, 0.15, 0, 12);
  cyl(g, 0.22, 0.22, 0.06, mat(Palette.terracottaDark), 0, 0.3, 0, 12);
  sphere(g, 0.2, mat(Palette.leaf), 0, 0.42, 0, 1, 0.7, 1);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    sphere(g, 0.07, mat(flower, { emissive: flower, emissiveIntensity: flower === Palette.marigold ? 0.35 : 0 }), Math.cos(a) * 0.13, 0.52, Math.sin(a) * 0.13);
  }
  parent.add(g);
  return g;
}
