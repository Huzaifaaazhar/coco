import * as THREE from "three";
import { Palette } from "../config/palette";
import { Npc, type NpcOptions } from "../actors/npc";
import type { CharacterId } from "../engine/assets";
import { type Updatable } from "../engine/decor";
import { box, cyl, glow, mat, plaster, sphere } from "../engine/kit";
import { CollisionWorld, type Collider } from "../engine/physics";
import { createSky, type SkyColours } from "../engine/sky";
import { glowTexture, signTexture } from "../engine/textures";
import type { GameContext, Interactable, Trigger } from "./types";

/**
 * Shared building blocks for the districts of the City of the Remembered:
 * a lit scene with sky and fog, exit arches that read clearly from a
 * distance, signposts, glowing pickups, bell-lifts and NPC placement.
 */
export interface District {
  scene: THREE.Scene;
  world: CollisionWorld;
  statics: THREE.Group;
  updatables: Updatable[];
  offs: (() => void)[];
}

export interface DistrictLook {
  sky: SkyColours;
  fog: number;
  fogDensity: number;
  hemi: [number, number, number];
  key: { colour: number; intensity: number; pos: [number, number, number]; extent: number };
  moon?: THREE.Vector3;
}

export function district(look: DistrictLook): District {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(look.fog, look.fogDensity);
  scene.add(createSky(look.sky, { moon: look.moon ?? new THREE.Vector3(-160, 140, -280), starCount: 1800 }));
  scene.add(new THREE.HemisphereLight(look.hemi[0], look.hemi[1], look.hemi[2]));
  const key = new THREE.DirectionalLight(look.key.colour, look.key.intensity);
  key.position.set(...look.key.pos);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const e = look.key.extent;
  Object.assign(key.shadow.camera, { left: -e, right: e, top: e, bottom: -e, far: 120 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.04;
  scene.add(key);
  const statics = new THREE.Group();
  scene.add(statics);
  return { scene, world: new CollisionWorld(), statics, updatables: [], offs: [] };
}

export function pointLight(d: District, x: number, y: number, z: number, colour: number, intensity: number, range = 16): THREE.PointLight {
  const l = new THREE.PointLight(colour, intensity, range, 1.5);
  l.position.set(x, y, z);
  d.scene.add(l);
  return l;
}

/** Flat walkable floor slab whose top is at `y`. */
export function floor(d: District, x0: number, z0: number, x1: number, z1: number, y: number, material: THREE.Material, thick = 0.4, tile = 2): THREE.Mesh {
  const w = Math.abs(x1 - x0);
  const dd = Math.abs(z1 - z0);
  const m = box(d.statics, w, thick, dd, material, (x0 + x1) / 2, y - thick / 2, (z0 + z1) / 2, { tile, cast: false });
  d.world.box([Math.min(x0, x1), y - thick, Math.min(z0, z1)], [Math.max(x0, x1), y, Math.max(z0, z1)]);
  return m;
}

/** Invisible wall that keeps the player (and the camera) inside the district. */
export function boundary(d: District, x0: number, z0: number, x1: number, z1: number, y = 0, h = 6, camera = false): Collider {
  return d.world.box([Math.min(x0, x1), y, Math.min(z0, z1)], [Math.max(x0, x1), y + h, Math.max(z0, z1)], { noCamera: !camera });
}

/** A low railing with posts; blocks the player, not the camera. */
export function railing(d: District, x0: number, z0: number, x1: number, z1: number, y: number, colour: number = Palette.shadow): void {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ang = Math.atan2(x1 - x0, z1 - z0);
  const g = new THREE.Group();
  g.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  g.rotation.y = ang;
  d.statics.add(g);
  const m = mat(colour, { metal: 0.4, rough: 0.5 });
  box(g, 0.06, 0.06, len, m, 0, 0.95, 0);
  box(g, 0.04, 0.04, len, m, 0, 0.5, 0);
  const n = Math.max(2, Math.round(len / 0.9));
  for (let i = 0; i <= n; i++) box(g, 0.05, 0.95, 0.05, m, 0, 0.47, -len / 2 + (i / n) * len);
  const t = 0.12;
  d.world.box([Math.min(x0, x1) - t, y, Math.min(z0, z1) - t], [Math.max(x0, x1) + t, y + 1.25, Math.max(z0, z1) + t], { noCamera: true });
}

/**
 * Exit arch: two painted pillars, a lit lintel with a hand-lettered sign
 * naming the destination, and a glowing veil to walk through. Returns a
 * trigger for the doorway.
 */
export function exitArch(
  d: District,
  o: { x: number; z: number; y?: number; rotY: number; width?: number; colour: number; title: string; sub: string; id: string; onEnter: () => void; enabled?: () => boolean },
): Trigger {
  const w = o.width ?? 3.6;
  const y = o.y ?? 0;
  const g = new THREE.Group();
  g.position.set(o.x, y, o.z);
  g.rotation.y = o.rotY;
  d.scene.add(g);
  const pillarM = plaster(o.colour);
  for (const s of [-1, 1]) {
    box(g, 0.7, 4.4, 0.7, pillarM, (s * (w + 0.7)) / 2, 2.2, 0, { tile: 1 });
    box(g, 0.9, 0.3, 0.9, plaster(Palette.cream), (s * (w + 0.7)) / 2, 4.5, 0, { tile: 1 });
    sphere(g, 0.22, glow(Palette.candle, 2.2), (s * (w + 0.7)) / 2, 4.85, 0);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(w / 2 + 0.35, 0.22, 8, 28, Math.PI), plaster(o.colour));
  arch.position.y = 4.4;
  g.add(arch);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.9), new THREE.MeshStandardMaterial({ map: signTexture([o.title, o.sub], Palette.twilightDeep, Palette.candle, 512, 192), emissive: 0xffffff, emissiveMap: signTexture([o.title, o.sub], Palette.twilightDeep, Palette.candle, 512, 192), emissiveIntensity: 0.55, roughness: 0.6 }));
  sign.position.set(0, 5.2, 0.4);
  g.add(sign);
  const back = sign.clone();
  back.rotation.y = Math.PI;
  back.position.z = -0.4;
  g.add(back);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(w, 4.2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(o.colour).multiplyScalar(1.3), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  veil.position.y = 2.1;
  g.add(veil);
  d.updatables.push((_dt, t) => {
    const on = o.enabled ? o.enabled() : true;
    veil.visible = on;
    (veil.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(t * 2 + o.x) * 0.1;
  });
  // pillars block; the doorway itself is open
  const c = Math.cos(o.rotY);
  const s = Math.sin(o.rotY);
  for (const side of [-1, 1]) {
    const px = o.x + c * ((side * (w + 0.7)) / 2);
    const pz = o.z - s * ((side * (w + 0.7)) / 2);
    d.world.boxAt(px, y + 2.2, pz, 0.8, 4.4, 0.8);
  }
  // trigger: a slab across the doorway, centred on the arch
  const depth = 0.7;
  const fx = Math.sin(o.rotY);
  const fz = Math.cos(o.rotY);
  const cx = o.x;
  const cz = o.z;
  const hx = Math.abs(c) * (w / 2) + Math.abs(fx) * depth;
  const hz = Math.abs(s) * (w / 2) + Math.abs(fz) * depth;
  return { id: o.id, min: new THREE.Vector3(cx - hx, y - 0.5, cz - hz), max: new THREE.Vector3(cx + hx, y + 3, cz + hz), onEnter: o.onEnter, enabled: o.enabled };
}

/** Wooden signpost with painted arrow boards: [text, yaw of the arrow]. */
export function signpost(d: District, x: number, z: number, boards: [string, number, number][], y = 0): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  d.statics.add(g);
  cyl(g, 0.07, 0.09, 2.6, mat(Palette.woodDark), 0, 1.3, 0, 8);
  boards.forEach(([text, yaw, colour], i) => {
    const b = new THREE.Group();
    b.position.y = 2.25 - i * 0.42;
    b.rotation.y = yaw;
    g.add(b);
    const tex = signTexture([text], colour, Palette.twilightDeep, 512, 96);
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.05), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
    m.position.x = 0.7;
    m.userData.static = false;
    b.add(m);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.25, 3), mat(colour));
    tip.rotation.z = -Math.PI / 2;
    tip.position.x = 1.55;
    b.add(tip);
  });
  d.world.boxAt(x, y + 1.2, z, 0.25, 2.4, 0.25, { noCamera: true });
}

/** A glowing, slowly spinning collectible with a halo; hides itself once taken. */
export function glowPickup(d: District, x: number, y: number, z: number, colour: number, visible: () => boolean, shape: "orb" | "card" | "peg" | "letter" = "orb", light = true): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  d.scene.add(g);
  let core: THREE.Object3D;
  if (shape === "card" || shape === "letter") {
    core = new THREE.Mesh(new THREE.BoxGeometry(shape === "letter" ? 0.36 : 0.3, 0.24, 0.03), mat(Palette.cream, { emissive: colour, emissiveIntensity: 0.6 }));
  } else if (shape === "peg") {
    const pg = new THREE.Group();
    cyl(pg, 0.03, 0.05, 0.28, mat(colour, { emissive: colour, emissiveIntensity: 0.6, rough: 0.4 }), 0, 0, 0, 8);
    sphere(pg, 0.07, mat(colour, { emissive: colour, emissiveIntensity: 0.6 }), 0, 0.17, 0, 1.4, 0.6, 1);
    core = pg;
  } else {
    core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), glow(colour, 3));
  }
  g.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(colour).multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.2);
  g.add(halo);
  if (light) g.add(new THREE.PointLight(colour, 3, 5, 1.6));
  const y0 = y;
  d.updatables.push((_dt, t) => {
    g.visible = visible();
    if (!g.visible) return;
    g.position.y = y0 + Math.sin(t * 2 + x) * 0.08;
    core.rotation.y = t * 1.4;
    halo.material.opacity = 0.65 + Math.sin(t * 4 + z) * 0.2;
  });
  return g;
}

/** Floating lantern motes rising through a volume. */
export function motes(d: District, bounds: THREE.Box3, count: number, colour: number, size = 0.6, speed = 0.35): void {
  const geo = new THREE.BufferGeometry();
  const p = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    p[i * 3] = THREE.MathUtils.lerp(bounds.min.x, bounds.max.x, Math.random());
    p[i * 3 + 1] = THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, Math.random());
    p[i * 3 + 2] = THREE.MathUtils.lerp(bounds.min.z, bounds.max.z, Math.random());
  }
  geo.setAttribute("position", new THREE.BufferAttribute(p, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size, map: glowTexture(), color: new THREE.Color(colour).multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  d.scene.add(pts);
  d.updatables.push((dt, t) => {
    const a = geo.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      a[i * 3 + 1] += dt * speed * (0.6 + (i % 5) * 0.2);
      a[i * 3] += Math.sin(t * 0.5 + i) * dt * 0.1;
      if (a[i * 3 + 1] > bounds.max.y) a[i * 3 + 1] = bounds.min.y;
    }
    geo.attributes.position.needsUpdate = true;
  });
}

/** Add an NPC to the district, with a body collider so Nico can't walk through them. */
export function addNpc(ctx: GameContext, d: District, char: CharacterId, o: NpcOptions, opts: { tint?: (m: THREE.MeshStandardMaterial) => void; collide?: boolean } = {}): Npc {
  const npc = new Npc(ctx.assets.character(char, opts.tint), o);
  d.scene.add(npc.root);
  if (opts.collide !== false && !o.path) d.world.boxAt(o.position.x, o.position.y + 1, o.position.z, 0.7, 2, 0.7, { noCamera: true });
  return npc;
}

export const tintCloth = (shift: number, light = 0) => (m: THREE.MeshStandardMaterial) => {
  if (m.name.startsWith("Cloth") || m.name === "Ribbon" || m.name === "Flower") m.color.offsetHSL(shift, 0, light);
};

export function talkTo(ctx: GameContext, npc: Npc, script: string, label: string, marker = 2.3, extra: Partial<Interactable> = {}): Interactable {
  return { id: npc.id, position: npc.position, radius: 2.4, label, action: () => ctx.talk(script, npc), marker, npc, ...extra };
}

/**
 * A bell-lift: a platform that travels between two heights when it hears a
 * melody (or when someone rings its bell). The collider moves with it, so
 * Nico rides it like solid ground.
 */
export class Lift {
  readonly group = new THREE.Group();
  readonly collider: Collider;
  level: 0 | 1;
  y: number;
  private target: number;
  moving = false;
  onArrive?: (level: 0 | 1) => void;

  constructor(
    d: District,
    readonly x: number,
    readonly z: number,
    readonly low: number,
    readonly high: number,
    readonly size = 2.4,
    colour: number = Palette.violet,
    startHigh = false,
  ) {
    this.level = startHigh ? 1 : 0;
    this.y = this.target = startHigh ? high : low;
    this.group.position.set(x, this.y, z);
    d.scene.add(this.group);
    const deck = box(this.group, size, 0.2, size, mat(Palette.wood, { rough: 0.8 }), 0, -0.1, 0, { tile: 1 });
    deck.userData.static = false;
    // a little cage of rails with a bell on top
    const rail = mat(colour, { metal: 0.5, rough: 0.4 });
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const p = cyl(this.group, 0.05, 0.05, 2.4, rail, (sx * (size - 0.1)) / 2, 1.2, (sz * (size - 0.1)) / 2, 6);
        p.userData.static = false;
      }
    const top = box(this.group, size, 0.12, size, rail, 0, 2.4, 0);
    top.userData.static = false;
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, 0.32, 12, 1, true), mat(0xc8913a, { metal: 0.9, rough: 0.3, side: THREE.DoubleSide }));
    bell.position.y = 2.25;
    this.group.add(bell);
    const lamp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(colour).multiplyScalar(2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    lamp.position.y = 2.6;
    lamp.scale.setScalar(1.4);
    this.group.add(lamp);
    // the cable it hangs on
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, high - low + 6, 4), mat(Palette.shadow));
    cable.position.set(x, (high + low) / 2 + 3, z);
    d.scene.add(cable);
    this.collider = d.world.box([x - size / 2, this.y - 0.3, z - size / 2], [x + size / 2, this.y, z + size / 2], { noCamera: true, tag: "lift" });
    d.updatables.push((dt, t) => this.update(dt, t, bell));
  }

  /** Send the lift to a level. Returns false if it is already there. */
  go(level: 0 | 1): boolean {
    const target = level ? this.high : this.low;
    if (this.target === target && !this.moving && this.level === level) return false;
    this.target = target;
    this.moving = true;
    return true;
  }

  private update(dt: number, t: number, bell: THREE.Object3D): void {
    if (this.moving) {
      const dir = Math.sign(this.target - this.y);
      this.y += dir * Math.min(Math.abs(this.target - this.y), dt * 1.6);
      if (Math.abs(this.target - this.y) < 1e-3) {
        this.y = this.target;
        this.moving = false;
        this.level = this.target === this.high ? 1 : 0;
        this.onArrive?.(this.level);
      }
    }
    this.group.position.y = this.y;
    this.collider.max.y = this.y;
    this.collider.min.y = this.y - 0.3;
    bell.rotation.z = this.moving ? Math.sin(t * 9) * 0.35 : Math.sin(t * 1.2) * 0.04;
  }

  /** Is (p) standing on the deck? */
  carrying(p: THREE.Vector3): boolean {
    return Math.abs(p.x - this.x) < this.size / 2 + 0.1 && Math.abs(p.z - this.z) < this.size / 2 + 0.1 && Math.abs(p.y - this.y) < 0.5;
  }
}
