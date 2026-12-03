import * as THREE from "three";
import { FestiveColours, Palette } from "../config/palette";
import { trumpet } from "../actors/props";
import { Candles, PapelPicado, StringLights, building, paperLantern } from "../engine/decor";
import { batchStatic, box, crate, cyl, mat, plaster } from "../engine/kit";
import type { Collider } from "../engine/physics";
import { glowTexture } from "../engine/textures";
import { Lift, addNpc, boundary, district, exitArch, floor, glowPickup, motes, pointLight, railing, signpost, talkTo, tintCloth } from "./cityKit";
import type { GameContext, GameScene, Interactable, MusicTarget, Trigger } from "./types";
import { disposeScene } from "./types";

const VIOLET = 0x6a4ac8;
const CYAN = 0x5fe0e8;
const INK = 0x2a2350;

/** The turntable bridge on the hub tower can point to three landings. */
export const ARM_DIRS = ["north", "east", "south"] as const;
export type ArmDir = (typeof ARM_DIRS)[number];
const ARM_YAW: Record<ArmDir, number> = { north: Math.PI / 2, east: 0, south: -Math.PI / 2 };
export const HUB = { x: 2, z: -14, top: 8 };

/**
 * Barrio de los Puentes — the layered city. A canal walk at street level;
 * bell-lifts that climb when they hear the Lift Call; a turntable bridge on
 * a hub tower that swings to the Archive, the trumpeter's tower or the quick
 * way down; and rooftops with a hidden route over the Archive itself.
 */
export function buildBridges(ctx: GameContext): GameScene {
  const st = ctx.state;
  const d = district({
    sky: { top: 0x0a0620, mid: 0x251a5e, horizon: 0x3fa0c0, glow: 0x7ef0e0, stars: 0xe6f6ff },
    fog: 0x1c1640,
    fogDensity: 0.013,
    hemi: [0x9f8aff, 0x1a1030, 1.05],
    key: { colour: 0xa8e8ff, intensity: 1.0, pos: [20, 40, 10], extent: 32 },
    moon: new THREE.Vector3(200, 160, -200),
  });
  const { scene, world, statics, updatables } = d;
  const stone = plaster(0x8a84b0);
  const stoneDark = plaster(0x4a4478);
  const cobble = mat(0x5a5280, { rough: 0.95 });

  // ---------------------------------------------------------------- street level and the canal
  floor(d, -16, 2, 16, 14, 0, cobble, 0.4, 3);
  floor(d, -16, -30, 16, -2, 0, cobble, 0.4, 3);
  floor(d, -16, -2, 16, 2, -0.6, mat(0x1a2440, { rough: 0.6 }), 0.3); // wade-able canal bed
  const water = new THREE.Mesh(new THREE.PlaneGeometry(32, 4), new THREE.MeshStandardMaterial({ color: 0x2a4a8a, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.8, emissive: 0x1a3a6a, emissiveIntensity: 0.5 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.32, 0);
  scene.add(water);
  for (const z of [-2.1, 2.1]) box(statics, 32, 0.2, 0.25, stone, 0, 0.02, z, { tile: 2 });
  // steps out of the canal at both ends and in the middle
  for (const x of [-13, 9, 14]) {
    for (const z of [-1.7, 1.7]) {
      box(statics, 1.2, 0.3, 0.6, stoneDark, x, -0.45, z, { tile: 1 });
      world.box([x - 0.6, -0.6, z - 0.3], [x + 0.6, -0.3, z + 0.3], { noCamera: true });
    }
  }
  // the footbridge
  const fb = new THREE.Group();
  statics.add(fb);
  box(fb, 3, 0.25, 4.6, stone, 0, 0.4, 0, { tile: 1 });
  for (const s of [-1, 1]) {
    box(fb, 0.2, 0.6, 4.6, stoneDark, s * 1.45, 0.8, 0, { tile: 1 });
    world.box([s * 1.45 - 0.12, 0, -2.3], [s * 1.45 + 0.12, 1.3, 2.3], { noCamera: true });
  }
  world.box([-1.5, -0.6, -2.3], [1.5, 0.5, 2.3]);
  world.ramp([-1.3, 0, 2.3], [1.3, 0.5, 4.3], "z", -1);
  world.ramp([-1.3, 0, -4.3], [1.3, 0.5, -2.3], "z", 1);
  box(fb, 2.6, 0.2, 2.1, stone, 0, 0.2, 3.3, { tile: 1 }).rotation.x = 0.23;
  box(fb, 2.6, 0.2, 2.1, stone, 0, 0.2, -3.3, { tile: 1 }).rotation.x = -0.23;
  // lantern boats
  const boats: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Group();
    b.position.set(-10 + i * 9, -0.3, (i - 1) * 0.6);
    scene.add(b);
    const hull = new THREE.Mesh(new THREE.SphereGeometry(0.7, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat(FestiveColours[i * 2], { rough: 0.6 }));
    hull.scale.set(1.8, 0.5, 0.7);
    b.add(hull);
    const l = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(Palette.candle).multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    l.position.y = 0.6;
    l.scale.setScalar(0.8);
    b.add(l);
    boats.push(b);
  }
  updatables.push((_dt, t) => boats.forEach((b, i) => ((b.position.x = ((-10 + i * 9 + t * 0.4 + 16) % 32) - 16), (b.rotation.z = Math.sin(t + i) * 0.05))));

  // ---------------------------------------------------------------- perimeter buildings (street level)
  const perim: [number, number, number, number, number, number, 1 | -1 | 2 | -2][] = [
    [-19, 8, 6, 12, 9, VIOLET, 1],
    [19, 8, 6, 12, 8, Palette.cobalt, -1],
    [-19, -20, 6, 20, 13, INK, 1],
    [19, -24, 6, 12, 15, VIOLET, -1],
    [11, -7, 8, 5, 6, Palette.tealLight, 2],
  ];
  perim.forEach(([x, z, w, dd, h, c, face], i) => {
    statics.add(building({ x, z, w, d: dd, h, wall: c, trim: [CYAN, Palette.mustard, Palette.cream][i % 3], door: Palette.woodDark, face, balcony: true, roof: "flat", seed: 500 + i * 23, windowsLit: 0.7 }));
    world.boxAt(x, h / 2, z, w, h, dd);
  });
  boundary(d, -16.4, -30, -16, 14, 0, 16, true);
  boundary(d, 16, -30, 16.4, 14, 0, 16, true);
  // the north wall stops at the Archive façade, whose roof is part of the hidden route
  boundary(d, -16, -30.4, -6, -30, 0, 16, true);
  boundary(d, 10, -30.4, 16, -30, 0, 16, true);
  boundary(d, -6.4, -36.4, 10.4, -36, 12.4, 4);
  boundary(d, -6.4, -36, -6, -29.4, 12.4, 4);
  boundary(d, 10, -36, 10.4, -29.4, 12.4, 4);

  // ---------------------------------------------------------------- Tier A: the west terrace (top y 4)
  const tierA = building({ x: -12, z: -10, w: 8, d: 12, h: 4, wall: Palette.cobalt, trim: CYAN, door: Palette.woodDark, face: 1, roof: "flat", seed: 61, windowsLit: 0.9 });
  statics.add(tierA);
  world.box([-16, 0, -16], [-8, 4, -4]);
  box(statics, 8, 0.12, 12, plaster(0xb8b0e0), -12, 4.02, -10, { tile: 2, cast: false });
  railing(d, -16, -4, -8, -4, 4, CYAN);
  // letter 2: on the cable housing beside lift 2 (crate → housing)
  crate(statics, -10.6, 4, -11.6, 0.9, 0.2);
  world.boxAt(-10.6, 4.45, -11.6, 0.9, 0.9, 0.9, { noCamera: true });
  box(statics, 1.0, 1.8, 1.0, stoneDark, -9.2, 4.9, -13.5, { tile: 1 });
  world.boxAt(-9.2, 4.9, -13.5, 1.0, 1.8, 1.0, { noCamera: true });
  cyl(statics, 0.06, 0.06, 6, mat(Palette.shadow), -9.2, 8.8, -13.5, 6);
  const letter2 = glowPickup(d, -9.2, 6.3, -13.5, CYAN, () => !st.hasItem("letter_2") && !st.has("letters_delivered"), "letter", false);
  void letter2;

  // ---------------------------------------------------------------- the bell-lifts
  const lift1 = new Lift(d, -6.8, -10, 0, 4, 2.4, CYAN);
  const lift2 = new Lift(d, -6.8, -14, 4, 8, 2.4, VIOLET);
  const lift3 = new Lift(d, 2, -3.8, 0, 8, 2.4, Palette.mustard, true);
  const lifts = [lift1, lift2, lift3];
  for (const l of lifts) l.onArrive = () => ctx.audio.sfxPlay("crank");
  // the W bridge: from lift 2's top to the hub
  box(statics, 5.6, 0.4, 2.0, stone, -2.8, 7.8, -14, { tile: 1 });
  world.box([-5.6, 7.6, -15], [0, 8, -13]);
  railing(d, -5.6, -15.1, 0, -15.1, 8, CYAN);
  railing(d, -5.6, -12.9, 0, -12.9, 8, CYAN);

  // ---------------------------------------------------------------- the hub tower and its turntable bridge
  const hub = new THREE.Group();
  hub.position.set(HUB.x, 0, HUB.z);
  statics.add(hub);
  const hubTower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, HUB.top, 16), stone);
  hubTower.position.y = HUB.top / 2;
  hub.add(hubTower);
  const hubTop = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.2, 24), plaster(Palette.cream));
  hubTop.position.y = HUB.top - 0.05;
  hub.add(hubTop);
  world.box([HUB.x - 2, 0, HUB.z - 2], [HUB.x + 2, HUB.top, HUB.z + 2]);
  // compass rose clue painted on the hub floor
  const rose = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), new THREE.MeshStandardMaterial({ map: compassTexture(), roughness: 0.6, emissive: 0xffffff, emissiveMap: compassTexture(), emissiveIntensity: 0.35, transparent: true }));
  rose.rotation.x = -Math.PI / 2;
  rose.position.set(HUB.x, HUB.top + 0.07, HUB.z);
  scene.add(rose);
  // crank wheel at the hub's centre
  const crankWheel = new THREE.Group();
  crankWheel.position.set(HUB.x - 1.2, HUB.top, HUB.z + 1.2);
  scene.add(crankWheel);
  cyl(crankWheel, 0.08, 0.1, 1.0, mat(Palette.shadow, { metal: 0.6 }), 0, 0.5, 0, 8);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.05, 6, 16), mat(Palette.mustard, { metal: 0.7, rough: 0.3 }));
  wheel.position.y = 1.05;
  wheel.rotation.x = Math.PI / 2;
  crankWheel.add(wheel);
  world.boxAt(HUB.x - 1.2, HUB.top + 0.5, HUB.z + 1.2, 0.3, 1.0, 0.3, { noCamera: true });
  // the arm
  const arm = new THREE.Group();
  arm.position.set(HUB.x, HUB.top, HUB.z);
  scene.add(arm);
  const armDeck = box(arm, 7.4, 0.3, 2.0, mat(Palette.wood, { rough: 0.8 }), 5.3, -0.15, 0, { tile: 1 });
  armDeck.userData.static = false;
  for (const s of [-1, 1]) {
    const r = box(arm, 7.4, 0.08, 0.08, mat(CYAN, { emissive: CYAN, emissiveIntensity: 0.6 }), 5.3, 0.9, s * 0.95);
    r.userData.static = false;
    for (let k = 0; k < 6; k++) {
      const p = box(arm, 0.06, 0.9, 0.06, mat(Palette.shadow), 2.0 + k * 1.3, 0.45, s * 0.95);
      p.userData.static = false;
    }
  }
  const armCols: Record<ArmDir, Collider> = {
    east: world.box([HUB.x + 1.6, HUB.top - 0.3, HUB.z - 1], [HUB.x + 9, HUB.top, HUB.z + 1], { noCamera: true, enabled: false }),
    north: world.box([HUB.x - 1, HUB.top - 0.3, HUB.z - 9], [HUB.x + 1, HUB.top, HUB.z - 1.6], { noCamera: true, enabled: false }),
    south: world.box([HUB.x - 1, HUB.top - 0.3, HUB.z + 1.6], [HUB.x + 1, HUB.top, HUB.z + 10.2], { noCamera: true, enabled: false }),
  };
  // side rails for the arm (only for the current direction)
  const armRails: Record<ArmDir, Collider[]> = {
    east: [world.box([HUB.x + 2, HUB.top, HUB.z - 1.12], [HUB.x + 9, HUB.top + 1.2, HUB.z - 0.95], { noCamera: true, enabled: false }), world.box([HUB.x + 2, HUB.top, HUB.z + 0.95], [HUB.x + 9, HUB.top + 1.2, HUB.z + 1.12], { noCamera: true, enabled: false })],
    north: [world.box([HUB.x - 1.12, HUB.top, HUB.z - 9], [HUB.x - 0.95, HUB.top + 1.2, HUB.z - 2], { noCamera: true, enabled: false }), world.box([HUB.x + 0.95, HUB.top, HUB.z - 9], [HUB.x + 1.12, HUB.top + 1.2, HUB.z - 2], { noCamera: true, enabled: false })],
    south: [world.box([HUB.x - 1.12, HUB.top, HUB.z + 2], [HUB.x - 0.95, HUB.top + 1.2, HUB.z + 9.6], { noCamera: true, enabled: false }), world.box([HUB.x + 0.95, HUB.top, HUB.z + 2], [HUB.x + 1.12, HUB.top + 1.2, HUB.z + 9.6], { noCamera: true, enabled: false })],
  };
  const armDir = (): ArmDir => {
    const v = ARM_DIRS.find((a) => st.has(`arm_${a}`));
    return v ?? "south";
  };
  let armYaw = ARM_YAW[armDir()];
  let armSettled = false;
  const setArm = (dir: ArmDir) => {
    for (const a of ARM_DIRS) st.set(`arm_${a}`, a === dir);
    armSettled = false;
    ctx.audio.sfxPlay("crank");
  };
  updatables.push((dt) => {
    const target = ARM_YAW[armDir()];
    const diff = target - armYaw;
    if (Math.abs(diff) > 0.002) {
      armYaw += Math.sign(diff) * Math.min(Math.abs(diff), dt * 1.4);
      armSettled = false;
    } else if (!armSettled) {
      armYaw = target;
      armSettled = true;
    }
    arm.rotation.y = armYaw;
    for (const a of ARM_DIRS) {
      const on = armSettled && a === armDir();
      armCols[a].enabled = on;
      for (const r of armRails[a]) r.enabled = on;
    }
    wheel.rotation.z = armYaw * 3;
  });

  // ---------------------------------------------------------------- north landing: the Archive terrace and façade
  const terrace = building({ x: 3, z: -26, w: 14, d: 6, h: 8, wall: INK, trim: Palette.mustard, door: Palette.woodDark, face: 2, roof: "flat", seed: 33, windowsLit: 0.6 });
  statics.add(terrace);
  world.box([-4, 0, -29], [10, 8, -23]);
  box(statics, 14, 0.12, 6, plaster(0xc9b48a), 3, 8.02, -26, { tile: 2, cast: false });
  railing(d, -4, -22.9, 0.8, -22.9, 8, Palette.mustard);
  railing(d, 3.2, -22.9, 10, -22.9, 8, Palette.mustard);
  railing(d, -4.1, -29, -4.1, -23, 8, Palette.mustard);
  const facade = new THREE.Group();
  facade.position.set(2, 0, -32.5);
  statics.add(facade);
  box(facade, 16, 12.4, 7, plaster(0xc9b48a), 0, 6.2, 0, { tile: 3 });
  box(facade, 16.6, 0.5, 7.6, plaster(INK), 0, 12.15, 0); // roof slab, flush with the walkable top (12.4)
  for (let i = 0; i < 6; i++) box(facade, 0.9, 11, 0.8, plaster(0xe8dcc0), -6.5 + i * 2.6, 5.5, 3.6, { tile: 1 });
  // the skylight on the roof
  const sky = new THREE.Mesh(new THREE.BoxGeometry(4, 0.08, 3), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x5fe0e8, emissiveIntensity: 0.6, roughness: 0.1, transparent: true, opacity: 0.7 }));
  sky.position.set(2, 12.43, -33);
  scene.add(sky);
  world.box([-6, 0, -36], [10, 12.4, -29]);
  // the chimney route over the archive (hidden): from Chela's roof, chimney by chimney
  // 1.6 m caps with 0.6 m gaps: a walking hop lands safely, a running one sails past.
  // The last chimney is flush with the Archive's roof.
  const chimneys: [number, number, number][] = [
    [12.4, -21.8, 11.0],
    [11.4, -24.0, 11.4],
    [10.4, -26.2, 11.8],
    [9.4, -28.4, 12.4],
  ];
  for (const [x, z, top] of chimneys) {
    box(statics, 1.6, top, 1.6, plaster(0x8a5a4a), x, top / 2, z, { tile: 1 });
    box(statics, 1.75, 0.2, 1.75, plaster(INK), x, top - 0.1, z, { tile: 1 });
    world.box([x - 0.8, 0, z - 0.8], [x + 0.8, top, z + 0.8]);
  }
  const skylightLetter = glowPickup(d, 2, 12.85, -31.2, Palette.candle, () => !st.hasItem("memory_skylight_letter"), "letter");
  void skylightLetter;

  // ---------------------------------------------------------------- east landing: Chela's tower (top 8) and roof (10.4)
  statics.add(building({ x: 13.5, z: -14, w: 5, d: 6, h: 8, wall: Palette.rose, trim: CYAN, door: Palette.woodDark, face: -1, balcony: true, roof: "flat", seed: 71, windowsLit: 0.8 }));
  world.box([11, 0, -17], [16, 8, -11]);
  box(statics, 5, 0.12, 6, plaster(0xe0c0d8), 13.5, 8.02, -14, { tile: 2, cast: false });
  statics.add(building({ x: 13.5, z: -19, w: 5, d: 4, h: 10.4, wall: Palette.pink, trim: Palette.mustard, door: Palette.woodDark, face: 2, roof: "flat", seed: 72, windowsLit: 0.8 }));
  world.box([11, 0, -21], [16, 10.4, -17]);
  box(statics, 5, 0.12, 4, plaster(0xe0c0d8), 13.5, 10.42, -19, { tile: 2, cast: false });
  // stair up the tower roof
  for (let i = 0; i < 8; i++) box(statics, 2.0, 0.3, 0.7, plaster(Palette.cream), 14.6, 8.15 + i * 0.3, -11.9 - i * 0.66, { tile: 1 });
  world.ramp([13.6, 8, -17], [15.6, 10.4, -11.4], "z", -1);
  railing(d, 11, -10.9, 16, -10.9, 8, CYAN);
  const roofLetter = glowPickup(d, 15.3, 10.85, -20.3, CYAN, () => !st.hasItem("letter_3") && !st.has("letters_delivered"), "letter", false);
  void roofLetter;
  // Chela's little rooftop camp: a blanket, a lantern, music sheets
  box(statics, 1.6, 0.05, 1.2, mat(Palette.rose), 12.4, 10.45, -19.4, { cast: false });
  paperLantern(scene, 12, 11.6, -20.4, Palette.mustard, 0.9);
  for (let k = 0; k < 4; k++) box(statics, 0.3, 0.01, 0.4, mat(Palette.cream), 12.0 + k * 0.25, 10.5, -18.9 + (k % 2) * 0.2);

  // ---------------------------------------------------------------- south landing: the quick way down (lift 3)
  railing(d, 0.75, -2.6, 0.75, -5.0, 8, Palette.mustard);
  // letter 1 lies in the canal at the east end
  const letter1 = glowPickup(d, 13.2, -0.15, 0.6, CYAN, () => !st.hasItem("letter_1") && !st.has("letters_delivered"), "letter", false);
  void letter1;

  // ---------------------------------------------------------------- dressing: laundry lines, lanterns, papel, ivy
  const papel = new PapelPicado();
  papel.line(new THREE.Vector3(-16, 5.5, 6), new THREE.Vector3(16, 5.5, 6), 1.2, 0.6, 1);
  papel.line(new THREE.Vector3(-16, 6.5, 10), new THREE.Vector3(16, 6.5, 10), 1.3, 0.6, 4);
  papel.line(new THREE.Vector3(-8, 9.5, -8), new THREE.Vector3(11, 9.5, -12), 1.4, 0.6, 2);
  papel.build();
  scene.add(papel.group);
  updatables.push(papel.update);
  const sl = new StringLights([CYAN, Palette.candleHot, VIOLET, Palette.pink]);
  sl.line(new THREE.Vector3(-8, 8.5, -16), new THREE.Vector3(HUB.x, 10.5, HUB.z), 0.6, 0.7);
  sl.line(new THREE.Vector3(HUB.x, 10.5, HUB.z), new THREE.Vector3(13.5, 12, -19), 0.8, 0.7);
  sl.line(new THREE.Vector3(HUB.x, 10.5, HUB.z), new THREE.Vector3(2, 12.5, -29), 0.8, 0.7);
  sl.line(new THREE.Vector3(-16, 4.2, 2.2), new THREE.Vector3(16, 4.2, 2.2), 1.0, 0.9);
  sl.build(2.2);
  scene.add(sl.group);
  updatables.push(sl.update);
  const laundry = new THREE.Group();
  scene.add(laundry);
  for (let i = 0; i < 9; i++) {
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), mat(FestiveColours[i % 8], { side: THREE.DoubleSide, rough: 0.9 }));
    cloth.position.set(-15 + i * 0.9, 5.6, -3.6);
    laundry.add(cloth);
  }
  updatables.push((_dt, t) => laundry.children.forEach((c, i) => (c.rotation.x = Math.sin(t * 1.6 + i) * 0.25)));
  for (const [x, y, z, c] of [
    [-4, 6, 6, Palette.rose],
    [6, 6.5, 8, CYAN],
    [-12, 7, -10, Palette.mustard],
    [8, 11, -8, VIOLET],
    [-2, 11, -20, Palette.pink],
  ] as [number, number, number, number][]) {
    const l = paperLantern(scene, x, y, z, c, 1.3);
    updatables.push((_dt, t) => (l.position.y = y + Math.sin(t + x) * 0.12));
  }
  const candles = new Candles();
  candles.cluster(-12, 4, -5, 4, 0.4).cluster(HUB.x + 1.2, HUB.top, HUB.z - 1.2, 3, 0.25).cluster(0, 8, -24, 4, 0.4).cluster(6, 8, -24, 4, 0.4).cluster(12.5, 10.4, -18.5, 3, 0.25);
  candles.cluster(-6, 0, 12, 4, 0.4).cluster(6, 0, 12, 4, 0.4);
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  motes(d, new THREE.Box3(new THREE.Vector3(-16, -2, -30), new THREE.Vector3(16, 20, 14)), 120, CYAN, 0.35, 0.25);
  pointLight(d, 0, 3, 6, Palette.candle, 12, 14);
  pointLight(d, -8, 6, -10, CYAN, 12, 14);
  pointLight(d, HUB.x, 10, HUB.z, VIOLET, 16, 16);
  pointLight(d, 2, 10, -26, Palette.candle, 14, 14);
  pointLight(d, 13.5, 12, -18, Palette.rose, 10, 12);
  signpost(d, 3.4, 9.6, [
    ["Mercado", Math.PI / 2, Palette.marigold],
    ["Lifts · Archivo", -2.2, CYAN],
  ]);

  // ---------------------------------------------------------------- the exits
  const triggers: Trigger[] = [
    exitArch(d, { id: "to_market", x: 0, z: 14.4, rotY: 0, colour: Palette.marigold, title: "Mercado de los Ecos", sub: "down the stairway", onEnter: () => ctx.goTo("market", "from_bridges") }),
    exitArch(d, { id: "to_archive", x: 2, z: -28.8, y: 8, rotY: 0, width: 3.0, colour: 0xc9b48a, title: "Archivo del Olvido", sub: "by appointment only", onEnter: () => ctx.goTo("archive", "from_bridges"), enabled: () => st.has("archive_open") }),
  ];
  floor(d, -2.2, 14, 2.2, 16.4, 0, cobble);
  boundary(d, -2.4, 15.6, 2.4, 16.0);
  const archiveDoorBlock = boundary(d, 0.4, -29.2, 3.6, -28.6, 8, 4);
  updatables.push(() => (archiveDoorBlock.enabled = !st.has("archive_open")));

  // ---------------------------------------------------------------- characters
  const anselmo = addNpc(ctx, d, "spirit_stout", { id: "anselmo", name: "Don Anselmo", position: new THREE.Vector3(-4.2, 0, -7.4), yaw: -1.4, base: "Idle" }, { tint: tintCloth(0.62, -0.1) });
  const chelaHere = () => !st.has("chela_returned");
  const chela = addNpc(ctx, d, "chela", { id: "chela", name: "Chela", position: new THREE.Vector3(13.2, 10.4, -18.6), yaw: Math.PI * 0.85, base: "Sad" }, { collide: false });
  chela.char.attach(trumpet(), "hand.R", [0, -0.05, 0.12], [Math.PI / 2, 0, 0], true);
  const chelaCol = world.boxAt(13.2, 11.4, -18.6, 0.7, 2, 0.7, { noCamera: true });
  chela.root.visible = chelaHere();
  chelaCol.enabled = chelaHere();
  const severoOut = () => !st.has("archive_open");
  const severo = addNpc(ctx, d, "severo", { id: "severo", name: "Archivist Severo", position: new THREE.Vector3(2, 8, -27.2), yaw: 0, base: "Idle" }, { collide: false });
  const severoCol = world.boxAt(2, 9, -27.2, 0.7, 2, 0.7, { noCamera: true });
  severo.root.visible = severoOut();
  severoCol.enabled = severoOut();
  const kids = [
    addNpc(ctx, d, "pita", { id: "k1", name: "Spirit", position: new THREE.Vector3(-6, 0, 7), yaw: 0, path: [new THREE.Vector3(-6, 0, 7), new THREE.Vector3(6, 0, 9), new THREE.Vector3(8, 0, 4), new THREE.Vector3(-8, 0, 4)], speed: 1.4 }, { tint: tintCloth(0.3) }),
    addNpc(ctx, d, "spirit_dancer", { id: "k2", name: "Spirit", position: new THREE.Vector3(-12, 4, -6), yaw: 0.4, base: "Sad", facePlayer: false }, { tint: tintCloth(0.7) }),
    addNpc(ctx, d, "spirit_stout", { id: "k3", name: "Spirit", position: new THREE.Vector3(7, 8, -25), yaw: 2.6, base: "Idle" }, { tint: tintCloth(0.15) }),
  ];
  const npcs = [anselmo, chela, severo, ...kids];

  // ---------------------------------------------------------------- interactions
  const up = () => ctx.player.position.y > 6.5;
  const bell = (l: Lift, top: number, label: string, pos: THREE.Vector3, id: string): Interactable => ({
    id,
    position: pos,
    radius: 1.6,
    label,
    marker: 0,
    action: () => {
      const goingUp = l.level === 0;
      if (!l.go(goingUp ? 1 : 0)) return;
      ctx.audio.sfxPlay("lift");
      ctx.hint(goingUp ? "The bell rings and the lift rises to meet you." : "The lift sinks back down.", 2.5);
    },
    enabled: () => !l.moving && Math.abs(ctx.player.position.y - top) < 0.6,
  });
  const lettersHeld = () => ["letter_1", "letter_2", "letter_3"].filter((l) => st.hasItem(l)).length;
  const letter = (id: string) => () => {
    st.addItem(id);
    ctx.hint(lettersHeld() === 3 ? "All three of Pita's letters! She's in the market by the gondola." : `One of Pita's letters (${lettersHeld()}/3).`, 4);
  };
  const interactables: Interactable[] = [
    { ...talkTo(ctx, anselmo, "anselmo", "Talk to the lift operator", 2.2) },
    { ...talkTo(ctx, chela, "chela", "Talk to Chela", 2.3), enabled: chelaHere },
    { ...talkTo(ctx, severo, "severo_door", "Talk to Archivist Severo", 2.5), enabled: severoOut, radius: 2.8 },
    { ...talkTo(ctx, kids[1], "bridges_spirit", "Talk to the spirit", 0), radius: 2.0 },
    // lift bells: on each lift's top landing, calling it up; on the deck at the top, sending it down
    bell(lift1, 4, "Ring the lift bell", new THREE.Vector3(-8.5, 4, -10), "bell1_top"),
    bell(lift2, 8, "Ring the lift bell", new THREE.Vector3(-5.2, 8, -14), "bell2_top"),
    bell(lift3, 8, "Ring the quick-way-down bell", new THREE.Vector3(2, 8, -5.4), "bell3_top"),
    {
      id: "crank",
      position: new THREE.Vector3(HUB.x - 1.2, HUB.top, HUB.z + 1.2),
      radius: 1.6,
      label: () => `Turn the bridge crank (now: ${armDir()})`,
      action: () => {
        const i = ARM_DIRS.indexOf(armDir());
        setArm(ARM_DIRS[(i + 1) % ARM_DIRS.length]);
        ctx.hint(`The bridge swings to the ${ARM_DIRS[(i + 1) % ARM_DIRS.length]}.`, 2.5);
      },
      marker: 1.6,
      enabled: up,
    },
    { id: "rose", position: new THREE.Vector3(HUB.x + 0.6, HUB.top, HUB.z - 0.6), radius: 1.4, label: "Read the compass rose", action: () => ctx.talk("compass_rose"), marker: 0, enabled: up },
    {
      id: "call_north",
      position: new THREE.Vector3(2, 8, -23.6),
      radius: 1.6,
      label: "Pull the rope to call the bridge",
      action: () => setArm("north"),
      marker: 0,
      enabled: () => up() && armDir() !== "north" && ctx.player.position.z < -22.5,
    },
    {
      id: "call_east",
      position: new THREE.Vector3(11.8, 8, -14),
      radius: 1.6,
      label: "Pull the rope to call the bridge",
      action: () => setArm("east"),
      marker: 0,
      enabled: () => up() && armDir() !== "east" && ctx.player.position.x > 11,
    },
    {
      id: "call_south",
      position: new THREE.Vector3(2, 8, -3.8),
      radius: 1.4,
      label: "Pull the rope to call the bridge",
      action: () => setArm("south"),
      marker: 0,
      enabled: () => up() && armDir() !== "south" && ctx.player.position.z > -5.2,
    },
    { id: "letter_1", position: new THREE.Vector3(13.2, -0.6, 0.6), radius: 1.5, label: "Fish the letter out of the canal", action: letter("letter_1"), marker: 0, enabled: () => !st.hasItem("letter_1") && !st.has("letters_delivered") },
    { id: "letter_2", position: new THREE.Vector3(-9.2, 6.3, -13.5), radius: 1.4, label: "Take the letter caught on the cable", action: letter("letter_2"), marker: 0, enabled: () => !st.hasItem("letter_2") && !st.has("letters_delivered") },
    { id: "letter_3", position: new THREE.Vector3(15.3, 10.4, -20.3), radius: 1.5, label: "Pick up the letter on the roof", action: letter("letter_3"), marker: 0, enabled: () => !st.hasItem("letter_3") && !st.has("letters_delivered") },
    { id: "skylight", position: new THREE.Vector3(2, 12.4, -31.2), radius: 1.6, label: "Look under the loose roof tile", action: () => ctx.talk("skylight_letter"), marker: 0, enabled: () => !st.hasItem("memory_skylight_letter") },
  ];

  // every lift answers the Lift Call (up) and the same notes played downward
  const liftTargets: MusicTarget[] = [];
  lifts.forEach((l, i) => {
    const pos = new THREE.Vector3(l.x, (l.low + l.high) / 2, l.z);
    const range = (l.high - l.low) / 2 + 1.2;
    liftTargets.push({
      id: `lift${i + 1}_up`,
      position: pos,
      radius: 3.2,
      heightRange: range,
      melody: "lift_call",
      repeatable: true,
      solved: () => false,
      onSolved: () => {
        if (l.go(1)) ctx.audio.sfxPlay("lift");
        else ctx.hint("The lift is already at the top.", 2);
      },
    });
    liftTargets.push({
      id: `lift${i + 1}_down`,
      position: pos,
      radius: 3.2,
      heightRange: range,
      melody: "lift_down",
      repeatable: true,
      solved: () => false,
      onSolved: () => {
        if (l.go(0)) ctx.audio.sfxPlay("lift");
        else ctx.hint("The lift is already at the bottom.", 2);
      },
    });
  });
  const musicTargets: MusicTarget[] = [...liftTargets];

  const hooks: Record<string, () => void> = {
    "chela:mute": () => chela.char.playOnce("Talk", "Sad", 1),
    "severo:open": () => {
      severo.char.playOnce("Wave", "Idle", 1);
      ctx.audio.sfxPlay("open");
      ctx.cinematic(new THREE.Vector3(2, 10, -29), 2.6, () => {
        severo.root.visible = false;
        severoCol.enabled = false;
        ctx.hint("The Archive's great door stands open.", 4);
      });
    },
  };

  batchStatic(statics);

  return {
    id: "bridges",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      from_market: { pos: new THREE.Vector3(0, 0, 9.6), yaw: Math.PI },
      from_archive: { pos: new THREE.Vector3(2, 8, -26), yaw: 0 },
    },
    env: { track: "bridges", camera: "exterior", killY: -6, bloom: 0.9, exposure: 1.1 },
    updatables,
    hooks,
    hints: () => {
      if (!st.knows("lift_call")) return ["Talk to Don Anselmo, the lift operator by the first lift on the west side. He'll teach you the Lift Call.", "Lifts climb when they hear 1 · 3 · 5 and sink for 5 · 3 · 1."];
      const p = ctx.player.position;
      if (p.y < 3) return ["Stand on the first lift's wooden deck (west side, behind the canal), raise your guitarrita and play the Lift Call: 1 · 3 · 5.", "If a lift is at the top, play 5 · 3 · 1 near it to bring it down first."];
      if (p.y < 7) return ["From the west terrace, walk north to the second lift and play the Lift Call on its deck.", "One of Pita's letters is caught on the cable housing up here: climb the crate, then the stone housing."];
      const out: string[] = [];
      if (armDir() === "south") out.push("The turntable bridge is pointing south — the quick way down. Turn the crank on the hub tower to swing it: north for the Archive, east for the trumpeter's tower.");
      if (!st.has("met_chela") && chelaHere()) out.push("Chela is on the highest roof to the east. Point the bridge east, cross, and climb the stair on the tower.");
      if (!st.has("archive_open")) out.push("The Archive terrace is to the north: point the bridge north.");
      out.push("From Chela's roof, the chimneys to the south-west make a path over the Archive itself. Someone left something on its roof.", "Walk (don't run) and hop from chimney to chimney: the tops are small, and a running jump sails past them.");
      return out;
    },
    onEnter: () => {
      if (!st.has("visited_bridges")) {
        st.set("visited_bridges");
        ctx.chapterCard("Barrio de los Puentes", "The layered city", "Every bridge here was built by someone missing someone across the way.");
      }
    },
    dispose: () => {
      d.offs.forEach((f) => f());
      disposeScene(scene);
    },
  };
}

function compassTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.translate(256, 256);
  g.fillStyle = "rgba(20,16,50,0.85)";
  g.beginPath();
  g.arc(0, 0, 250, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#5fe0e8";
  g.lineWidth = 6;
  g.stroke();
  const labels: [string, number, string][] = [
    ["ARCHIVO", -Math.PI / 2, "#c9b48a"],
    ["LA TROMPETA", 0, "#f06292"],
    ["BAJADA", Math.PI / 2, "#f2b134"],
    ["ASCENSORES", Math.PI, "#5fe0e8"],
  ];
  for (const [t, a, col] of labels) {
    g.save();
    g.rotate(a);
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(230, 0);
    g.lineTo(120, -26);
    g.lineTo(120, 26);
    g.fill();
    g.restore();
    g.save();
    g.fillStyle = col;
    g.font = "bold 30px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(t, Math.cos(a) * 165, Math.sin(a) * 165 + (Math.abs(Math.sin(a)) > 0.5 ? 0 : -40));
    g.restore();
  }
  g.fillStyle = "#ffc75a";
  g.beginPath();
  g.arc(0, 0, 30, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

