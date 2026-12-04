import * as THREE from "three";
import { FestiveColours, Palette } from "../config/palette";
import { box, cyl, glow, mat, mesh, plaster, sphere } from "./kit";
import { glowTexture, papelTexture, petalTexture, rand, setSeed, windowTexture } from "./textures";

/** Things that animate every frame register here. */
export type Updatable = (dt: number, t: number) => void;

const tmpM = new THREE.Matrix4();
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpS = new THREE.Vector3();
const tmpP = new THREE.Vector3();

/** Catenary-ish sag between two points. */
export function sagPoint(a: THREE.Vector3, b: THREE.Vector3, t: number, sag: number, out = new THREE.Vector3()): THREE.Vector3 {
  out.lerpVectors(a, b, t);
  out.y -= sag * 4 * t * (1 - t);
  return out;
}

// ---------------------------------------------------------------------------
// Papel picado banners — one InstancedMesh per colour, fluttering in the wind
// ---------------------------------------------------------------------------
export class PapelPicado {
  readonly group = new THREE.Group();
  private flags: { mesh: THREE.InstancedMesh; index: number; pos: THREE.Vector3; yaw: number; phase: number }[] = [];
  private meshes = new Map<number, THREE.InstancedMesh>();
  private pending: { colour: number; pos: THREE.Vector3; yaw: number }[] = [];
  private stringPts: number[] = [];

  /** Queue a line of flags between a and b. Call build() once all lines are added. */
  line(a: THREE.Vector3, b: THREE.Vector3, sag = 0.5, spacing = 0.55, colourOffset = 0): this {
    const len = a.distanceTo(b);
    const n = Math.max(2, Math.floor(len / spacing));
    const yaw = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2;
    for (let i = 1; i < n; i++) {
      const p = sagPoint(a, b, i / n, sag);
      const k = FestiveColours.length;
      this.pending.push({ colour: FestiveColours[(((i + colourOffset) % k) + k) % k], pos: p, yaw });
    }
    for (let i = 0; i < 16; i++) {
      const p0 = sagPoint(a, b, i / 16, sag);
      const p1 = sagPoint(a, b, (i + 1) / 16, sag);
      this.stringPts.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    }
    return this;
  }

  build(): this {
    const geo = new THREE.PlaneGeometry(0.42, 0.52, 1, 3);
    geo.translate(0, -0.27, 0); // hang from the top edge
    const byColour = new Map<number, typeof this.pending>();
    for (const p of this.pending) {
      if (!byColour.has(p.colour)) byColour.set(p.colour, []);
      byColour.get(p.colour)!.push(p);
    }
    let v = 0;
    for (const [colour, list] of byColour) {
      const m = new THREE.MeshStandardMaterial({
        color: colour,
        map: papelTexture(v++),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.9,
        emissive: colour,
        emissiveIntensity: 0.18,
      });
      const im = new THREE.InstancedMesh(geo, m, list.length);
      im.castShadow = false;
      im.receiveShadow = false;
      list.forEach((f, i) => this.flags.push({ mesh: im, index: i, pos: f.pos, yaw: f.yaw, phase: Math.random() * Math.PI * 2 }));
      this.meshes.set(colour, im);
      this.group.add(im);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(this.stringPts, 3));
    this.group.add(new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0x3a2a2a })));
    this.update(0, 0);
    return this;
  }

  update = (_dt: number, t: number): void => {
    for (const f of this.flags) {
      const sway = Math.sin(t * 2.1 + f.phase) * 0.28 + Math.sin(t * 3.7 + f.phase * 2) * 0.08;
      tmpE.set(sway, f.yaw, Math.sin(t * 1.3 + f.phase) * 0.05);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(f.pos, tmpQ, tmpS.set(1, 1, 1));
      f.mesh.setMatrixAt(f.index, tmpM);
    }
    for (const m of this.meshes.values()) m.instanceMatrix.needsUpdate = true;
  };
}

// ---------------------------------------------------------------------------
// String lights — instanced bulbs above the bloom threshold, gently twinkling
// ---------------------------------------------------------------------------
export class StringLights {
  readonly group = new THREE.Group();
  private bulbs: THREE.InstancedMesh | null = null;
  private pts: THREE.Vector3[] = [];
  private cols: THREE.Color[] = [];
  private wire: number[] = [];
  constructor(private palette: number[] = [Palette.candleHot, Palette.marigold, Palette.rose, Palette.tealLight, Palette.candle]) {}

  line(a: THREE.Vector3, b: THREE.Vector3, sag = 0.6, spacing = 0.7): this {
    const n = Math.max(2, Math.floor(a.distanceTo(b) / spacing));
    for (let i = 0; i <= n; i++) {
      const p = sagPoint(a, b, i / n, sag);
      p.y -= 0.08;
      this.pts.push(p);
      this.cols.push(new THREE.Color(this.palette[(this.pts.length + i) % this.palette.length]));
    }
    for (let i = 0; i < 20; i++) {
      const p0 = sagPoint(a, b, i / 20, sag);
      const p1 = sagPoint(a, b, (i + 1) / 20, sag);
      this.wire.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
    }
    return this;
  }

  build(intensity = 3.2): this {
    const geo = new THREE.SphereGeometry(0.07, 8, 6);
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const im = new THREE.InstancedMesh(geo, m, this.pts.length);
    this.pts.forEach((p, i) => {
      tmpM.makeTranslation(p.x, p.y, p.z);
      im.setMatrixAt(i, tmpM);
      im.setColorAt(i, this.cols[i].clone().multiplyScalar(intensity));
    });
    im.castShadow = false;
    this.bulbs = im;
    this.group.add(im);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.Float32BufferAttribute(this.wire, 3));
    this.group.add(new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0x2a1e2a })));
    return this;
  }

  update = (_dt: number, t: number): void => {
    if (!this.bulbs) return;
    const c = new THREE.Color();
    for (let i = 0; i < this.pts.length; i++) {
      const f = 2.6 + Math.sin(t * 2 + i * 1.7) * 0.6;
      c.copy(this.cols[i]).multiplyScalar(f);
      this.bulbs.setColorAt(i, c);
    }
    this.bulbs.instanceColor!.needsUpdate = true;
  };
}

// ---------------------------------------------------------------------------
// Candles — instanced wax + flickering flames
// ---------------------------------------------------------------------------
export class Candles {
  readonly group = new THREE.Group();
  private flames: THREE.InstancedMesh | null = null;
  private items: { p: THREE.Vector3; h: number; r: number; phase: number }[] = [];
  private halos: THREE.Sprite[] = [];

  add(x: number, y: number, z: number, h = 0.18 + Math.random() * 0.2, r = 0.045): this {
    this.items.push({ p: new THREE.Vector3(x, y, z), h, r, phase: Math.random() * 10 });
    return this;
  }

  /** A loose cluster of candles of mixed height. */
  cluster(x: number, y: number, z: number, n: number, spread = 0.35): this {
    for (let i = 0; i < n; i++) this.add(x + (Math.random() - 0.5) * spread * 2, y, z + (Math.random() - 0.5) * spread * 2);
    return this;
  }

  build(halos = true): this {
    const n = this.items.length;
    if (!n) return this;
    const wax = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), mat(Palette.cream, { rough: 0.6, emissive: Palette.candle, emissiveIntensity: 0.12 }), n);
    const flameGeo = new THREE.ConeGeometry(0.03, 0.1, 8);
    flameGeo.translate(0, 0.05, 0);
    const flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(Palette.candleHot).multiplyScalar(4), toneMapped: false }), n);
    this.items.forEach((c, i) => {
      tmpM.compose(tmpP.set(c.p.x, c.p.y + c.h / 2, c.p.z), tmpQ.identity(), tmpS.set(c.r, c.h, c.r));
      wax.setMatrixAt(i, tmpM);
    });
    wax.castShadow = true;
    wax.receiveShadow = true;
    this.flames = flames;
    this.group.add(wax, flames);
    if (halos) {
      const hm = new THREE.SpriteMaterial({ map: glowTexture(), color: Palette.candle, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
      this.items.forEach((c, i) => {
        if (i % 2) return;
        const s = new THREE.Sprite(hm);
        s.position.set(c.p.x, c.p.y + c.h + 0.06, c.p.z);
        s.scale.setScalar(0.45);
        this.halos.push(s);
        this.group.add(s);
      });
    }
    this.update(0, 0);
    return this;
  }

  update = (_dt: number, t: number): void => {
    if (!this.flames) return;
    this.items.forEach((c, i) => {
      const f = 0.85 + Math.sin(t * 11 + c.phase) * 0.12 + Math.sin(t * 23 + c.phase * 3) * 0.06;
      tmpE.set(Math.sin(t * 3 + c.phase) * 0.12, 0, Math.cos(t * 2.3 + c.phase) * 0.12);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(tmpP.set(c.p.x, c.p.y + c.h, c.p.z), tmpQ, tmpS.set(f, f * (1 + Math.sin(t * 7 + c.phase) * 0.15), f));
      this.flames!.setMatrixAt(i, tmpM);
    });
    this.flames.instanceMatrix.needsUpdate = true;
  };
}

// ---------------------------------------------------------------------------
// Marigolds — instanced pom-pom flowers (the game's glowing accent)
// ---------------------------------------------------------------------------
let marigoldGeo: THREE.BufferGeometry | null = null;
function getMarigoldGeo(): THREE.BufferGeometry {
  if (marigoldGeo) return marigoldGeo;
  const g = new THREE.IcosahedronGeometry(0.09, 1);
  const pos = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ruffle = 1 + 0.22 * Math.sin(v.x * 90) * Math.sin(v.z * 90);
    v.multiplyScalar(ruffle);
    v.y *= 0.75;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  marigoldGeo = g;
  return g;
}

export class Marigolds {
  readonly group = new THREE.Group();
  private pts: { p: THREE.Vector3; s: number; c: number }[] = [];

  add(x: number, y: number, z: number, s = 1, c: number = Palette.marigold): this {
    this.pts.push({ p: new THREE.Vector3(x, y, z), s, c });
    return this;
  }

  /** Fill a box volume (flower beds, altar heaps). */
  heap(x: number, y: number, z: number, w: number, d: number, n: number, h = 0.15): this {
    for (let i = 0; i < n; i++) {
      const c = rand() > 0.82 ? Palette.mustard : rand() > 0.9 ? Palette.rose : Palette.marigold;
      this.add(x + (rand() - 0.5) * w, y + rand() * h, z + (rand() - 0.5) * d, 0.8 + rand() * 0.6, c);
    }
    return this;
  }

  /** Arc of flowers (garlands, arches). */
  arc(center: THREE.Vector3, radius: number, from: number, to: number, n: number, axis: "x" | "z" = "z", s = 1.2): this {
    for (let i = 0; i <= n; i++) {
      const a = from + ((to - from) * i) / n;
      const p = center.clone();
      if (axis === "z") p.add(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, (rand() - 0.5) * 0.1));
      else p.add(new THREE.Vector3((rand() - 0.5) * 0.1, Math.sin(a) * radius, Math.cos(a) * radius));
      this.add(p.x, p.y, p.z, s * (0.8 + rand() * 0.5));
    }
    return this;
  }

  build(emissive = 0.55): this {
    if (!this.pts.length) return this;
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, emissive: Palette.marigoldDeep, emissiveIntensity: emissive });
    const im = new THREE.InstancedMesh(getMarigoldGeo(), m, this.pts.length);
    const col = new THREE.Color();
    this.pts.forEach((f, i) => {
      tmpE.set(rand() * 0.6, rand() * 6, rand() * 0.6);
      tmpQ.setFromEuler(tmpE);
      tmpM.compose(f.p, tmpQ, tmpS.setScalar(f.s));
      im.setMatrixAt(i, tmpM);
      im.setColorAt(i, col.set(f.c));
    });
    im.castShadow = true;
    this.group.add(im);
    return this;
  }
}

// ---------------------------------------------------------------------------
// Drifting petals (Points) — ambient life in every scene
// ---------------------------------------------------------------------------
export class PetalDrift {
  /** Reduced motion: petals drift at a quarter of the speed. */
  static calm = false;
  readonly points: THREE.Points;
  private vel: Float32Array;
  constructor(
    private count: number,
    private bounds: THREE.Box3,
    size = 0.16,
    private wind = new THREE.Vector3(0.25, -0.35, -0.1),
  ) {
    const pos = new Float32Array(count * 3);
    this.vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = THREE.MathUtils.lerp(bounds.min.x, bounds.max.x, Math.random());
      pos[i * 3 + 1] = THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, Math.random());
      pos[i * 3 + 2] = THREE.MathUtils.lerp(bounds.min.z, bounds.max.z, Math.random());
      this.vel[i * 3] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      size,
      map: petalTexture(),
      transparent: true,
      alphaTest: 0.25,
      depthWrite: false,
      color: new THREE.Color(Palette.marigold).multiplyScalar(1.6),
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
  }

  update = (dt: number, t: number): void => {
    if (PetalDrift.calm) {
      dt *= 0.25;
      t *= 0.25;
    }
    const pos = this.points.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const b = this.bounds;
    for (let i = 0; i < this.count; i++) {
      const ph = this.vel[i * 3];
      arr[i * 3] += (this.wind.x + Math.sin(t * 0.8 + ph) * 0.35) * dt;
      arr[i * 3 + 1] += (this.wind.y + Math.sin(t * 1.7 + ph) * 0.12) * dt;
      arr[i * 3 + 2] += (this.wind.z + Math.cos(t * 0.6 + ph) * 0.3) * dt;
      if (arr[i * 3 + 1] < b.min.y) arr[i * 3 + 1] = b.max.y;
      if (arr[i * 3 + 1] > b.max.y) arr[i * 3 + 1] = b.min.y;
      if (arr[i * 3] < b.min.x) arr[i * 3] = b.max.x;
      if (arr[i * 3] > b.max.x) arr[i * 3] = b.min.x;
      if (arr[i * 3 + 2] < b.min.z) arr[i * 3 + 2] = b.max.z;
      if (arr[i * 3 + 2] > b.max.z) arr[i * 3 + 2] = b.min.z;
    }
    pos.needsUpdate = true;
  };
}

// ---------------------------------------------------------------------------
// Paper lanterns
// ---------------------------------------------------------------------------
export function paperLantern(parent: THREE.Object3D, x: number, y: number, z: number, colour: number, s = 1): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.scale.setScalar(s);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), new THREE.MeshStandardMaterial({ color: colour, emissive: colour, emissiveIntensity: 1.6, roughness: 0.8 }));
  body.scale.y = 1.25;
  g.add(body);
  const capM = mat(Palette.shadow);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.06, 10), capM);
  cap.position.y = 0.28;
  const cap2 = cap.clone();
  cap2.position.y = -0.28;
  g.add(cap, cap2);
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.006, 4, 20), capM);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = -0.18 + i * 0.12;
    rib.scale.set(1 - Math.abs(i - 1.5) * 0.12, 1 - Math.abs(i - 1.5) * 0.12, 1);
    g.add(rib);
  }
  parent.add(g);
  return g;
}

// ---------------------------------------------------------------------------
// Buildings — plaster houses with painted trim, lit windows, balconies, roofs
// ---------------------------------------------------------------------------
export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wall: number;
  trim: number;
  door?: number;
  /** Which side faces the street: +1 → +x, -1 → -x, 2 → +z, -2 → -z */
  face: 1 | -1 | 2 | -2;
  floors?: number;
  balcony?: boolean;
  roof?: "flat" | "tile";
  seed?: number;
  windowsLit?: number;
}

/** Returns the building group; caller adds a collider for its footprint. */
export function building(spec: BuildingSpec): THREE.Group {
  setSeed(spec.seed ?? Math.floor(spec.x * 13 + spec.z * 7));
  const g = new THREE.Group();
  g.position.set(spec.x, 0, spec.z);
  // rotate so local +z faces the street
  g.rotation.y = spec.face === 1 ? Math.PI / 2 : spec.face === -1 ? -Math.PI / 2 : spec.face === 2 ? 0 : Math.PI;
  const along = Math.abs(spec.face) === 1 ? spec.d : spec.w; // facade width
  const depth = Math.abs(spec.face) === 1 ? spec.w : spec.d;
  const wallM = plaster(spec.wall);
  const trimM = mat(spec.trim, { rough: 0.8 });
  const baseM = plaster(Palette.terracottaDark);
  box(g, along, spec.h, depth, wallM, 0, spec.h / 2, 0, { tile: 3 });
  // painted base band and cornice
  box(g, along + 0.04, 0.6, depth + 0.04, baseM, 0, 0.3, 0, { tile: 2 });
  box(g, along + 0.3, 0.22, depth + 0.3, trimM, 0, spec.h + 0.05, 0);
  box(g, along + 0.12, 0.12, depth + 0.12, mat(Palette.cream), 0, spec.h - 0.12, 0);
  const front = depth / 2;
  const floors = spec.floors ?? Math.max(1, Math.round(spec.h / 3));
  const winM = new THREE.MeshStandardMaterial({ map: windowTexture(), emissive: 0xffffff, emissiveMap: windowTexture(), emissiveIntensity: 1.25, roughness: 0.4 });
  const revealM = plaster(shadeHex(spec.wall, 0.62));
  const keyM = plaster(Palette.cream);
  const archGeo = new THREE.CylinderGeometry(0.575, 0.575, 0.16, 16, 1, false, -Math.PI / 2, Math.PI);
  const spillMat = new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffb060, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending });
  const darkWin = mat(Palette.twilightDeep, { rough: 0.3 });
  const cols = Math.max(1, Math.floor(along / 2.2));
  const doorCol = Math.floor(cols / 2);
  for (let f = 0; f < floors; f++) {
    const y = f * (spec.h / floors);
    for (let c = 0; c < cols; c++) {
      const x = -along / 2 + (along / cols) * (c + 0.5);
      if (f === 0 && c === doorCol && spec.door !== undefined) {
        // door with painted frame
        box(g, 1.3, 2.35, 0.12, trimM, x, 1.17, front + 0.04);
        box(g, 1.05, 2.15, 0.1, mat(spec.door, { rough: 0.7 }), x, 1.08, front + 0.08);
        box(g, 0.08, 0.08, 0.06, mat(Palette.mustard, { metal: 0.7, rough: 0.3 }), x + 0.35, 1.1, front + 0.15);
        continue;
      }
      const wy = y + (f === 0 ? 1.5 : spec.h / floors / 2 + 0.2);
      const lit = rand() < (spec.windowsLit ?? 0.6);
      // deep plaster reveal, painted frame, arched lintel with a keystone
      for (const sx of [-1, 1]) box(g, 0.15, 1.55, 0.18, trimM, x + sx * 0.5, wy, front + 0.09);
      box(g, 1.15, 0.15, 0.18, trimM, x, wy + 0.7, front + 0.09);
      box(g, 1.15, 0.15, 0.2, trimM, x, wy - 0.7, front + 0.1);
      box(g, 0.86, 1.26, 0.04, revealM, x, wy, front + 0.02);
      box(g, 0.8, 1.2, 0.04, lit ? winM : darkWin, x, wy, front + 0.045);
      const arch = mesh(archGeo, trimM, x, wy + 0.77, front + 0.06, { parent: g });
      arch.rotation.x = -Math.PI / 2;
      box(g, 0.16, 0.2, 0.2, keyM, x, wy + 1.27, front + 0.1);
      if (lit) {
        // warm light spilling out of the room into the street haze
        const spill = new THREE.Sprite(spillMat);
        spill.position.set(x, wy - 0.1, front + 0.5);
        spill.scale.set(2.2, 2.0, 1);
        g.add(spill);
      }
      // shutters
      for (const s of [-1, 1]) box(g, 0.32, 1.25, 0.05, mat(spec.trim === Palette.teal ? Palette.rose : Palette.teal, { rough: 0.8 }), x + s * 0.76, wy, front + 0.06);
      box(g, 1.2, 0.08, 0.25, mat(Palette.cream), x, wy - 0.74, front + 0.12);
      if (f > 0 && spec.balcony && c % 2 === 0) {
        box(g, 1.6, 0.12, 0.7, mat(Palette.stoneDark), x, wy - 0.8, front + 0.35);
        for (let k = 0; k < 7; k++) box(g, 0.04, 0.6, 0.04, mat(Palette.shadow, { metal: 0.6, rough: 0.5 }), x - 0.72 + k * 0.24, wy - 0.45, front + 0.66);
        box(g, 1.6, 0.05, 0.05, mat(Palette.shadow, { metal: 0.6, rough: 0.5 }), x, wy - 0.15, front + 0.66);
        const pot = new THREE.Group();
        g.add(pot);
        sphere(pot, 0.18, mat(Palette.leaf), x - 0.5, wy - 0.6, front + 0.45, 1, 0.7, 1);
        sphere(pot, 0.08, mat(Palette.rose), x - 0.45, wy - 0.5, front + 0.55);
      } else if (rand() > 0.55) {
        // window-sill marigold box
        box(g, 0.9, 0.22, 0.28, mat(Palette.terracotta), x, wy - 0.86, front + 0.18);
        for (let k = 0; k < 5; k++) sphere(g, 0.08, mat(Palette.marigold, { emissive: Palette.marigoldDeep, emissiveIntensity: 0.4 }), x - 0.36 + k * 0.18, wy - 0.7, front + 0.2);
      }
    }
  }
  // painted frieze under the cornice: a stencilled row of diamonds and dots
  const friezeCols = [Palette.teal, Palette.rose, Palette.marigold, Palette.cream];
  const fd = new THREE.BoxGeometry(0.16, 0.16, 0.03);
  for (let i = 0; i < Math.floor(along / 0.42); i++) {
    const m = mesh(fd, mat(friezeCols[i % friezeCols.length], { rough: 0.8 }), -along / 2 + 0.21 + i * 0.42, spec.h - 0.42, front + 0.015, { parent: g, cast: false });
    m.rotation.z = Math.PI / 4;
  }
  box(g, along, 0.05, 0.03, mat(Palette.cream), 0, spec.h - 0.27, front + 0.015, { cast: false });
  box(g, along, 0.05, 0.03, mat(Palette.cream), 0, spec.h - 0.57, front + 0.015, { cast: false });
  // punched-tin wall lanterns between the ground-floor windows
  for (let c = 0; c < cols - 1; c++) {
    if (rand() < 0.45) continue;
    const x = -along / 2 + (along / cols) * (c + 1);
    wallLantern(g, x, 2.55, front);
  }
  if (spec.roof === "tile") {
    const roofM = mat(Palette.terracotta, { rough: 0.85 });
    const rg = new THREE.CylinderGeometry(0.11, 0.11, depth + 0.8, 6, 1, false, 0, Math.PI);
    for (let i = 0; i < Math.floor(along / 0.24); i++) {
      const m = new THREE.Mesh(rg, roofM);
      m.rotation.set(Math.PI / 2 - 0.0, 0, Math.PI / 2);
      m.rotation.order = "YXZ";
      m.rotation.set(0.32, 0, Math.PI / 2);
      m.position.set(-along / 2 + 0.12 + i * 0.24, spec.h + 0.5, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      m.userData.static = true;
      g.add(m);
    }
    box(g, along + 0.2, 0.9, depth - 0.2, mat(Palette.terracottaDark), 0, spec.h + 0.35, 0);
  } else {
    // flat roof parapet with little arches of colour
    for (let c = 0; c < Math.floor(along / 0.8); c++) {
      if (c % 2) continue;
      box(g, 0.5, 0.35, 0.3, wallM, -along / 2 + 0.4 + c * 0.8, spec.h + 0.33, front - 0.1);
    }
  }
  return g;
}

function shadeHex(hex: number, f: number): number {
  const c = new THREE.Color(hex).multiplyScalar(f);
  return c.getHex();
}

/** Bracketed tin lantern with a candle glow, mounted on a facade (local +z out). */
export function wallLantern(parent: THREE.Object3D, x: number, y: number, front: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, front);
  parent.add(g);
  const iron = mat(Palette.shadow, { metal: 0.6, rough: 0.5 });
  box(g, 0.05, 0.05, 0.38, iron, 0, 0.18, 0.19);
  box(g, 0.04, 0.22, 0.04, iron, 0, 0.06, 0.02);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.3, 8), glow(0xffb24a, 2.4));
  body.position.set(0, -0.02, 0.36);
  g.add(body);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 8), mat(Palette.mustard, { metal: 0.7, rough: 0.35 }));
  cap.position.set(0, 0.19, 0.36);
  g.add(cap);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffa040, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.set(0, -0.02, 0.4);
  halo.scale.setScalar(1.3);
  g.add(halo);
  return g;
}

/** Simple plaster wall segment (used for room walls & garden walls). */
export function wall(parent: THREE.Object3D, w: number, h: number, d: number, colour: number, x: number, y: number, z: number): THREE.Mesh {
  return box(parent, w, h, d, plaster(colour), x, y, z, { tile: 3 });
}

/** Wooden bench. */
export function bench(parent: THREE.Object3D, x: number, z: number, rotY = 0, len = 1.8): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const wood = mat(Palette.wood);
  box(g, len, 0.1, 0.45, wood, 0, 0.48, 0, { tile: 1 });
  box(g, len, 0.4, 0.08, wood, 0, 0.75, -0.2, { tile: 1 });
  for (const s of [-1, 1]) box(g, 0.1, 0.48, 0.4, mat(Palette.woodDark), s * (len / 2 - 0.15), 0.24, 0);
  parent.add(g);
  return g;
}

/** Market stall with striped awning. */
export function stall(parent: THREE.Object3D, x: number, z: number, rotY: number, stripeA: number, stripeB: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const wood = mat(Palette.wood);
  box(g, 2.6, 0.9, 1.0, wood, 0, 0.45, 0, { tile: 1 });
  box(g, 2.8, 0.1, 1.2, mat(Palette.woodDark), 0, 0.92, 0);
  for (const sx of [-1.3, 1.3]) for (const sz of [-0.5, 0.5]) box(g, 0.1, 2.5, 0.1, mat(Palette.woodDark), sx, 1.25, sz);
  for (let i = 0; i < 8; i++) {
    const m = box(g, 0.36, 0.06, 1.7, mat(i % 2 ? stripeA : stripeB, { rough: 0.9 }), -1.26 + i * 0.36, 2.55, 0.15);
    m.rotation.x = -0.25;
  }
  // scalloped valance
  for (let i = 0; i < 8; i++) sphere(g, 0.18, mat(i % 2 ? stripeB : stripeA), -1.26 + i * 0.36, 2.28, 0.98, 1, 0.8, 0.3);
  parent.add(g);
  return g;
}

export function lampPost(parent: THREE.Object3D, x: number, z: number, h = 3.2): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const iron = mat(Palette.shadow, { metal: 0.5, rough: 0.5 });
  cyl(g, 0.06, 0.09, h, iron, 0, h / 2, 0, 8);
  cyl(g, 0.2, 0.15, 0.1, iron, 0, h, 0, 8);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.38, 6), glow(Palette.candle, 2.2));
  lamp.position.y = h + 0.24;
  g.add(lamp);
  cyl(g, 0.02, 0.22, 0.16, iron, 0, h + 0.5, 0, 6);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: Palette.candle, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.y = h + 0.24;
  halo.scale.setScalar(1.6);
  g.add(halo);
  parent.add(g);
  return g;
}

export function addFlowerBed(m: Marigolds, x: number, z: number, w: number, d: number, n = 30): void {
  m.heap(x, 0.05, z, w, d, n, 0.2);
}
