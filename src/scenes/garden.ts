import * as THREE from "three";
import { Palette } from "../config/palette";
import { Candles, Marigolds, PetalDrift, bench } from "../engine/decor";
import { batchStatic, box, cyl, glow, mat, plaster, sphere } from "../engine/kit";
import { glowTexture, signTexture } from "../engine/textures";
import { addNpc, boundary, district, exitArch, floor, glowPickup, motes, pointLight, talkTo, tintCloth } from "./cityKit";
import type { GameContext, GameScene, Interactable, MusicTarget, Trigger } from "./types";
import { disposeScene } from "./types";

const JADE = 0x2f7a5e;
const SILVER = 0xc8d6e0;
const MOON = 0x6f8fd0;
const WHITE = 0xf4f6ff;

export const OFFERINGS = ["offering_comb", "offering_ring", "offering_candle", "offering_shoes"] as const;

/** Lily pads across the pond: [x, z, radius]. Centres ~2.2 m apart, so each crossing is a short jump. */
export const LILY_PADS: [number, number, number][] = [
  [6.2, -5.6, 0.85],
  [7.6, -7.6, 0.8],
  [6.8, -9.8, 0.8],
  [8.4, -11.6, 0.85],
  [10.2, -12.9, 0.8],
  [9.6, -14.6, 0.85],
];
const STONES: [number, number][] = [
  [10.7, -10.3],
  [11.6, -8.9],
];

/**
 * Jardín de las Ofrendas — a quiet, moonlit memory garden of jade hedges,
 * silver paths and glowing white offerings. Rosalba the gardener is fading
 * because she can no longer remember her own wedding day; the four offerings
 * that hold it are scattered across the garden.
 */
export function buildGarden(ctx: GameContext): GameScene {
  const st = ctx.state;
  const d = district({
    sky: { top: 0x050b1e, mid: 0x112a4a, horizon: 0x2f6f8a, glow: 0x9ff5c8, stars: 0xeaf4ff },
    fog: 0x10263a,
    fogDensity: 0.02,
    hemi: [0x9fc8ff, 0x10301f, 1.0],
    key: { colour: 0xcfe0ff, intensity: 1.1, pos: [-14, 30, 10], extent: 24 },
    moon: new THREE.Vector3(-60, 150, -260),
  });
  const { scene, world, statics, updatables } = d;
  const restored = () => st.has("rosalba_restored");

  // ---------------------------------------------------------------- ground: lawn, silver paths, hedges
  const lawn = mat(JADE, { rough: 1 });
  floor(d, -16, -4, 16, 14, 0, lawn, 0.4, 4);
  floor(d, -16, -18, 3, -4, 0, lawn, 0.4, 4);
  floor(d, 14, -18, 16, -4, 0, lawn, 0.4, 4);
  floor(d, 3, -18, 14, -15, 0, lawn, 0.4, 4); // the far bank
  const path = plaster(SILVER);
  box(statics, 2.0, 0.03, 18, path, 0, 0.015, 4.5, { cast: false });
  box(statics, 22, 0.03, 1.8, path, -1, 0.016, 1.0, { cast: false });
  box(statics, 1.6, 0.03, 9, path, -10, 0.017, -4.5, { cast: false });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    box(statics, 1.0, 0.03, 0.6, path, Math.cos(a) * 3.2, 0.018, -2 + Math.sin(a) * 3.2, { cast: false, rotY: -a });
  }
  // hedges: the garden's walls, trimmed into arches of jade
  const hedge = mat(0x1f5a44, { rough: 1 });
  const hedgeWall = (x0: number, z0: number, x1: number, z1: number, h = 2.6) => {
    const w = Math.max(0.8, Math.abs(x1 - x0));
    const dd = Math.max(0.8, Math.abs(z1 - z0));
    box(statics, w, h, dd, hedge, (x0 + x1) / 2, h / 2, (z0 + z1) / 2, { tile: 1.5 });
    world.box([Math.min(x0, x1) - (w === 0.8 ? 0.4 : 0), 0, Math.min(z0, z1) - (dd === 0.8 ? 0.4 : 0)], [Math.max(x0, x1) + (w === 0.8 ? 0.4 : 0), h, Math.max(z0, z1) + (dd === 0.8 ? 0.4 : 0)], { noCamera: true });
  };
  hedgeWall(-16.4, -18.4, -16.4, 14.4, 3.2);
  hedgeWall(16.4, -18.4, 16.4, 14.4, 3.2);
  hedgeWall(-16.4, -18.4, 16.4, -18.4, 3.2);
  hedgeWall(-16.4, 14.4, -2.2, 14.4, 3.2);
  hedgeWall(2.2, 14.4, 16.4, 14.4, 3.2);
  hedgeWall(2.6, -18, 2.6, -14.2, 1.6); // the far bank is reached only across the pond
  hedgeWall(14.4, -18, 14.4, -14.2, 1.6);
  // decorative topiary spheres on the hedge line
  for (let x = -14; x <= 14; x += 4) sphere(statics, 0.6, hedge, x, 3.6, -18.4);

  // ---------------------------------------------------------------- the pond, lily pads and the island
  const pond = new THREE.Group();
  statics.add(pond);
  box(pond, 11, 0.2, 11, mat(0x0b1c30, { rough: 0.2 }), 8.5, -1.3, -9.5, { cast: false });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), new THREE.MeshStandardMaterial({ color: 0x1b4a6a, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.85, emissive: 0x0b2a4a, emissiveIntensity: 0.4 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(8.5, -0.25, -9.5);
  water.receiveShadow = true;
  scene.add(water);
  // stone kerb (decoration only — the water is lower than the lawn)
  for (const [x, z, w, dd] of [
    [8.5, -3.9, 11.4, 0.3],
    [2.9, -9.5, 0.3, 11],
    [14.1, -9.5, 0.3, 11],
  ] as [number, number, number, number][])
    box(statics, w, 0.25, dd, plaster(SILVER), x, 0.12, z, { tile: 1 });
  const padM = mat(0x3f9a5a, { rough: 0.7 });
  const pads: THREE.Mesh[] = [];
  for (const [x, z, r] of LILY_PADS) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 18, 1, false, 0.3, Math.PI * 2 - 0.5), padM);
    p.position.set(x, 0.04, z);
    p.castShadow = true;
    p.receiveShadow = true;
    scene.add(p);
    pads.push(p);
    world.box([x - r * 0.9, -0.4, z - r * 0.9], [x + r * 0.9, 0.1, z + r * 0.9], { noCamera: true }); // a square just inside the round pad
    sphere(scene, 0.12, glow(WHITE, 1.6), x + r * 0.4, 0.18, z - r * 0.3);
  }
  updatables.push((_dt, t) => pads.forEach((p, i) => (p.position.y = 0.04 + Math.sin(t * 1.5 + i) * 0.025)));
  // the island (optional) and the hidden stepping stones that lead to it
  const island = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.5, 18), lawn);
  island.position.set(12.2, -0.15, -7.4);
  statics.add(island);
  world.box([11.1, -0.5, -8.5], [13.3, 0.1, -6.3]);
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x3a4a5a, roughness: 0.6, emissive: 0x9ff5c8, emissiveIntensity: 0 });
  for (const [x, z] of STONES) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.2, 10), stoneMat);
    s.position.set(x, -0.04, z);
    scene.add(s);
    world.box([x - 0.42, -0.4, z - 0.42], [x + 0.42, 0.06, z + 0.42], { noCamera: true });
  }
  updatables.push((dt) => {
    const p = ctx.player.position;
    const near = STONES.some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 4);
    stoneMat.emissiveIntensity = THREE.MathUtils.damp(stoneMat.emissiveIntensity, near ? 0.9 : 0.05, 3, dt);
  });
  const veil = glowPickup(d, 12.2, 0.6, -7.4, WHITE, () => !st.hasItem("offering_veil") && !restored(), "card");
  void veil;
  // floating candles on the water
  const floatC = new Candles();
  for (let i = 0; i < 12; i++) floatC.add(4 + Math.random() * 9, -0.2, -14.5 + Math.random() * 9.5, 0.12, 0.05);
  floatC.build();
  scene.add(floatC.group);
  updatables.push(floatC.update);

  // ---------------------------------------------------------------- the weeping willow (west)
  const willow = new THREE.Group();
  willow.position.set(-11, 0, -8.5);
  scene.add(willow);
  cyl(willow, 0.35, 0.6, 4.2, mat(0x4a3a3a, { rough: 1 }), 0, 2.1, 0, 10);
  world.boxAt(-11, 2, -8.5, 1.0, 4, 1.0);
  const strandM = mat(0x8fd8b0, { emissive: 0x3f9a7a, emissiveIntensity: 0.5, rough: 0.9 });
  const strands: THREE.Mesh[] = [];
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const r = 1.4 + (i % 4) * 0.55;
    const len = 2.4 + (i % 5) * 0.4;
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, len, 4), strandM);
    s.position.set(Math.cos(a) * r, 4.4 - len / 2, Math.sin(a) * r);
    willow.add(s);
    strands.push(s);
  }
  sphere(willow, 2.6, mat(0x2f6a4a, { rough: 1 }), 0, 4.6, 0, 1, 0.45, 1);
  updatables.push((_dt, t) => strands.forEach((s, i) => (s.rotation.z = Math.sin(t * 0.8 + i * 0.5) * 0.05)));
  glowPickup(d, -10.6, 0.45, -7.0, WHITE, () => !st.hasItem("offering_comb") && !restored(), "card");

  // ---------------------------------------------------------------- the chapel niche (south-west)
  const chapel = new THREE.Group();
  chapel.position.set(-14.6, 0, 7.5);
  chapel.rotation.y = Math.PI / 2;
  statics.add(chapel);
  box(chapel, 4.2, 4.2, 1.2, plaster(SILVER), 0, 2.1, 0, { tile: 2 });
  box(chapel, 1.4, 2.0, 0.5, mat(0x1a2a44), 0, 1.6, 0.4);
  const archTop = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.12, 6, 16, Math.PI), plaster(Palette.cream));
  archTop.position.set(0, 2.6, 0.62);
  chapel.add(archTop);
  box(chapel, 1.6, 0.15, 0.7, plaster(Palette.cream), 0, 0.62, 0.55);
  world.boxAt(-14.6, 2.1, 7.5, 1.2, 4.2, 4.2);
  const nicheCandle = new THREE.Group();
  nicheCandle.position.set(-13.9, 0.7, 7.5);
  scene.add(nicheCandle);
  cyl(nicheCandle, 0.07, 0.08, 0.55, mat(WHITE, { rough: 0.6 }), 0, 0.28, 0, 10);
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(Palette.candle).multiplyScalar(2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.position.y = 0.68;
  flame.scale.setScalar(0.6);
  nicheCandle.add(flame);
  const nicheLight = pointLight(d, -13.6, 1.6, 7.5, Palette.candle, 0, 6);
  updatables.push((_dt, t) => {
    const lit = st.has("niche_lit");
    flame.visible = lit && !st.hasItem("offering_candle") && !restored();
    nicheCandle.visible = !st.hasItem("offering_candle") && !restored();
    nicheLight.intensity = lit ? 6 + Math.sin(t * 9) * 0.6 : 0;
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshStandardMaterial({ map: signTexture(["3 · 2 · 1 · 2 · 3", "for the bride"], 0x1a2a44, SILVER, 256, 128), roughness: 0.7, emissive: 0xffffff, emissiveMap: signTexture(["3 · 2 · 1 · 2 · 3", "for the bride"], 0x1a2a44, SILVER, 256, 128), emissiveIntensity: 0.4 }));
  plaque.position.set(-13.95, 3.1, 7.5);
  plaque.rotation.y = Math.PI / 2;
  scene.add(plaque);

  // ---------------------------------------------------------------- the gazebo (east) and its trellis climb
  const gz = { x: 10, z: 6 };
  const gaz = new THREE.Group();
  gaz.position.set(gz.x, 0, gz.z);
  statics.add(gaz);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.7, 0.22, 8), plaster(SILVER));
  deck.position.y = 0.11;
  gaz.add(deck);
  world.box([gz.x - 2.3, 0, gz.z - 2.3], [gz.x + 2.3, 0.22, gz.z + 2.3]);
  const postM = plaster(WHITE);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * 2.35;
    const pz = Math.sin(a) * 2.35;
    cyl(gaz, 0.1, 0.1, 2.9, postM, px, 1.6, pz, 8);
    world.boxAt(gz.x + px, 1.6, gz.z + pz, 0.26, 3.0, 0.26, { noCamera: true });
  }
  const roofDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 0.25, 8), plaster(Palette.cream));
  roofDeck.position.y = 3.1;
  gaz.add(roofDeck);
  const roofFlowers = new Marigolds();
  roofFlowers.arc(new THREE.Vector3(0, 3.3, 0), 2.5, 0, Math.PI * 2, 40, "x", 1.3);
  for (let i = 0; i < 40; i++) roofFlowers.add(Math.cos(i) * 2.5, 3.3, Math.sin(i) * 2.5, 1.2, WHITE);
  roofFlowers.build(1.0);
  gaz.add(roofFlowers.group);
  world.box([gz.x - 2.0, 2.95, gz.z - 2.0], [gz.x + 2.0, 3.22, gz.z + 2.0]);
  // the climb: planter → planter → trellis ledge → roof (east side)
  const planter = (x: number, z: number, top: number, w: number, dd: number) => {
    box(statics, w, top, dd, plaster(Palette.stoneDark), x, top / 2, z, { tile: 1 });
    const f = new Marigolds();
    f.heap(x, top + 0.02, z, w * 0.8, dd * 0.8, 10, 0.1);
    for (let i = 0; i < 6; i++) f.add(x + (Math.random() - 0.5) * w * 0.7, top + 0.05, z + (Math.random() - 0.5) * dd * 0.7, 1, WHITE);
    f.build(0.9);
    scene.add(f.group);
    world.box([x - w / 2, 0, z - dd / 2], [x + w / 2, top, z + dd / 2], { noCamera: true });
  };
  planter(13.4, 9.6, 0.8, 1.2, 1.2);
  planter(13.9, 8.1, 1.6, 1.0, 1.0);
  // trellis ledge: a painted lattice with a little shelf on top
  const trellis = new THREE.Group();
  trellis.position.set(12.9, 0, 6.2);
  statics.add(trellis);
  for (let k = 0; k < 5; k++) box(trellis, 0.05, 2.4, 0.05, mat(WHITE), 0.35, 1.2, -0.6 + k * 0.3);
  for (let k = 0; k < 7; k++) box(trellis, 0.05, 0.05, 1.3, mat(WHITE), 0.35, 0.3 + k * 0.33, 0);
  box(trellis, 1.0, 0.14, 1.4, plaster(Palette.cream), 0, 2.33, 0);
  world.box([12.4, 2.1, 5.5], [13.4, 2.4, 6.9], { noCamera: true });
  world.box([13.15, 0, 5.5], [13.35, 2.1, 6.9], { noCamera: true });
  glowPickup(d, gz.x, 3.75, gz.z, WHITE, () => !st.hasItem("offering_shoes") && !restored(), "card");
  bench(statics, gz.x, gz.z - 1.2, 0, 1.6);

  // ---------------------------------------------------------------- the memory loom and Rosalba's beds (centre)
  const loom = new THREE.Group();
  loom.position.set(-3.6, 0, -3.8);
  loom.rotation.y = 0.6;
  scene.add(loom);
  const wood = mat(Palette.wood, { rough: 0.8 });
  for (const s of [-1, 1]) {
    box(loom, 0.16, 2.2, 0.16, wood, s * 1.0, 1.1, 0);
    box(loom, 0.16, 0.16, 1.0, wood, s * 1.0, 0.1, 0);
  }
  box(loom, 2.2, 0.14, 0.14, wood, 0, 2.15, 0);
  box(loom, 2.2, 0.14, 0.14, wood, 0, 0.6, 0);
  const threads: THREE.Mesh[] = [];
  for (let k = 0; k < 14; k++) {
    const th = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.5, 0.02), glow(k % 2 ? WHITE : 0x9ff5c8, 0.6));
    th.position.set(-0.85 + k * 0.13, 1.38, 0);
    loom.add(th);
    threads.push(th);
  }
  world.boxAt(-3.6, 1.1, -3.8, 1.8, 2.2, 1.6, { noCamera: true });
  updatables.push((_dt, t) => {
    const full = OFFERINGS.every((o) => st.hasItem(o)) || restored();
    threads.forEach((th, i) => {
      const m = th.material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = full ? 1.6 + Math.sin(t * 3 + i) * 0.6 : 0.4;
    });
  });
  const beds = new Marigolds();
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    const r = 2.0 + Math.random() * 0.4;
    beds.add(Math.cos(a) * r, 0.1, -2 + Math.sin(a) * r, 1.1, i % 3 ? WHITE : Palette.marigold);
  }
  beds.build(1.0);
  scene.add(beds.group);

  // ---------------------------------------------------------------- rows of small ofrendas (environmental storytelling)
  const ofrendaCards: Interactable[] = [];
  const cards = [
    ["For Abuelo Ruy, who whistled at birds until they answered.", -6, 9],
    ["For Tía Mercedes. We still use your recipe. We still burn the first batch.", -2.5, -10],
    ["For Joaquín, from R. — wait for me at the gate.", -13.5, -1.5],
  ] as [string, number, number][];
  const oCandles = new Candles();
  for (const [text, x, z] of cards) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    statics.add(g);
    box(g, 1.6, 0.5, 0.8, plaster(SILVER), 0, 0.25, 0, { tile: 1 });
    box(g, 1.1, 0.4, 0.6, plaster(MOON), 0, 0.7, -0.05, { tile: 1 });
    oCandles.cluster(x, 0.5, z + 0.2, 4, 0.5);
    world.boxAt(x, 0.45, z, 1.6, 0.9, 0.8, { noCamera: true });
    const id = `ofrenda_${ofrendaCards.length}`;
    ofrendaCards.push({ id, position: new THREE.Vector3(x, 0, z + 0.9), radius: 1.6, label: "Read the offering card", action: () => ctx.event(`say:${text}`), marker: 0 });
  }
  for (let i = 0; i < 30; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 6 + Math.random() * 6;
    const x = Math.cos(a) * r - 2;
    const z = Math.sin(a) * r + 2;
    if (x > 2.5 && z < -3.5) continue; // not in the pond
    oCandles.add(x, 0, z, 0.15 + Math.random() * 0.15);
  }
  oCandles.build();
  scene.add(oCandles.group);
  updatables.push(oCandles.update);

  // ---------------------------------------------------------------- light and air
  pointLight(d, 0, 3.5, -2, 0x9ff5c8, 12, 14);
  pointLight(d, 8.5, 2.5, -9.5, MOON, 14, 14);
  pointLight(d, -11, 3, -8, 0x9ff5c8, 9, 10);
  pointLight(d, 10, 2.5, 6, WHITE, 8, 10);
  pointLight(d, 0, 3, 11, Palette.candle, 7, 10);
  motes(d, new THREE.Box3(new THREE.Vector3(-15, 0.3, -17), new THREE.Vector3(15, 4, 13)), 140, 0xc8ffb0, 0.25, 0.15);
  const petals = new PetalDrift(120, new THREE.Box3(new THREE.Vector3(-16, 0.2, -18), new THREE.Vector3(16, 7, 14)), 0.15, new THREE.Vector3(0.1, -0.15, 0.05));
  (petals.points.material as THREE.PointsMaterial).color.set(WHITE).multiplyScalar(1.4);
  scene.add(petals.points);
  updatables.push(petals.update);

  // ---------------------------------------------------------------- exit
  const triggers: Trigger[] = [
    exitArch(d, { id: "to_market", x: 0, z: 14.4, rotY: 0, colour: Palette.marigold, title: "Mercado de los Ecos", sub: "back to the market", onEnter: () => ctx.goTo("market", "from_garden") }),
  ];
  floor(d, -2.2, 14, 2.2, 16.5, 0, lawn);
  boundary(d, -2.4, 15.6, 2.4, 16.0);

  // ---------------------------------------------------------------- characters
  const rosalba = addNpc(ctx, d, "rosalba", { id: "rosalba", name: "Rosalba", position: new THREE.Vector3(0, 0, -2), yaw: 0.2, base: restored() ? "Dance" : "Sad" });
  const joaquinPos = restored() ? new THREE.Vector3(1.0, 0, -0.9) : new THREE.Vector3(-3.2, 0, 11.6);
  const joaquin = addNpc(ctx, d, "spirit_stout", { id: "joaquin", name: "Joaquín", position: joaquinPos, yaw: restored() ? -2.2 : Math.PI, base: restored() ? "Dance" : "Sad" }, { tint: tintCloth(0.58, -0.05), collide: false });
  const tenders = [
    addNpc(ctx, d, "spirit_dancer", { id: "t1", name: "Spirit", position: new THREE.Vector3(-6.2, 0, 8.2), yaw: Math.PI, base: "Sad", facePlayer: false }, { tint: tintCloth(0.45, 0.1) }),
    addNpc(ctx, d, "spirit_dancer", { id: "t2", name: "Spirit", position: new THREE.Vector3(-8, 0, 2), yaw: 0, path: [new THREE.Vector3(-8, 0, 2), new THREE.Vector3(-4, 0, -6), new THREE.Vector3(-12, 0, -2), new THREE.Vector3(-6, 0, 6)], speed: 0.6 }, { tint: tintCloth(0.5, 0.15) }),
  ];
  const npcs = [rosalba, joaquin, ...tenders];

  const offeringsHeld = () => OFFERINGS.filter((o) => st.hasItem(o)).length;
  const take = (id: string, label: string) => () => {
    st.addItem(id);
    const n = offeringsHeld();
    if (OFFERINGS.includes(id as (typeof OFFERINGS)[number])) ctx.hint(n === 4 ? "All four offerings. Take them to the memory loom beside Rosalba." : `${label} (${n}/4)`, 4);
    else ctx.hint("Something extra for the loom — Rosalba will remember a little more.", 4);
  };
  const interactables: Interactable[] = [
    talkTo(ctx, rosalba, "rosalba", "Talk to Rosalba", 2.2),
    { ...talkTo(ctx, joaquin, "joaquin", "Talk to the waiting spirit", 2.1), radius: 2.0 },
    ...ofrendaCards,
    { id: "comb", position: new THREE.Vector3(-10.6, 0, -7.0), radius: 1.5, label: "Pick up the glowing comb", action: take("offering_comb", "The comb"), marker: 0, enabled: () => !st.hasItem("offering_comb") && !restored() },
    { id: "ring", position: new THREE.Vector3(9.2, 0, -16.6), radius: 1.5, label: "Pick up the woven ring", action: take("offering_ring", "The ring"), marker: 0, enabled: () => !st.hasItem("offering_ring") && !restored() },
    { id: "shoes", position: new THREE.Vector3(gz.x, 3.2, gz.z), radius: 1.8, label: "Pick up the dancing shoes", action: take("offering_shoes", "The shoes"), marker: 0, enabled: () => !st.hasItem("offering_shoes") && !restored() },
    { id: "candle", position: new THREE.Vector3(-13.6, 0, 7.5), radius: 1.8, label: () => (st.has("niche_lit") ? "Take the wedding candle" : "Look at the unlit candle in the niche"), action: () => (st.has("niche_lit") ? take("offering_candle", "The candle")() : ctx.talk("niche")), marker: 0, enabled: () => !st.hasItem("offering_candle") && !restored() },
    { id: "veil", position: new THREE.Vector3(12.2, 0.1, -7.4), radius: 1.4, label: "Pick up the lace veil", action: take("offering_veil", ""), marker: 0, enabled: () => !st.hasItem("offering_veil") && !restored() },
    { id: "loom", position: new THREE.Vector3(-2.7, 0, -2.6), radius: 2.0, label: () => (offeringsHeld() === 4 ? "Weave the offerings at the memory loom" : "Look at the memory loom"), action: () => (offeringsHeld() === 4 && st.has("met_rosalba") ? ctx.event("arrange:rosalba") : ctx.talk("loom")), marker: 2.4, enabled: () => !restored() },
  ];
  // the ring lies on the far bank
  glowPickup(d, 9.2, 0.45, -16.6, WHITE, () => !st.hasItem("offering_ring") && !restored(), "orb");

  const musicTargets: MusicTarget[] = [
    {
      id: "niche",
      position: new THREE.Vector3(-13.6, 0, 7.5),
      radius: 4.0,
      melody: "music_box_phrase",
      solved: () => st.has("niche_lit") || st.hasItem("offering_candle") || restored(),
      onSolved: () => {
        st.set("niche_lit");
        ctx.audio.sfxPlay("magic");
        ctx.cinematic(new THREE.Vector3(-13.9, 1.4, 7.5), 2.0, () => ctx.hint("The candle in the niche lit itself. Take it.", 4));
      },
    },
  ];

  const hooks: Record<string, () => void> = {
    "rosalba:restored": () => {
      rosalba.setBase("Dance");
      joaquin.position.set(1.0, 0, -0.9);
      joaquin.setBase("Dance");
      ctx.audio.variation = Math.max(ctx.audio.variation, 3);
      ctx.cinematic(rosalba.headPosition, 3.2, () => {
        ctx.celebrate();
        ctx.talk("rosalba", rosalba);
      });
    },
  };

  batchStatic(statics);

  return {
    id: "garden",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      from_market: { pos: new THREE.Vector3(0, 0, 9.4), yaw: Math.PI },
    },
    env: { track: "garden", camera: "exterior", killY: -0.9, bloom: 0.72, exposure: 1.08 },
    updatables,
    hooks,
    hints: () => {
      if (!st.has("met_rosalba")) return ["Rosalba is the gardener in the wide flowered hat, in the middle of the garden."];
      if (restored()) return st.knows("var_garden") ? [] : ["Talk to Rosalba — she wants to teach you the waltz."];
      const out: string[] = [];
      if (!st.hasItem("offering_comb")) out.push("The comb glows under the weeping willow on the west side. Walk in under the hanging strands.");
      if (!st.hasItem("offering_ring")) out.push("The ring is on the far bank of the pond. Jump from lily pad to lily pad — if you slip, you'll be put back on the last pad.", "Run (Shift) before each jump to clear the gaps between pads.");
      if (!st.hasItem("offering_candle")) out.push("The chapel niche in the south-west has a plaque: 3 · 2 · 1 · 2 · 3. That's Celestina's Phrase — play it at the niche.");
      if (!st.hasItem("offering_shoes")) out.push("The shoes are on the gazebo roof. Climb the flower planters on its east side, then the trellis shelf, then jump to the roof.");
      if (!out.length) out.push("You have all four offerings. Use the memory loom beside Rosalba.");
      return out;
    },
    onEnter: () => {
      if (!st.has("visited_garden")) {
        st.set("visited_garden");
        ctx.chapterCard("Chapter VI", "Jardín de las Ofrendas", "What we leave for the dead, the dead keep for us.");
      }
    },
    dispose: () => {
      d.offs.forEach((f) => f());
      disposeScene(scene);
    },
  };
}
