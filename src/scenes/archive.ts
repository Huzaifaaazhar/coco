import * as THREE from "three";
import { Palette } from "../config/palette";
import { Candles, paperLantern } from "../engine/decor";
import { batchStatic, box, cyl, mat, plaster } from "../engine/kit";
import { glowTexture, signTexture } from "../engine/textures";
import { addNpc, boundary, district, exitArch, floor, motes, pointLight, talkTo, tintCloth } from "./cityKit";
import type { GameContext, GameScene, Interactable, MusicTarget } from "./types";
import { disposeScene } from "./types";

const SEPIA = 0xc9b48a;
const INK = 0x1c2448;
const PAGE = 0xf3e6c4;

/** The three lecterns: each wants one of the variations the city taught Nico. */
export const LECTERNS = [
  { flag: "lectern_1", melody: "var_luthier", x: -5, colour: 0xd99a4e, who: "the luthier" },
  { flag: "lectern_2", melody: "var_trumpet", x: 0, colour: 0xf06292, who: "the trumpeter" },
  { flag: "lectern_3", melody: "var_garden", x: 5, colour: 0x8fd6a8, who: "the bride" },
] as const;
export const DAIS_Y = 0.6;
export const LOOM_POS = new THREE.Vector3(0, DAIS_Y, -15);
export const LAST_DOOR = new THREE.Vector3(0, DAIS_Y, -21.4);

/**
 * El Archivo del Olvido — where the city keeps memories nobody visits any more.
 * A roofless hall of towering shelves under the stars: jars of light dim as
 * they are forgotten. Three lecterns, a memory loom and a door no one opens.
 */
export function buildArchive(ctx: GameContext): GameScene {
  const st = ctx.state;
  const d = district({
    sky: { top: 0x04050f, mid: 0x111a3a, horizon: 0x3a3352, glow: SEPIA, stars: 0xfff4dc },
    fog: 0x151a33,
    fogDensity: 0.018,
    hemi: [0xb0a890, 0x10142a, 0.95],
    key: { colour: 0xffe2b0, intensity: 0.7, pos: [-8, 30, 12], extent: 24 },
    moon: new THREE.Vector3(60, 180, -160),
  });
  const { scene, world, statics, updatables } = d;
  const parquet = mat(0x6a4a30, { rough: 0.75 });
  const shelfWood = mat(0x3a2618, { rough: 0.85 });

  // ---------------------------------------------------------------- the hall
  floor(d, -10, -26, 10, 7, 0, parquet, 0.4, 2);
  // runner carpet down the nave
  box(statics, 2.6, 0.02, 17, mat(0x6a1e2a, { rough: 1 }), 0, 0.011, -2, { cast: false });
  // the dais at the far end, reached by a gentle ramp
  box(statics, 20, DAIS_Y, 14, plaster(SEPIA), 0, DAIS_Y / 2, -19, { tile: 3 });
  world.box([-10, 0, -26], [10, DAIS_Y, -12]);
  world.ramp([-3, 0, -12], [3, DAIS_Y, -10.4], "z", -1);
  box(statics, 6, 0.1, 1.7, plaster(PAGE), 0, DAIS_Y / 2, -11.2, { tile: 1 }).rotation.x = 0.36;
  // steps either side of the ramp are just decorative ledges (blocked)
  for (const s of [-1, 1]) {
    world.box([s > 0 ? 3 : -10, 0, -12.1], [s > 0 ? 10 : -3, DAIS_Y, -11.9]);
  }
  // high walls, open to the stars
  const wallM = plaster(INK);
  for (const s of [-1, 1]) box(statics, 0.8, 10, 33, wallM, s * 10.4, 5, -9.5, { tile: 4 });
  box(statics, 21.6, 10, 0.8, wallM, 0, 5, -26.4, { tile: 4 });
  for (const s of [-1, 1]) box(statics, 8, 10, 0.8, wallM, s * 6.4, 5, 7.4, { tile: 3 });
  box(statics, 4.8, 3.6, 0.8, wallM, 0, 8.2, 7.4, { tile: 1 });
  boundary(d, -10.8, -26.8, -10, 7.8, 0, 12, true);
  boundary(d, 10, -26.8, 10.8, 7.8, 0, 12, true);
  boundary(d, -10, -26.8, 10, -26, 0, 12, true);
  boundary(d, -10, 7, -2.4, 7.8, 0, 12, true);
  boundary(d, 2.4, 7, 10, 7.8, 0, 12, true);
  // cornice ribs that arch overhead but stop short: the roof was never finished
  for (let i = 0; i < 6; i++) {
    const z = 4 - i * 5.6;
    for (const s of [-1, 1]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(10, 0.22, 6, 18, Math.PI / 3.2), plaster(SEPIA));
      rib.position.set(0, 10, z);
      rib.rotation.z = s > 0 ? 0 : Math.PI - Math.PI / 3.2;
      statics.add(rib);
    }
  }

  // ---------------------------------------------------------------- shelves of memory jars
  const shelves: [number, number, number][] = []; // x, z, rotY
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) shelves.push([s * 8.9, 4 - i * 3.6, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
  // free-standing stacks forming aisles
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) shelves.push([s * 5.4, 2.6 - i * 4.2, 0]);
  const jarGeo = new THREE.SphereGeometry(0.13, 8, 6);
  const jarMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
  const jarCount = shelves.length * 5 * 7;
  const jars = new THREE.InstancedMesh(jarGeo, jarMat, jarCount);
  jars.frustumCulled = false;
  const jarBase: { pos: THREE.Vector3; col: THREE.Color; fade: number }[] = [];
  const m4 = new THREE.Matrix4();
  let ji = 0;
  shelves.forEach(([x, z, r], si) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = r;
    statics.add(g);
    const free = Math.abs(x) < 7;
    const w = 3.2;
    // an open case: back panel, side boards and shelves, so the jars show
    box(g, w, 5.2, 0.12, shelfWood, 0, 2.6, free ? 0 : -0.39, { tile: 1 });
    for (const sx of [-1, 1]) box(g, 0.1, 5.2, 0.9, shelfWood, (sx * (w - 0.1)) / 2, 2.6, 0, { tile: 1 });
    for (let k = 0; k < 6; k++) box(g, w, 0.08, 0.9, mat(0x5a3a22), 0, 0.3 + k * 0.92, 0, { cast: false });
    if (free) world.boxAt(x, 2.6, z, w, 5.2, 0.9);
    else world.boxAt(x, 2.6, z, 0.9, 5.2, w);
    // jars on both faces of free stacks, the front face of wall shelves
    for (let row = 0; row < 5; row++)
      for (let c = 0; c < 7; c++) {
        const lx = -1.35 + c * 0.45;
        const ly = 0.47 + row * 0.92;
        const lz = free && (c + row) % 2 ? -0.24 : 0.24;
        const p = new THREE.Vector3(lx, ly, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), r).add(new THREE.Vector3(x, 0, z));
        // older memories (higher, further back) are dimmer: forgotten
        const fade = THREE.MathUtils.clamp(0.25 + ((si * 7 + c * 3 + row * 5) % 11) / 11 - (z < -8 ? 0.2 : 0), 0.08, 1);
        const col = new THREE.Color().setHSL(((si * 0.13 + c * 0.07) % 1) * 0.25 + 0.06, 0.7, 0.62);
        jarBase.push({ pos: p, col, fade });
        m4.makeTranslation(p.x, p.y, p.z);
        jars.setMatrixAt(ji, m4);
        jars.setColorAt(ji, col.clone().multiplyScalar(fade));
        ji++;
      }
  });
  scene.add(jars);
  // a gentle flicker: a few jars at a time brighten, as if someone remembered them
  updatables.push((_dt, t) => {
    const k = Math.floor(t * 3) % jarBase.length;
    for (let i = 0; i < 6; i++) {
      const idx = (k + i * 61) % jarBase.length;
      const b = jarBase[idx];
      const pulse = 0.5 + 0.5 * Math.sin(t * 2 + idx);
      jars.setColorAt(idx, b.col.clone().multiplyScalar(Math.min(1, b.fade + pulse * 0.4)));
    }
    if (jars.instanceColor) jars.instanceColor.needsUpdate = true;
  });

  // ---------------------------------------------------------------- storytelling props
  // the card catalogue
  const cat = new THREE.Group();
  cat.position.set(-3.2, 0, 4.4);
  statics.add(cat);
  box(cat, 2.2, 1.3, 0.8, shelfWood, 0, 0.65, 0, { tile: 1 });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) box(cat, 0.36, 0.3, 0.05, mat(0x8a5a32), -0.84 + c * 0.42, 0.3 + r * 0.38, 0.42, { cast: false });
  world.boxAt(-3.2, 0.65, 4.4, 2.2, 1.3, 0.8);
  // the returns cart, piled with faded jars
  const cart = new THREE.Group();
  cart.position.set(3.4, 0, 3.2);
  cart.rotation.y = 0.3;
  statics.add(cart);
  box(cart, 1.6, 0.08, 0.8, shelfWood, 0, 0.75, 0);
  box(cart, 1.6, 0.08, 0.8, shelfWood, 0, 0.3, 0);
  for (const sx of [-0.75, 0.75]) for (const sz of [-0.35, 0.35]) cyl(cart, 0.03, 0.03, 0.8, mat(Palette.shadow), sx, 0.4, sz, 6);
  for (let i = 0; i < 5; i++) {
    const j = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8a8a9a) }));
    j.position.set(-0.55 + i * 0.27, 0.92, (i % 2) * 0.2 - 0.1);
    cart.add(j);
  }
  world.boxAt(3.4, 0.5, 3.2, 1.7, 1, 1.0, { noCamera: true });
  // a sign on the dais
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.0), new THREE.MeshStandardMaterial({ map: signTexture(["SECCIÓN RESTRINGIDA", "only the remembered may pass"], INK, SEPIA, 512, 160), emissive: 0xffffff, emissiveMap: signTexture(["SECCIÓN RESTRINGIDA", "only the remembered may pass"], INK, SEPIA, 512, 160), emissiveIntensity: 0.4 }));
  sign.position.set(0, 5.6, -25.9);
  scene.add(sign);

  // ---------------------------------------------------------------- lecterns
  const lecternGlows: THREE.Sprite[] = [];
  const beamMats: THREE.MeshBasicMaterial[] = [];
  for (const L of LECTERNS) {
    const g = new THREE.Group();
    g.position.set(L.x, 0, -6);
    statics.add(g);
    cyl(g, 0.18, 0.3, 1.0, shelfWood, 0, 0.5, 0, 8);
    const top = box(g, 0.9, 0.08, 0.6, mat(0x5a3a22), 0, 1.08, 0);
    top.rotation.x = -0.4;
    const page = box(g, 0.7, 0.02, 0.45, mat(PAGE, { emissive: PAGE, emissiveIntensity: 0.2 }), 0, 1.13, 0.01);
    page.rotation.x = -0.4;
    world.boxAt(L.x, 0.6, -6, 0.6, 1.2, 0.6, { noCamera: true });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(L.colour).multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    s.position.set(L.x, 1.5, -6);
    s.scale.setScalar(2.2);
    scene.add(s);
    lecternGlows.push(s);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 16, 12, 1, true), new THREE.MeshBasicMaterial({ color: L.colour, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.set(L.x, 9, -6);
    scene.add(beam);
    beamMats.push(beam.material as THREE.MeshBasicMaterial);
  }
  updatables.push((dt, t) => {
    LECTERNS.forEach((L, i) => {
      const on = st.has(L.flag);
      const m = lecternGlows[i].material;
      m.opacity = THREE.MathUtils.damp(m.opacity, on ? 0.75 + Math.sin(t * 2 + i) * 0.1 : 0.12, 3, dt);
      beamMats[i].opacity = THREE.MathUtils.damp(beamMats[i].opacity, on ? 0.16 : 0, 2, dt);
    });
  });

  // ---------------------------------------------------------------- the loom and the last door
  const loom = new THREE.Group();
  loom.position.copy(LOOM_POS);
  statics.add(loom);
  for (const s of [-1, 1]) cyl(loom, 0.09, 0.09, 2.6, shelfWood, s * 1.3, 1.3, 0, 8);
  box(loom, 2.8, 0.14, 0.14, shelfWood, 0, 2.6, 0);
  box(loom, 2.8, 0.14, 0.14, shelfWood, 0, 0.5, 0);
  const threads: THREE.Mesh[] = [];
  for (let i = 0; i < 11; i++) {
    const th = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.0, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(0.08 + i * 0.05, 0.8, 0.6) }));
    th.position.set(-1.1 + i * 0.22, 1.55, 0);
    loom.add(th);
    threads.push(th);
  }
  world.boxAt(LOOM_POS.x, DAIS_Y + 1.3, LOOM_POS.z, 2.8, 2.6, 0.4);
  updatables.push((_dt, t) => threads.forEach((th, i) => (th.position.z = Math.sin(t * 1.4 + i) * (st.has("celestina_restored") ? 0.05 : 0.015))));

  const door = new THREE.Group();
  door.position.copy(LAST_DOOR);
  scene.add(door);
  box(door, 4.6, 6, 0.6, plaster(SEPIA), 0, 3, -0.4, { tile: 1 });
  const leaves: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.2, 0.18), mat(0x2a1a3a, { rough: 0.5, metal: 0.3 }));
    leaf.geometry.translate(-s * 0.75, 0, 0);
    leaf.position.set(s * 1.5, 2.1, 0);
    door.add(leaf);
    leaves.push(leaf);
  }
  const keyhole = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(SEPIA).multiplyScalar(1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  keyhole.position.set(0, 2.4, 0.2);
  keyhole.scale.setScalar(0.8);
  door.add(keyhole);
  const beyond = new THREE.Mesh(new THREE.PlaneGeometry(3, 4.2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(0xbfd8ff), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  beyond.position.set(0, 2.1, -0.3);
  door.add(beyond);
  world.box([LAST_DOOR.x - 2.3, DAIS_Y, LAST_DOOR.z - 0.7], [LAST_DOOR.x + 2.3, DAIS_Y + 6, LAST_DOOR.z + 0.2]);
  updatables.push((dt, t) => {
    const open = st.has("part2_complete");
    leaves.forEach((l, i) => (l.rotation.y = THREE.MathUtils.damp(l.rotation.y, open ? (i ? -1 : 1) * 1.2 : 0, 1.5, dt)));
    (beyond.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.damp((beyond.material as THREE.MeshBasicMaterial).opacity, open ? 0.7 : 0, 1.5, dt);
    keyhole.material.opacity = st.has("celestina_restored") && !open ? 0.6 + Math.sin(t * 3) * 0.35 : open ? 0 : 0.3;
  });

  // ---------------------------------------------------------------- light
  const candles = new Candles();
  for (const L of LECTERNS) candles.cluster(L.x + 0.7, 0, -6.4, 3, 0.25);
  candles.cluster(-2, DAIS_Y, -14.4, 4, 0.35).cluster(2, DAIS_Y, -14.4, 4, 0.35).cluster(-2.6, DAIS_Y, -20.6, 4, 0.3).cluster(2.6, DAIS_Y, -20.6, 4, 0.3);
  candles.cluster(-3.2, 1.3, 4.4, 3, 0.4);
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  for (const [x, y, z] of [
    [-6, 7, 0],
    [6, 7.5, -4],
    [-4, 8, -12],
    [4, 8.5, -18],
    [0, 9, 2],
  ] as [number, number, number][]) {
    const l = paperLantern(scene, x, y, z, SEPIA, 1.2);
    updatables.push((_dt, t) => (l.position.y = y + Math.sin(t * 0.8 + z) * 0.2));
  }
  motes(d, new THREE.Box3(new THREE.Vector3(-9, 0.5, -25), new THREE.Vector3(9, 12, 6)), 90, PAGE, 0.3, 0.12);
  pointLight(d, 0, 4, 2, Palette.candle, 14, 14);
  pointLight(d, 0, 4, -8, SEPIA, 14, 14);
  pointLight(d, 0, 4.5, -17, Palette.candle, 16, 14);

  // ---------------------------------------------------------------- the exit
  const triggers = [exitArch(d, { id: "to_bridges", x: 0, z: 6.4, rotY: 0, width: 3.4, colour: SEPIA, title: "Barrio de los Puentes", sub: "back over the bridge", onEnter: () => ctx.goTo("bridges", "from_archive") })];

  // ---------------------------------------------------------------- characters
  const severo = addNpc(ctx, d, "severo", { id: "severo", name: "Archivist Severo", position: new THREE.Vector3(3.2, DAIS_Y, -13.6), yaw: -0.6, base: "Idle" });
  const clerks = [
    addNpc(ctx, d, "spirit_stout", { id: "clerk1", name: "Clerk", position: new THREE.Vector3(-7, 0, 2), yaw: 0, path: [new THREE.Vector3(-7, 0, 2), new THREE.Vector3(-7, 0, -9), new THREE.Vector3(-3, 0, -9), new THREE.Vector3(-3, 0, 2)], speed: 0.8 }, { tint: tintCloth(0.55, -0.15) }),
    addNpc(ctx, d, "spirit_dancer", { id: "clerk2", name: "Clerk", position: new THREE.Vector3(7, 0, -9.6), yaw: Math.PI, base: "Sad", facePlayer: false }, { tint: tintCloth(0.4, -0.2) }),
  ];
  const npcs = [severo, ...clerks];

  const lecternsDone = () => LECTERNS.filter((L) => st.has(L.flag)).length;
  const interactables: Interactable[] = [
    { ...talkTo(ctx, severo, "severo", "Talk to Archivist Severo", 2.5) },
    { ...talkTo(ctx, clerks[1], "archive_clerk", "Talk to the clerk", 0), radius: 2.0 },
    { id: "catalogue", position: new THREE.Vector3(-3.2, 0, 5.0), radius: 1.8, label: "Search the card catalogue", action: () => ctx.talk("catalogue"), marker: 0 },
    { id: "cart", position: new THREE.Vector3(3.4, 0, 3.9), radius: 1.6, label: "Look at the returns cart", action: () => ctx.talk("returns_cart"), marker: 0 },
    ...LECTERNS.map(
      (L, i): Interactable => ({
        id: `lectern_${i + 1}`,
        position: new THREE.Vector3(L.x, 0, -5.2),
        radius: 1.6,
        label: () => (st.has(L.flag) ? "Read the glowing page" : "Read the page on the lectern"),
        action: () => ctx.talk(`lectern_${i + 1}`),
        marker: 1.7,
        enabled: () => !st.has(L.flag),
      }),
    ),
    {
      id: "archive_loom",
      position: new THREE.Vector3(LOOM_POS.x, DAIS_Y, LOOM_POS.z + 1.2),
      radius: 2.0,
      label: () => (lecternsDone() === 3 ? "Weave Celestina's night at the loom" : "Look at the archive loom"),
      action: () => (lecternsDone() === 3 && st.has("severo_drawer") ? ctx.event("arrange:celestina") : ctx.talk("archive_loom")),
      marker: 2.9,
      enabled: () => !st.has("celestina_restored"),
    },
    {
      id: "last_door",
      position: new THREE.Vector3(LAST_DOOR.x, DAIS_Y, LAST_DOOR.z + 1.4),
      radius: 2.0,
      label: "Look at the door at the end of the Archive",
      action: () => ctx.talk("last_door"),
      marker: 0,
      enabled: () => !st.has("part2_complete"),
    },
    {
      id: "last_door_open",
      position: new THREE.Vector3(LAST_DOOR.x, DAIS_Y, LAST_DOOR.z + 1.4),
      radius: 2.2,
      label: "Step through the open door",
      action: () => ctx.talk("last_door"),
      marker: 3.4,
      enabled: () => st.has("part2_complete"),
    },
  ];

  const musicTargets: MusicTarget[] = [
    ...LECTERNS.map(
      (L, i): MusicTarget => ({
        id: `lectern_${i + 1}`,
        position: new THREE.Vector3(L.x, 0, -6),
        radius: 2.4,
        melody: L.melody,
        solved: () => st.has(L.flag),
        onSolved: () => {
          st.set(L.flag);
          ctx.audio.sfxPlay("magic");
          ctx.cinematic(new THREE.Vector3(L.x, 3, -6), 1.6, () => ctx.hint(lecternsDone() === 3 ? "All three lecterns glow. Severo will want to see this." : `A lectern lights up (${lecternsDone()}/3).`, 4));
        },
      }),
    ),
    {
      id: "last_door",
      position: LAST_DOOR.clone().add(new THREE.Vector3(0, 0, 1.6)),
      radius: 3.6,
      melody: "celestina_motif",
      cond: { flag: "celestina_restored" },
      solved: () => st.has("part2_complete"),
      onSolved: () => {
        ctx.audio.sfxPlay("magic");
        st.set("part2_complete");
        ctx.audio.variation = 3;
        ctx.cinematic(LAST_DOOR.clone().add(new THREE.Vector3(0, 2.2, 0)), 3.4, () => {
          ctx.celebrate();
          ctx.chapterCard("End of Part Two", "Songs Beyond the Marigold Bridge", "Beyond the door, a quieter city waits — and Celestina's last page.");
          ctx.talk("last_door_open", severo);
        });
      },
      onNotReady: () => ctx.hint("The door hums along, but something is missing. Celestina's night isn't whole yet."),
    },
  ];

  const hooks: Record<string, () => void> = {
    "celestina:restored": () => {
      ctx.audio.sfxPlay("memory");
      ctx.cinematic(LOOM_POS.clone().add(new THREE.Vector3(0, 1.6, 0)), 2.4, () => ctx.talk("celestina_memory", severo));
    },
    "severo:drawer": () => severo.char.playOnce("Talk", "Idle", 1),
    "door:quiet": () => ctx.goTo("quiet", "from_archive"),
  };

  batchStatic(statics);

  return {
    id: "archive",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      from_bridges: { pos: new THREE.Vector3(0, 0, 1.2), yaw: Math.PI },
      from_quiet: { pos: new THREE.Vector3(0, DAIS_Y, LAST_DOOR.z + 2.6), yaw: 0 },
    },
    env: { track: "archive", camera: "exterior", killY: -6, bloom: 0.85, exposure: 1.05 },
    updatables,
    hooks,
    hints: () => {
      if (!st.has("severo_drawer")) return ["Talk to Archivist Severo on the dais at the far end of the hall."];
      if (lecternsDone() < 3) {
        const missing = LECTERNS.filter((L) => !st.has(L.flag));
        return [
          `Each lectern wants the variation taught to you by ${missing.map((L) => L.who).join(", ")}. Read the pages for a clue.`,
          ...missing.map((L) => `Stand at the ${L.x < 0 ? "left" : L.x > 0 ? "right" : "middle"} lectern and play ${L.melody === "var_luthier" ? "the Luthier's Tuning: 5 4 3 4 5 6" : L.melody === "var_trumpet" ? "the Trumpet's Answer: 6 5 4 5 6 7" : "the Garden Waltz: 3 4 5 4 3 1"}.`),
        ];
      }
      if (!st.has("celestina_restored")) return ["Weave Celestina's night at the loom on the dais. Read each card's clue: sunset, dusk, night, late night, almost dawn."];
      if (!st.has("part2_complete")) return ["Stand before the great door and play Celestina's whole motif: 3 2 1 2 3 6 7 6."];
      return ["The last door stands open. Walk up to it at the end of the hall and step through into the Quiet Quarter."];
    },
    onEnter: () => {
      if (!st.has("visited_archive")) {
        st.set("visited_archive");
        ctx.chapterCard("Chapter VII", "Archivo del Olvido", "Where the city keeps what nobody visits any more.");
      }
    },
    dispose: () => {
      d.offs.forEach((f) => f());
      disposeScene(scene);
    },
  };
}
