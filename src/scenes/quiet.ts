import * as THREE from "three";
import { Palette } from "../config/palette";
import { guitarrita } from "../actors/props";
import type { Npc } from "../actors/npc";
import { Candles, paperLantern } from "../engine/decor";
import { batchStatic, box, cyl, mat } from "../engine/kit";
import { glowTexture, plasterTexture, signTexture } from "../engine/textures";
import { addNpc, boundary, district, motes, pointLight, talkTo } from "./cityKit";
import type { GameContext, GameScene, Interactable, MusicTarget, Trigger } from "./types";
import { disposeScene } from "./types";

/** Where things are in the Quiet Quarter (exported for tests and quests). */
export const QUIET = {
  arrival: new THREE.Vector3(0, 0, 10.5),
  gateZ: 6,
  celestina: new THREE.Vector3(-2.2, 0, 7.4),
  severo: new THREE.Vector3(2.6, 0, 8.6),
  amalia: new THREE.Vector3(0, 0, -34.2),
  amaliaAtGate: new THREE.Vector3(-0.8, 0, 4.6),
  table: new THREE.Vector3(2.4, 0, -34.4),
  window: new THREE.Vector3(4.6, 0, -4),
  cradle: new THREE.Vector3(-13, 0, -18.6),
  tower: { cx: 12, cz: -22, top: 7.2 },
  clockSpot: new THREE.Vector3(11, 7.2, -22),
};

/** Steps of the clock tower stair, in climbing order: [x0, z0, x1, z1, top]. */
export function towerSteps(): [number, number, number, number, number][] {
  const { cx, cz } = QUIET.tower;
  const out: [number, number, number, number, number][] = [];
  const rise = 0.36;
  let h = 0;
  // west side, heading -z
  for (let k = 0; k < 5; k++) out.push([cx - 3.2, cz + 2 - 0.8 * (k + 1), cx - 2, cz + 2 - 0.8 * k, (h += rise)]);
  out.push([cx - 3.2, cz - 3.2, cx - 2, cz - 2, h]); // north-west landing
  // north side, heading +x
  for (let k = 0; k < 5; k++) out.push([cx - 2 + 0.8 * k, cz - 3.2, cx - 2 + 0.8 * (k + 1), cz - 2, (h += rise)]);
  out.push([cx + 2, cz - 3.2, cx + 3.2, cz - 2, h]); // north-east landing
  // east side, heading +z
  for (let k = 0; k < 5; k++) out.push([cx + 2, cz - 2 + 0.8 * k, cx + 3.2, cz - 2 + 0.8 * (k + 1), (h += rise)]);
  out.push([cx + 2, cz + 2, cx + 3.2, cz + 3.2, h]); // south-east landing
  // south side, heading -x, arriving level with the tower roof
  for (let k = 0; k < 5; k++) out.push([cx + 2 - 0.8 * (k + 1), cz + 2, cx + 2 - 0.8 * k, cz + 3.2, (h += rise)]);
  return out;
}

const PALE_SKY = { top: 0xc9ccd8, mid: 0xdedfe6, horizon: 0xf1ede6, glow: 0xffffff, stars: 0xffffff };

/**
 * El Barrio Silencioso — the Quiet Quarter behind the Archive's last door.
 * One pale street running downhill under a white sky. Everything here has
 * lost its colour; it comes back, piece by piece, as the street remembers.
 *
 *  z  +13 … +6   the door frame from the Archive, and the gate (Celestina)
 *  z   +6 … -38  the street; window-seat house (right, z -4), laundry yard
 *               (left, z -7 … -21), clock tower square (right, z -16 … -28)
 *  z  -32 … -38  Amalia's porch and the last house
 */
export function buildQuiet(ctx: GameContext): GameScene {
  const st = ctx.state;
  const d = district({
    sky: PALE_SKY,
    fog: 0xe4e4ea,
    fogDensity: 0.028,
    hemi: [0xf6f6ff, 0x8a8898, 1.35],
    key: { colour: 0xfff6ea, intensity: 0.75, pos: [-10, 30, 14], extent: 30 },
    moon: new THREE.Vector3(80, 120, -200),
  });
  const { scene, world, statics, updatables } = d;
  const fog = scene.fog as THREE.FogExp2;
  const offs: (() => void)[] = [];

  // ---------------------------------------------------------------- colour that comes back
  // Every tinted material starts as a pale ghost of its colour and warms toward
  // it as its part of the street is remembered.
  const quietCount = () => ["quiet_window", "quiet_cradle", "quiet_clock"].filter((f) => st.has(f)).length;
  const streetWarmth = () => (st.has("reconciled") ? 1 : st.has("final_choice_made") ? 0.45 : quietCount() * 0.1 + (st.has("amalia_woven") ? 0.1 : 0));
  const groups = {
    street: streetWarmth,
    window: () => Math.max(streetWarmth(), st.has("quiet_window") ? 0.8 : 0),
    yard: () => Math.max(streetWarmth(), st.has("quiet_cradle") ? 0.8 : 0),
    tower: () => Math.max(streetWarmth(), st.has("quiet_clock") ? 0.8 : 0),
    amalia: () => (st.has("reconciled") ? 1 : st.has("amalia_woven") ? 0.35 : 0.05),
  };
  type Group = keyof typeof groups;
  const tints: { m: THREE.MeshStandardMaterial; pale: THREE.Color; full: THREE.Color; g: Group; w: number }[] = [];
  const paleOf = (c: THREE.Color) => {
    const hsl = { h: 0, s: 0, l: 0 };
    c.getHSL(hsl);
    return new THREE.Color().setHSL(hsl.h, hsl.s * 0.06, 0.62 + hsl.l * 0.28);
  };
  const tinted = (colour: number, g: Group, plasterMap = true, extra: THREE.MeshStandardMaterialParameters = {}) => {
    const full = new THREE.Color(colour);
    const pale = paleOf(full);
    const w = groups[g]();
    const m = new THREE.MeshStandardMaterial({ color: pale.clone().lerp(full, w), map: plasterMap ? plasterTexture() : null, roughness: 0.92, ...extra });
    tints.push({ m, pale, full, g, w });
    return m;
  };
  const fogPale = new THREE.Color(0xe4e4ea);
  const fogWarm = new THREE.Color(0xf3d9b8);
  updatables.push((dt) => {
    for (const t of tints) {
      const target = groups[t.g]();
      if (Math.abs(target - t.w) < 0.002) continue;
      t.w = THREE.MathUtils.damp(t.w, target, 1.2, dt);
      t.m.color.lerpColors(t.pale, t.full, t.w);
    }
    fog.color.lerpColors(fogPale, fogWarm, streetWarmth());
  });

  // ---------------------------------------------------------------- ground
  const stoneM = tinted(0x8a7a8e, "street");
  const flag = (x0: number, z0: number, x1: number, z1: number, m: THREE.Material) => {
    box(statics, x1 - x0, 0.4, z1 - z0, m, (x0 + x1) / 2, -0.2, (z0 + z1) / 2, { tile: 2, cast: false });
    world.box([x0, -0.4, z0], [x1, 0, z1]);
  };
  flag(-6, -40, 6, 14, stoneM);
  flag(-16.5, -22, -6, -6.5, tinted(0x7a8a5a, "yard"));
  flag(6, -29, 17.5, -15.5, tinted(0x9a8070, "tower"));
  // a gutter down the middle of the street
  box(statics, 0.5, 0.04, 52, tinted(0x5a5068, "street", false), 0, 0.02, -13, { cast: false });

  // ---------------------------------------------------------------- houses along the street
  const houseCols = [0xe36a7a, 0x3fb7b0, 0xf2b134, 0xd99a6c, 0x7e3fb0, 0x2fa4d7, 0xf06292];
  const trimM = tinted(Palette.cream, "street");
  const doorM = tinted(Palette.teal, "street", false);
  const winM = tinted(0x2a2e48, "street", false, { roughness: 0.3 });
  const houseRow = (side: -1 | 1, z0: number, z1: number, g: Group, seed: number) => {
    const len = z0 - z1;
    const n = Math.max(1, Math.round(len / 5));
    for (let i = 0; i < n; i++) {
      const za = z0 - (len / n) * i;
      const zb = z0 - (len / n) * (i + 1);
      const h = 5.2 + ((seed + i * 3) % 4) * 0.9;
      const x = side * 8;
      const wallM = tinted(houseCols[(seed + i) % houseCols.length], g);
      box(statics, 4, h, za - zb - 0.06, wallM, x, h / 2, (za + zb) / 2, { tile: 3 });
      box(statics, 4.3, 0.2, za - zb + 0.1, trimM, x, h + 0.1, (za + zb) / 2);
      const zc = (za + zb) / 2;
      const front = side * 5.98;
      // a door and two windows on each facade
      box(statics, 0.1, 2.2, 1.0, doorM, front, 1.1, zc + 0.9);
      for (const [wz, wy] of [
        [zc - 1.1, 1.6],
        [zc + 0.2, 3.8],
        [zc - 1.1, 3.8],
      ] as [number, number][]) {
        box(statics, 0.08, 1.2, 0.9, winM, front, wy, wz);
        box(statics, 0.14, 0.08, 1.1, trimM, front, wy - 0.66, wz);
      }
    }
    world.box([side > 0 ? 6 : -10, 0, z1], [side > 0 ? 10 : -6, 9, z0]);
  };
  houseRow(-1, 14, 6, "street", 6);
  houseRow(1, 14, 6, "street", 3);
  houseRow(-1, 6, -7, "street", 0);
  houseRow(-1, -21, -38, "street", 2);
  houseRow(1, 6, -1.5, "street", 4);
  houseRow(1, -6.5, -16, "street", 1);
  houseRow(1, -28, -38, "street", 5);

  // ---------------------------------------------------------------- the window-seat house (right, z -1.5 … -6.5)
  const winHouse = new THREE.Group();
  statics.add(winHouse);
  const whWall = tinted(0xe36a7a, "window");
  box(winHouse, 4, 6.4, 5, whWall, 8, 3.2, -4, { tile: 3 });
  box(winHouse, 4.3, 0.2, 5.2, tinted(Palette.cream, "window"), 8, 6.5, -4);
  // a bay window that juts into the street, with a seat and a cushion inside
  box(winHouse, 1.4, 0.5, 2.4, tinted(Palette.wood, "window"), 5.3, 0.25, -4);
  box(winHouse, 1.2, 0.18, 2.0, tinted(0xc8352b, "window", false), 5.3, 0.59, -4); // the cushion
  box(winHouse, 1.4, 0.12, 2.6, tinted(Palette.cream, "window"), 5.3, 2.75, -4);
  for (const s of [-1, 1]) box(winHouse, 1.4, 2.3, 0.12, tinted(Palette.teal, "window", false), 5.3, 1.6, -4 + s * 1.25);
  box(winHouse, 0.06, 1.6, 2.3, new THREE.MeshStandardMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0.25, roughness: 0.1 }), 4.62, 1.85, -4);
  world.box([4.5, 0, -5.4], [6, 2.9, -2.6]);
  world.box([6, 0, -6.5], [10, 9, -1.5]);
  // the little tin music box on the sill
  const tin = new THREE.Group();
  tin.position.set(4.95, 0.75, -4.3);
  scene.add(tin);
  box(tin, 0.32, 0.18, 0.22, tinted(0xc8913a, "window", false, { metalness: 0.6, roughness: 0.35 }), 0, 0.09, 0);
  const tinLid = box(tin, 0.32, 0.03, 0.22, tinted(0xc8352b, "window", false), 0, 0.2, 0);
  tinLid.userData.static = false;
  updatables.push((dt) => (tinLid.rotation.x = THREE.MathUtils.damp(tinLid.rotation.x, st.has("quiet_window") ? -0.9 : 0, 3, dt)));

  // ---------------------------------------------------------------- the laundry yard (left, z -7 … -21)
  const yardWallM = tinted(0xd99a6c, "yard");
  box(statics, 10.5, 2.4, 0.4, yardWallM, -11.25, 1.2, -6.5, { tile: 3 });
  box(statics, 10.5, 2.4, 0.4, yardWallM, -11.25, 1.2, -21.8, { tile: 3 });
  box(statics, 0.4, 2.4, 15.7, yardWallM, -16.6, 1.2, -14.15, { tile: 3 });
  world.box([-16.5, 0, -6.7], [-6, 3, -6.3]);
  world.box([-16.5, 0, -22], [-6, 3, -21.6]);
  world.box([-17, 0, -22], [-16.4, 3, -6.3]);
  // the yard's low front wall: the only way in is at the top, by the house
  box(statics, 0.4, 2.4, 10.6, yardWallM, -6.0, 1.2, -16.5, { tile: 3 });
  world.box([-6.2, 0, -21.8], [-5.8, 3, -11.2]);
  // houses beyond the yard wall, so the yard feels enclosed
  for (let i = 0; i < 3; i++) box(statics, 4, 7 + i, 5, tinted(houseCols[(i + 3) % houseCols.length], "yard"), -19, (7 + i) / 2, -9 - i * 5, { tile: 3 });
  // washing lines and sheets: a soft maze. Row A blocks the near side, row B the far side.
  const sheetCols = [0xf4e7ce, 0xbfe3f0, 0xf6c6d4, 0xf4e7ce, 0xd8e8c0, 0xfff1b8, 0xe0d0f4];
  const sheetGeo = new THREE.PlaneGeometry(1.7, 1.8, 6, 4);
  const sheets: THREE.Mesh[] = [];
  const sheetRow = (z: number, x0: number, x1: number, seed: number) => {
    const n = Math.round(Math.abs(x1 - x0) / 1.8);
    for (const x of [x0, x1]) cyl(statics, 0.05, 0.06, 2.6, tinted(Palette.woodDark, "yard", false), x, 1.3, z, 6);
    box(statics, Math.abs(x1 - x0), 0.02, 0.02, tinted(0x5a5068, "yard", false), (x0 + x1) / 2, 2.45, z, { cast: false });
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(sheetGeo, tinted(sheetCols[(seed + i) % sheetCols.length], "yard", false, { side: THREE.DoubleSide }));
      s.position.set(Math.min(x0, x1) + 0.9 + i * 1.8, 1.5, z);
      s.castShadow = true;
      scene.add(s);
      sheets.push(s);
    }
    world.box([Math.min(x0, x1), 0, z - 0.15], [Math.max(x0, x1), 2.4, z + 0.15], { noCamera: true });
  };
  sheetRow(-11, -6.2, -13.4, 0);
  sheetRow(-15, -8.6, -16.4, 3);
  updatables.push((_dt, t) => {
    const breeze = st.has("quiet_cradle") || st.has("reconciled") ? 1 : 0.15;
    sheets.forEach((s, i) => (s.rotation.x = Math.sin(t * 1.3 + i) * 0.12 * breeze));
  });
  // the cradle
  const cradle = new THREE.Group();
  cradle.position.copy(QUIET.cradle);
  scene.add(cradle);
  const cradleWood = tinted(0xa0663a, "yard", false);
  const basket = new THREE.Group();
  cradle.add(basket);
  box(basket, 1.1, 0.4, 0.6, cradleWood, 0, 0.55, 0);
  box(basket, 1.0, 0.1, 0.5, tinted(0xf6c6d4, "yard", false), 0, 0.78, 0);
  for (const s of [-1, 1]) {
    const rocker = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.04, 5, 12, Math.PI / 2.5), cradleWood);
    rocker.rotation.z = Math.PI + Math.PI / 2 - Math.PI / 5;
    rocker.position.set(0, 0.92, s * 0.26);
    basket.add(rocker);
  }
  world.boxAt(QUIET.cradle.x, 0.5, QUIET.cradle.z, 1.2, 1.0, 0.7, { noCamera: true });
  updatables.push((_dt, t) => (basket.rotation.z = st.has("quiet_cradle") ? Math.sin(t * 1.9) * 0.12 : 0));

  // ---------------------------------------------------------------- the clock tower (right, z -16 … -28)
  const { cx, cz, top } = QUIET.tower;
  const towerWall = tinted(0x9a8f8a, "tower");
  box(statics, 4, top, 4, towerWall, cx, top / 2, cz, { tile: 2 });
  box(statics, 4.3, 0.25, 4.3, tinted(Palette.cream, "tower"), cx, top - 0.05, cz);
  world.box([cx - 2, 0, cz - 2], [cx + 2, top, cz + 2]);
  // the belfry on the roof
  box(statics, 1.6, 3.2, 1.6, tinted(0x7e3fb0, "tower"), cx + 1, top + 1.6, cz, { tile: 2 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.6, 4), tinted(Palette.terracotta, "tower", false));
  roof.position.set(cx + 1, top + 4, cz);
  roof.rotation.y = Math.PI / 4;
  statics.add(roof);
  world.box([cx + 0.2, top, cz - 0.8], [cx + 1.8, top + 3.2, cz + 0.8]);
  // parapet on the roof, open where the stair arrives (south-west)
  const parapetM = tinted(Palette.cream, "tower");
  box(statics, 0.2, 0.7, 4, parapetM, cx - 1.9, top + 0.35, cz);
  box(statics, 4, 0.7, 0.2, parapetM, cx, top + 0.35, cz - 1.9);
  box(statics, 0.2, 0.7, 4, parapetM, cx + 1.9, top + 0.35, cz);
  box(statics, 2.9, 0.7, 0.2, parapetM, cx + 0.55, top + 0.35, cz + 1.9); // leaves a gap where the stair arrives
  world.box([cx - 2, top, cz - 2], [cx - 1.8, top + 1.4, cz + 2], { noCamera: true });
  world.box([cx - 2, top, cz - 2], [cx + 2, top + 1.4, cz - 1.8], { noCamera: true });
  world.box([cx + 1.8, top, cz - 2], [cx + 2, top + 1.4, cz + 2], { noCamera: true });
  world.box([cx - 0.9, top, cz + 1.8], [cx + 2, top + 1.4, cz + 2], { noCamera: true });
  // the stair that wraps around it, with a railing on the outside
  const stepM = tinted(0x7a4a2c, "tower");
  const railM = tinted(Palette.shadow, "tower", false);
  for (const [x0, z0, x1, z1, h] of towerSteps()) {
    box(statics, x1 - x0, h, z1 - z0, stepM, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, { tile: 1 });
    world.box([x0, 0, z0], [x1, h, z1]);
    // a post on the outer corner
    const ox = x0 < cx - 2.5 ? x0 + 0.08 : x1 > cx + 2.5 ? x1 - 0.08 : (x0 + x1) / 2;
    const oz = z0 < cz - 2.5 ? z0 + 0.08 : z1 > cz + 2.5 ? z1 - 0.08 : (z0 + z1) / 2;
    cyl(statics, 0.04, 0.04, 1.0, railM, ox, h + 0.5, oz, 5);
  }
  // invisible outer rails (the stair is solid underneath, so this only stops a fall off the side)
  const R0 = 3.2;
  const RT = 3.4;
  world.box([cx - RT, 0, cz - RT], [cx - R0, top + 1.6, cz + 2], { noCamera: true }); // west
  world.box([cx - RT, 0, cz - RT], [cx + RT, top + 1.6, cz - R0], { noCamera: true }); // north
  world.box([cx + R0, 0, cz - RT], [cx + RT, top + 1.6, cz + RT], { noCamera: true }); // east
  world.box([cx - 2, 0, cz + R0], [cx + RT, top + 1.6, cz + RT], { noCamera: true }); // south
  // the clock face on the street side
  const clockTex = clockFaceTexture();
  const face = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshStandardMaterial({ map: clockTex, emissive: 0xffffff, emissiveMap: clockTex, emissiveIntensity: 0.15, roughness: 0.6 }));
  face.position.set(cx - 2.03, 5.0, cz);
  face.rotation.y = -Math.PI / 2;
  scene.add(face);
  const handM = mat(Palette.shadow);
  const hour = new THREE.Group();
  const minute = new THREE.Group();
  for (const [g, len, w] of [
    [hour, 0.6, 0.08],
    [minute, 0.95, 0.05],
  ] as [THREE.Group, number, number][]) {
    g.position.set(cx - 2.06, 5.0, cz);
    g.rotation.y = -Math.PI / 2;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.02), handM);
    hand.position.y = len / 2 - 0.08;
    g.add(hand);
    scene.add(g);
  }
  // ten past four: the hands stay stopped until the clock is woken
  let minutes = 4 * 60 + 10;
  updatables.push((dt) => {
    if (st.has("quiet_clock")) minutes += dt * (st.has("reconciled") ? 1 : 0.25);
    minute.rotation.z = -((minutes % 60) / 60) * Math.PI * 2;
    hour.rotation.z = -((minutes % 720) / 720) * Math.PI * 2;
  });
  box(statics, 0.2, 0.2, 0.2, handM, cx - 2.05, 5.0, cz); // the spindle

  // tower square walls
  const sqWall = tinted(0xd99a6c, "tower");
  box(statics, 11.5, 2.4, 0.4, sqWall, 11.75, 1.2, -15.5, { tile: 3 });
  box(statics, 11.5, 2.4, 0.4, sqWall, 11.75, 1.2, -28.6, { tile: 3 });
  box(statics, 0.4, 2.4, 13.5, sqWall, 17.6, 1.2, -22, { tile: 3 });
  world.box([6, 0, -15.8], [17.6, 3, -15.3]);
  world.box([6, 0, -28.8], [17.6, 3, -28.4]);
  world.box([17.4, 0, -29], [18, 3, -15]);

  // ---------------------------------------------------------------- Amalia's house (the bottom of the street)
  const amWall = tinted(0xb57bd6, "amalia");
  box(statics, 12, 6.6, 4, amWall, 0, 3.3, -40, { tile: 3 });
  box(statics, 12.4, 0.2, 4.4, tinted(Palette.cream, "amalia"), 0, 6.7, -40);
  world.box([-6, 0, -42], [6, 9, -38]);
  // porch roof on two posts
  const postM = tinted(Palette.wood, "amalia");
  for (const x of [-3.2, 3.2]) {
    cyl(statics, 0.1, 0.1, 2.8, postM, x, 1.4, -35.4, 8);
    world.boxAt(x, 1.4, -35.4, 0.3, 2.8, 0.3, { noCamera: true });
  }
  box(statics, 7, 0.16, 3, tinted(Palette.terracotta, "amalia"), 0, 2.86, -36.9);
  box(statics, 1.2, 2.3, 0.1, tinted(Palette.teal, "amalia", false), -1.6, 1.15, -37.95);
  for (const x of [1.6, 4.4]) box(statics, 1.0, 1.1, 0.08, winM, x, 1.7, -37.95);
  // the sewing-machine sign over the door
  const signTex = signTexture(["COSTURAS", "Amalia A."], 0xc3b2ee, 0x2a1e3a, 256, 128);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.8), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }));
  sign.position.set(-1.6, 2.6, -37.88);
  scene.add(sign);
  // her chair and the sewing table
  box(statics, 0.6, 0.45, 0.6, postM, QUIET.amalia.x, 0.23, QUIET.amalia.z - 0.2);
  box(statics, 0.6, 0.7, 0.08, postM, QUIET.amalia.x, 0.8, QUIET.amalia.z - 0.5);
  const table = new THREE.Group();
  table.position.copy(QUIET.table);
  statics.add(table);
  box(table, 1.4, 0.08, 0.8, postM, 0, 0.78, 0);
  for (const sx of [-0.62, 0.62]) for (const sz of [-0.32, 0.32]) box(table, 0.06, 0.78, 0.06, postM, sx, 0.39, sz);
  box(table, 0.4, 0.26, 0.24, tinted(0x2a2e48, "amalia", false), -0.3, 0.95, 0); // the sewing box
  box(table, 0.36, 0.01, 0.5, tinted(Palette.cream, "amalia", false), 0.3, 0.83, 0); // the torn strip
  world.boxAt(QUIET.table.x, 0.45, QUIET.table.z, 1.4, 0.9, 0.8, { noCamera: true });

  // ---------------------------------------------------------------- the arrival frame and the gate
  const frame = new THREE.Group();
  frame.position.set(0, 0, 12.6);
  scene.add(frame);
  const frameM = mat(0xc9b48a, { map: plasterTexture(), rough: 0.9 });
  for (const s of [-1, 1]) box(frame, 0.6, 4.6, 0.6, frameM, s * 1.9, 2.3, 0);
  box(frame, 4.4, 0.6, 0.6, frameM, 0, 4.9, 0);
  const doorVeil = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.3), new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0x2a3a7a).multiplyScalar(1.4), transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  doorVeil.position.y = 2.15;
  frame.add(doorVeil);
  for (const s of [-1, 1]) world.boxAt(s * 1.9, 2.3, 12.6, 0.6, 4.6, 0.6);
  boundary(d, -6, 13.4, 6, 14, 0, 8);
  // the gate: two pillars, low walls, iron leaves that stand open but grey
  const gateM = tinted(0xa09088, "street");
  for (const s of [-1, 1]) {
    box(statics, 0.7, 3.2, 0.7, gateM, s * 2.4, 1.6, QUIET.gateZ, { tile: 1 });
    box(statics, 3.2, 1.2, 0.5, gateM, s * 4.3, 0.6, QUIET.gateZ, { tile: 1 });
    world.box([s > 0 ? 2.05 : -6, 0, QUIET.gateZ - 0.35], [s > 0 ? 6 : -2.05, 3.2, QUIET.gateZ + 0.35]);
    const leaf = new THREE.Group();
    leaf.position.set(s * 2.05, 0, QUIET.gateZ);
    leaf.rotation.y = s * 1.2;
    scene.add(leaf);
    const ironM = tinted(Palette.shadow, "street", false, { metalness: 0.6, roughness: 0.4 });
    for (let k = 0; k < 6; k++) cyl(leaf, 0.025, 0.025, 2.4, ironM, -s * (0.15 + k * 0.32), 1.2, 0, 4);
    box(leaf, 1.9, 0.05, 0.05, ironM, -s * 0.95, 2.3, 0);
    box(leaf, 1.9, 0.05, 0.05, ironM, -s * 0.95, 0.4, 0);
  }
  // steps in front of the gate, where Celestina sits
  box(statics, 3.2, 0.2, 1.2, gateM, QUIET.celestina.x, 0.1, QUIET.celestina.z + 0.1);

  // ---------------------------------------------------------------- side boundaries (outside the house rows)
  boundary(d, -6.2, -38, -6, -21.8, 0, 9); // left, below the yard
  boundary(d, 6, -38, 6.2, -28.6, 0, 9); // right, below the tower square

  // ---------------------------------------------------------------- light
  const candles = new Candles();
  candles.cluster(QUIET.celestina.x + 1.2, 0.2, QUIET.celestina.z + 0.4, 3, 0.3);
  candles.cluster(QUIET.table.x - 0.3, 0.86, QUIET.table.z, 2, 0.1);
  candles.cluster(QUIET.cradle.x + 1.2, 0, QUIET.cradle.z + 0.4, 3, 0.3);
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  // lanterns along the street, which light up as the street remembers
  const lanterns: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const l = paperLantern(scene, i % 2 ? 4.6 : -4.6, 3.6, 2 - i * 7, 0xf3d9b8, 0.8);
    lanterns.push(l);
  }
  const warmLight = pointLight(d, 0, 4, -14, Palette.candle, 0, 30);
  const porchLight = pointLight(d, 0, 2.4, -35.4, Palette.candle, 6, 9);
  updatables.push((dt) => {
    const w = streetWarmth();
    warmLight.intensity = THREE.MathUtils.damp(warmLight.intensity, w * 18, 1, dt);
    porchLight.intensity = 4 + groups.amalia() * 6;
    for (const l of lanterns) l.visible = w > 0.15;
  });
  motes(d, new THREE.Box3(new THREE.Vector3(-6, 0.3, -38), new THREE.Vector3(6, 8, 12)), 70, 0xffffff, 0.35, 0.08);

  // ---------------------------------------------------------------- characters
  const celestina = addNpc(ctx, d, "celestina", { id: "celestina", name: "Celestina", position: QUIET.celestina.clone().setY(0.2), yaw: Math.PI, base: "Play" }, { tint: () => {} });
  const celGuitar = guitarrita();
  celestina.char.attach(celGuitar, "chest", [0.05, -0.18, 0.22], [0, 0, -0.5]);
  const amaliaStart = st.has("amalia_walks") ? QUIET.amaliaAtGate : QUIET.amalia;
  if (st.has("amalia_walks")) st.set("amalia_at_gate");
  const amalia = addNpc(ctx, d, "amalia", { id: "amalia", name: "Amalia", position: amaliaStart.clone(), yaw: 0, base: "Idle" }, { tint: () => {}, collide: false });
  const amaliaCol = world.boxAt(amaliaStart.x, 1, amaliaStart.z, 0.7, 2, 0.7, { noCamera: true });
  const npcs: Npc[] = [celestina, amalia];
  let severo: Npc | null = null;
  if (st.has("severo_joins")) {
    severo = addNpc(ctx, d, "severo", { id: "severo", name: "Archivist Severo", position: QUIET.severo.clone(), yaw: -2.6, base: "Idle" });
    npcs.push(severo);
  }
  const grey = (shift: number) => (m: THREE.MeshStandardMaterial) => {
    const hsl = { h: 0, s: 0, l: 0 };
    m.color.getHSL(hsl);
    m.color.setHSL(hsl.h + shift, hsl.s * 0.08, 0.5 + hsl.l * 0.3);
  };
  const quietOnes = [
    addNpc(ctx, d, "spirit_stout", { id: "quiet1", name: "Quiet One", position: new THREE.Vector3(-3.4, 0, -12), yaw: 0, path: [new THREE.Vector3(-3.4, 0, -12), new THREE.Vector3(-3.4, 0, -27), new THREE.Vector3(-2, 0, -27), new THREE.Vector3(-2, 0, -12)], speed: 0.6 }, { tint: grey(0) }),
    addNpc(ctx, d, "spirit_dancer", { id: "quiet2", name: "Quiet One", position: new THREE.Vector3(3.6, 0, -11.2), yaw: -Math.PI / 2, base: "Sad" }, { tint: grey(0.1) }),
  ];
  npcs.push(...quietOnes);

  // Celestina and Amalia start grey and get their colour back with the story
  const fadeChar = (npc: Npc, warmth: () => number) => {
    const mats: { m: THREE.MeshStandardMaterial; full: THREE.Color; pale: THREE.Color }[] = [];
    npc.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!(o as THREE.Mesh).isMesh || !m?.color || m.name.startsWith("Glow_")) return;
      mats.push({ m, full: m.color.clone(), pale: paleOf(m.color) });
    });
    let w = -1;
    updatables.push((dt) => {
      const target = warmth();
      w = w < 0 ? target : THREE.MathUtils.damp(w, target, 1.5, dt);
      for (const e of mats) e.m.color.lerpColors(e.pale, e.full, w);
    });
  };
  fadeChar(celestina, () => (st.has("reconciled") ? 1 : st.has("final_choice_made") ? 0.6 : st.has("duet_done") ? 0.45 : st.has("amalia_woven") ? 0.3 : 0.15));
  fadeChar(amalia, () => (st.has("reconciled") ? 1 : st.has("amalia_walks") ? 0.6 : st.has("amalia_talked") ? 0.35 : 0.12));

  // Amalia's walk up the hill
  const walkPath = [new THREE.Vector3(0, 0, -31), new THREE.Vector3(-0.6, 0, -10), QUIET.amaliaAtGate.clone()];
  let walking = -1;
  updatables.push((dt) => {
    if (walking < 0) return;
    const target = walkPath[walking];
    const to = target.clone().sub(amalia.position).setY(0);
    const dist = to.length();
    if (dist < 0.15) {
      walking++;
      if (walking >= walkPath.length) {
        walking = -1;
        amalia.setBase("Idle");
        Object.assign(amaliaCol.min, { x: QUIET.amaliaAtGate.x - 0.35, y: 0, z: QUIET.amaliaAtGate.z - 0.35 });
        Object.assign(amaliaCol.max, { x: QUIET.amaliaAtGate.x + 0.35, y: 2, z: QUIET.amaliaAtGate.z + 0.35 });
        amaliaCol.enabled = true;
        st.set("amalia_at_gate");
        ctx.hint("Amalia has reached the gate. Celestina is waiting.", 5);
      }
      return;
    }
    amalia.position.addScaledVector(to.normalize(), Math.min(dist, dt * 2.6));
    amalia.char.model.rotation.y = Math.atan2(to.x, to.z);
    if (amalia.char.current !== "Walk") amalia.char.play("Walk", 0.3, 1.1);
  });

  // ---------------------------------------------------------------- interactions
  const threeAwake = () => quietCount() === 3;
  const interactables: Interactable[] = [
    talkTo(ctx, celestina, "celestina_gate", "Talk to the woman at the gate", 2.4, { label: () => (st.has("met_celestina") ? "Talk to Celestina" : "Talk to the woman at the gate"), radius: 2.6 }),
    talkTo(ctx, amalia, "amalia", "Talk to the old woman on the porch", 2.2, { label: () => (st.has("met_amalia") ? "Talk to Amalia" : "Talk to the old woman on the porch"), enabled: () => walking < 0 }),
    ...quietOnes.map((q) => ({ ...talkTo(ctx, q, "quiet_spirit", "Talk to the grey spirit", 0), radius: 2.0 })),
    {
      id: "quiet_window",
      position: QUIET.window.clone(),
      radius: 2.0,
      label: "Look at the window seat",
      action: () => ctx.talk("quiet_window"),
      marker: 1.6,
    },
    {
      id: "quiet_cradle",
      position: QUIET.cradle.clone(),
      radius: 2.0,
      label: "Look at the cradle",
      action: () => ctx.talk("quiet_cradle"),
      marker: 1.4,
    },
    {
      id: "quiet_clock",
      position: QUIET.clockSpot.clone(),
      radius: 2.2,
      label: "Look at the clock",
      action: () => ctx.talk("quiet_clock"),
      marker: 1.6,
    },
    {
      id: "amalia_table",
      position: QUIET.table.clone().add(new THREE.Vector3(0, 0, 0.9)),
      radius: 1.6,
      label: () => (threeAwake() && st.has("met_amalia") && !st.has("amalia_woven") ? "Lay the memories out on the sewing table" : "Look at the sewing table"),
      action: () => (threeAwake() && st.has("met_amalia") && !st.has("amalia_woven") ? ctx.event("arrange:amalia") : ctx.talk("amalia_table")),
      marker: 1.5,
      enabled: () => st.has("met_amalia"),
    },
    { id: "frame_back", position: new THREE.Vector3(0, 0, 11.6), radius: 1.6, label: "The door back to the Archive", action: () => ctx.goTo("archive", "from_quiet"), marker: 0, enabled: () => !st.has("final_choice_made") },
  ];
  if (severo) interactables.push(talkTo(ctx, severo, "severo_quiet", "Talk to Archivist Severo", 2.3));

  const wake = (flag: string, focus: THREE.Vector3, script: string) => {
    st.set(flag);
    ctx.audio.sfxPlay("magic");
    ctx.audio.variation = quietCount();
    ctx.cinematic(focus, 2.2, () => {
      ctx.talk(script);
      if (threeAwake()) window.setTimeout(() => ctx.hint("All three stopped things are awake. Lay what they showed you out on Amalia's sewing table.", 7), 400);
    });
  };
  const musicTargets: MusicTarget[] = [
    {
      id: "window",
      position: QUIET.window.clone(),
      radius: 3.2,
      melody: "music_box_phrase",
      solved: () => st.has("quiet_window"),
      onSolved: () => wake("quiet_window", QUIET.window.clone().add(new THREE.Vector3(0.4, 1, 0)), "mem_window"),
    },
    {
      id: "cradle",
      position: QUIET.cradle.clone(),
      radius: 3.2,
      melody: "var_garden",
      solved: () => st.has("quiet_cradle"),
      onSolved: () => wake("quiet_cradle", QUIET.cradle.clone().add(new THREE.Vector3(0, 0.8, 0)), "mem_cradle"),
    },
    {
      id: "clock",
      position: QUIET.clockSpot.clone(),
      radius: 2.6,
      melody: "celestina_motif",
      heightRange: 1.6,
      solved: () => st.has("quiet_clock"),
      onSolved: () => wake("quiet_clock", new THREE.Vector3(cx - 2, 5, cz), "mem_clock"),
    },
    {
      id: "nana",
      position: QUIET.amalia.clone(),
      radius: 4,
      melody: "amalia_nana",
      cond: { flag: "met_amalia" },
      solved: () => st.has("nana_played") || st.has("amalia_walks"),
      onSolved: () => {
        st.set("nana_played");
        st.changeTrust("amalia", 1, "You played her own lullaby back to her");
        amalia.char.playOnce("Sad", "Idle", 1);
        ctx.hint("Amalia stops darning. For a moment, very quietly, she hums along.", 6);
        if (st.has("amalia_talked") && st.trust("amalia") >= 3) window.setTimeout(() => ctx.talk("amalia", amalia), 1800);
      },
      onNotReady: () => ctx.hint("Introduce yourself to the old woman on the porch first."),
    },
  ];

  const triggers: Trigger[] = [];

  const hooks: Record<string, () => void> = {
    "amalia:understood": () => {
      // No trust here on purpose: understanding her is the main path; making
      // peace takes something extra (the letter, her lullaby, or Severo's word).
      ctx.audio.sfxPlay("memory");
      ctx.cinematic(amalia.headPosition, 2.0, () => ctx.talk("amalia", amalia));
    },
    "amalia:walk": () => {
      if (walking >= 0 || st.has("amalia_at_gate")) return;
      amaliaCol.enabled = false;
      walking = 0;
      ctx.hint("Amalia is following you up the hill, slowly. Meet her at the gate.", 6);
    },
    "quiet:duet": () => ctx.event("lesson:whole_song:celestina:final_choice:guitar"),
    "quiet:choice": () => ctx.talk("final_choice", celestina),
    "quiet:farewell": () => {
      ctx.audio.variation = 4;
      celestina.setBase("Play");
      ctx.cinematic(celestina.headPosition, 3.2, () => ctx.event("finale:homeward"));
    },
  };
  offs.push(
    st.events.on("melodyLearned", (e) => {
      if (e.id === "whole_song") st.set("duet_done");
    }),
    st.events.on("flag", (e) => {
      if (e.flag === "reconciled" && e.value) {
        ctx.audio.variation = 4;
        celestina.char.playOnce("Cheer", "Play", 1);
      }
    }),
  );

  batchStatic(statics);
  ctx.audio.variation = st.has("reconciled") ? 4 : quietCount();

  return {
    id: "quiet",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      from_archive: { pos: QUIET.arrival.clone(), yaw: Math.PI },
      gate: { pos: new THREE.Vector3(0.6, 0, 7.6), yaw: Math.PI },
    },
    env: { track: "quiet", camera: "exterior", killY: -10, bloom: 0.35, exposure: 1.0 },
    updatables,
    hooks,
    musicProximity: (p) => THREE.MathUtils.clamp(1 - p.distanceTo(celestina.position) / 25, 0, 1),
    hints: () => {
      if (!st.has("met_celestina")) return ["Someone is sitting on the steps by the gate, just ahead of you."];
      if (!st.has("met_amalia")) return ["Walk down the street to the last house, under the sewing-machine sign. Celestina's daughter lives there."];
      const missing: string[] = [];
      if (!st.has("quiet_window"))
        missing.push(
          "The window seat near the top of the street, on the right, has a little silent music box on the sill. Raise your guitarrita there and play what a music box would play: Celestina's Phrase, 3 · 2 · 1 · 2 · 3.",
        );
      if (!st.has("quiet_cradle"))
        missing.push(
          "Behind the washing lines on the left there's a cradle that wants rocking in three-time. Weave through the sheets, then play a waltz: the Garden Waltz, 3 · 4 · 5 · 4 · 3 · 1.",
        );
      if (!st.has("quiet_clock"))
        missing.push(
          "The clock tower on the right wants a question and its answer played whole. Climb the stair that wraps around the tower, and on the roof play Celestina's whole motif: 3 · 2 · 1 · 2 · 3 · 6 · 7 · 6.",
        );
      if (missing.length) return missing;
      if (!st.has("amalia_woven")) return ["Lay the memories out on Amalia's sewing table, in the order they happened. The clues give the years."];
      if (!st.has("amalia_talked")) return ["Talk to Amalia. She'll tell you about the rain now."];
      if (!st.has("duet_done")) {
        const out = ["Go back up the street to Celestina at the gate."];
        if (!st.has("amalia_walks"))
          out.push(
            `Amalia might still come up the hill if she trusts you enough (she's at ${st.trust("amalia")} of 3). Things that would mean something to her: her own lullaby (5 · 6 · 5 · 3 · 2 · 1, played near her), the letter from the Archive roof${st.has("severo_joins") ? ", or a word from Severo" : ""}.`,
          );
        return out;
      }
      if (!st.has("final_choice_made")) return ["Talk to Celestina and decide what happens to the last page."];
      return ["Celestina will see you out. Cross back over the marigold bridge."];
    },
    onEnter: () => {
      if (!st.has("visited_quiet")) {
        st.set("visited_quiet");
        ctx.chapterCard("Chapter VIII", "Barrio Silencioso", "Where the City keeps what nobody wants to say.");
      }
    },
    dispose: () => {
      offs.forEach((f) => f());
      for (const t of tints) t.m.dispose();
      disposeScene(scene);
    },
  };
}

function clockFaceTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f4efe4";
  g.beginPath();
  g.arc(128, 128, 126, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#2a1e3a";
  g.lineWidth = 8;
  g.stroke();
  g.fillStyle = "#2a1e3a";
  g.font = "bold 26px Georgia, serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  numerals.forEach((n, i) => {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.fillText(n, 128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
