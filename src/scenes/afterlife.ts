import * as THREE from "three";
import { FestiveColours, Palette } from "../config/palette";
import { Npc } from "../actors/npc";
import { lantern } from "../actors/props";
import { Candles, Marigolds, PapelPicado, PetalDrift, StringLights, type Updatable, building, paperLantern } from "../engine/decor";
import { batchStatic, box, crate, cyl, glow, mat, plaster, sphere } from "../engine/kit";
import { CollisionWorld, type Collider } from "../engine/physics";
import { createSky } from "../engine/sky";
import { glowTexture, tileTexture } from "../engine/textures";
import type { GameContext, GameScene, Interactable, MusicTarget, Trigger } from "./types";
import { disposeScene } from "./types";

const R = 16.5; // radius of the floating plaza

/**
 * The Petal Landing: a floating plaza over the abyss where the Marigold Bridge
 * arrives. Bell Gate to the north, rooftop climb to the north-east, the
 * Shrine of Echoes to the west, the City of the Remembered glowing beyond.
 */
export function buildAfterlife(ctx: GameContext): GameScene {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x2a1d5c, 0.011);
  const world = new CollisionWorld();
  const updatables: Updatable[] = [];
  const statics = new THREE.Group();
  scene.add(statics);
  const st = ctx.state;
  const offs: (() => void)[] = [];

  scene.add(createSky({ top: 0x0a0b2e, mid: 0x2b1f6b, horizon: 0x8a3fa8, glow: 0x3fd0c8, stars: 0xe9f4ff }, { moon: new THREE.Vector3(140, 120, -300), starCount: 2200 }));

  // ---------------------------------------------------------------- plaza
  const tiles = tileTexture();
  const floorM = mat(0xffffff, { map: tiles, rough: 0.75 });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R - 0.6, 0.6, 64), floorM);
  disc.position.y = -0.3;
  disc.receiveShadow = true;
  tiles.repeat.set(9, 9);
  statics.add(disc);
  // rocky underside, hanging roots of light
  const under = new THREE.Mesh(new THREE.ConeGeometry(R - 0.6, 14, 18, 3), mat(Palette.duskViolet, { rough: 1, flat: true }));
  under.rotation.x = Math.PI;
  under.position.y = -7.6;
  statics.add(under);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const len = 2 + (i % 5) * 1.4;
    const r = R - 1.2 - (i % 3);
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, len, 5), glow(i % 2 ? Palette.spiritCyan : Palette.marigold, 1.4));
    root.position.set(Math.cos(a) * r, -0.6 - len / 2, Math.sin(a) * r);
    statics.add(root);
  }
  // decorative rim: a painted kerb ring and candle posts
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R - 0.15, 0.16, 6, 96), mat(Palette.tealLight, { rough: 0.6 }));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.05;
  statics.add(rim);
  // plaza collider: vertical slices approximating the disc (the gate gap stays open)
  for (let x = -R; x < R; x += 1) {
    const hz = Math.sqrt(Math.max(0, R * R - Math.max(Math.abs(x), Math.abs(x + 1)) ** 2)) + 0.2;
    world.box([x, -3, -hz], [x + 1, 0, hz]);
  }
  // inlaid sun-and-marigold mosaic at the centre
  const mosaic = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), new THREE.MeshStandardMaterial({ map: mosaicTexture(), roughness: 0.6, emissive: 0xffffff, emissiveMap: mosaicTexture(), emissiveIntensity: 0.25 }));
  mosaic.rotation.x = -Math.PI / 2;
  mosaic.position.y = 0.012;
  mosaic.receiveShadow = true;
  statics.add(mosaic);

  // ---------------------------------------------------------------- the Marigold Bridge (arrival)
  const bridge = new THREE.Group();
  scene.add(bridge);
  const bridgeFlowers = new Marigolds();
  for (let i = 0; i < 900; i++) {
    const z = R - 1 + Math.random() * 70;
    const rise = z > 40 ? Math.pow((z - 40) / 30, 1.6) * 9 : 0;
    const w = 1.6 + Math.sin(z * 0.3) * 0.15;
    bridgeFlowers.add((Math.random() - 0.5) * 2 * w, -0.05 - Math.random() * 0.25 + rise, z, 1.2 + Math.random() * 0.8);
  }
  bridgeFlowers.build(1.25);
  bridge.add(bridgeFlowers.group);
  box(statics, 3.4, 0.25, 26, mat(Palette.marigoldDeep, { emissive: Palette.marigoldDeep, emissiveIntensity: 0.7, rough: 0.9 }), 0, -0.25, R + 12, { cast: false });
  world.box([-1.7, -3, R - 1], [1.7, 0, R + 25]);
  // the veil: no way back until it is time to go home
  const homeward = st.has("final_choice_made");
  world.box([-2.2, 0, R + 24], [2.2, 4, R + 25.5], { noCamera: true, enabled: !homeward });
  for (const s of [-1, 1]) world.box([s * 1.7, 0, R - 0.5], [s * 2.1, 1.2, R + 25], { noCamera: true });
  const bridgeLights = new StringLights();
  for (const s of [-1, 1]) bridgeLights.line(new THREE.Vector3(s * 1.9, 0.9, R), new THREE.Vector3(s * 1.9, 0.9, R + 24), 0.05, 0.9);
  bridgeLights.build(2.4);
  scene.add(bridgeLights.group);
  updatables.push(bridgeLights.update);
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshBasicMaterial({ map: glowTexture(), color: new THREE.Color(Palette.candle).multiplyScalar(1.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  veil.position.set(0, 2, R + 25.5);
  scene.add(veil);
  if (homeward) {
    // morning has reached the far end of the bridge
    (veil.material as THREE.MeshBasicMaterial).color.set(0xffd9a0).multiplyScalar(1.6);
    updatables.push((_dt, t) => ((veil.material as THREE.MeshBasicMaterial).opacity = 0.75 + Math.sin(t * 1.5) * 0.15));
  }

  // ---------------------------------------------------------------- buildings ringing the plaza
  const towers: [number, number, number, number, number, number, 1 | -1 | 2 | -2][] = [
    // x, z, w, d, h, colour index, face
    [-12.5, 4.5, 4, 4.4, 7.5, 0, 1],
    [-13.6, -2.0, 3.6, 4, 9.5, 1, 1],
    [12.8, 3.5, 4, 4.4, 6.5, 2, -1],
    [13.4, -3.0, 3.6, 3.6, 10.5, 3, -1],
    [-9.0, 11.2, 3.4, 3.0, 6, 4, -2],
    [9.0, 11.2, 3.4, 3.0, 7, 5, -2],
  ];
  const towerCols = [Palette.violet, Palette.pink, Palette.tealLight, Palette.mustard, Palette.cobalt, Palette.rose, Palette.lime, Palette.orange];
  const trims = [Palette.mustard, Palette.teal, Palette.rose, Palette.violet, Palette.marigold, Palette.cream];
  towers.forEach(([x, z, w, d, h, ci, face], i) => {
    statics.add(
      building({ x, z, w, d, h, wall: towerCols[ci], trim: trims[i % trims.length], door: Palette.woodDark, face, balcony: i % 2 === 1, roof: i % 3 === 0 ? "tile" : "flat", seed: 101 + i * 13, windowsLit: 0.85 }),
    );
    world.boxAt(x, h / 2, z, w, h, d);
  });
  // east stairs (decorative, leading up a tower front) — Marisol sits at their foot
  for (let i = 0; i < 7; i++) {
    box(statics, 1.6, 0.3, 0.6, plaster(Palette.cream), 10.4 + i * 0.0, 0.15 + i * 0.3, 1.8 - i * 0.6, { tile: 1 });
  }
  world.boxAt(10.4, 1.05, -0.0, 1.6, 2.1, 4.2);

  // ---------------------------------------------------------------- rooftop climb (north-east)
  const crateCols = [Palette.rose, Palette.teal, Palette.mustard];
  const plat = (x: number, z: number, top: number, sx: number, sz: number, colour: number, kind: "crate" | "awning" | "balcony" | "roof") => {
    if (kind === "crate") {
      crate(statics, x, top - sx, z, sx, 0.3);
    } else if (kind === "awning") {
      const a = box(statics, sx, 0.12, sz, mat(colour, { rough: 0.8 }), x, top - 0.06, z);
      a.rotation.x = 0.04;
      for (let k = 0; k < 5; k++) box(statics, sx / 10, 0.13, sz + 0.01, mat(Palette.cream), x - sx / 2 + (k + 0.5) * (sx / 5), top - 0.06, z);
      for (const s of [-1, 1]) cyl(statics, 0.04, 0.04, top, mat(Palette.woodDark), x + s * (sx / 2 - 0.1), top / 2, z + sz / 2 - 0.1, 6);
    } else {
      box(statics, sx, 0.22, sz, plaster(kind === "roof" ? Palette.terracotta : Palette.cream), x, top - 0.11, z, { tile: 1 });
      if (kind === "balcony") {
        for (let k = 0; k <= 6; k++) cyl(statics, 0.03, 0.03, 0.5, mat(Palette.woodDark), x - sx / 2 + (k / 6) * sx, top + 0.25, z + sz / 2 - 0.05, 5);
        box(statics, sx, 0.05, 0.06, mat(Palette.woodDark), x, top + 0.5, z + sz / 2 - 0.05);
      }
    }
    world.box([x - sx / 2, top - 0.3, z - sz / 2], [x + sx / 2, top, z + sz / 2], { noCamera: kind !== "roof" });
  };
  // the climbing tower (Casa de los Ecos)
  const cx = 8.0,
    cz = -10.0;
  statics.add(building({ x: cx, z: cz, w: 3.4, d: 3.0, h: 5.2, wall: Palette.cobalt, trim: Palette.mustard, door: Palette.woodDark, face: 1, roof: "flat", seed: 77, windowsLit: 0.9 }));
  world.boxAt(cx, 2.6, cz, 3.4, 5.2, 3.0);
  // crates -> striped awning -> south balcony -> east balcony -> roof
  plat(5.0, -5.4, 0.9, 1.0, 1.0, crateCols[0], "crate");
  plat(6.2, -6.2, 1.8, 0.95, 0.95, crateCols[1], "crate");
  plat(7.6, -6.6, 2.65, 1.4, 1.2, Palette.rose, "awning");
  plat(9.0, -8.1, 3.5, 3.0, 0.8, Palette.cream, "balcony");
  plat(10.1, -9.4, 4.35, 0.8, 1.6, Palette.cream, "balcony");
  plat(cx, cz, 5.2, 3.4, 3.0, Palette.terracotta, "roof");
  const pathCrates = new Candles();
  pathCrates.cluster(5.0, 0.9, -5.4, 2, 0.15).cluster(cx - 1.1, 5.2, cz + 1.0, 3, 0.2).cluster(cx + 1.2, 5.2, cz - 1.0, 3, 0.2);
  // the lost verse: a hovering light on the roof
  const verse = new THREE.Group();
  verse.position.set(cx, 6.1, cz);
  scene.add(verse);
  const verseCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.18, 1), glow(Palette.spiritCyan, 4));
  verse.add(verseCore);
  const verseHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(Palette.spiritCyan).multiplyScalar(2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  verseHalo.scale.setScalar(1.6);
  verse.add(verseHalo);
  const verseLight = new THREE.PointLight(Palette.spiritCyan, 6, 7, 1.6);
  verse.add(verseLight);
  const verseVisible = () => !st.hasItem("song_lost_verse") && !st.has("marisol_restored");
  verse.visible = verseVisible();
  updatables.push((_dt, t) => {
    verse.position.y = 6.1 + Math.sin(t * 2) * 0.12;
    verseCore.rotation.y = t * 1.5;
    verseHalo.material.opacity = 0.7 + Math.sin(t * 5) * 0.2;
  });

  // ---------------------------------------------------------------- Shrine of Echoes (west, optional)
  const shrine = new THREE.Group();
  shrine.position.set(-9.0, 0, -5.5);
  shrine.rotation.y = Math.PI / 4;
  statics.add(shrine);
  box(shrine, 1.6, 0.5, 1.2, plaster(Palette.stone), 0, 0.25, 0, { tile: 1 });
  box(shrine, 1.2, 0.5, 0.9, plaster(Palette.plasterWarm), 0, 0.75, -0.1, { tile: 1 });
  box(shrine, 0.8, 0.5, 0.6, plaster(Palette.violet), 0, 1.25, -0.2, { tile: 1 });
  const shrineCandles = new Candles();
  shrineCandles.cluster(-9.0, 0.5, -5.2, 6, 0.6).cluster(-9.0, 1.0, -5.5, 4, 0.4).cluster(-9.0, 1.5, -5.7, 2, 0.2);
  shrineCandles.build();
  scene.add(shrineCandles.group);
  updatables.push(shrineCandles.update);
  world.boxAt(-9.0, 0.8, -5.5, 1.7, 1.6, 1.7);
  // the high ledge on a west tower holds a memory
  statics.add(building({ x: -10.4, z: -10.4, w: 2.6, d: 2.6, h: 3.6, wall: Palette.orange, trim: Palette.teal, face: 2, roof: "flat", seed: 55, windowsLit: 1 }));
  world.boxAt(-10.4, 1.8, -10.4, 2.6, 3.6, 2.6);
  const echoSteps: { mesh: THREE.Object3D; col: Collider }[] = [];
  const stepSpots: [number, number, number][] = [
    [-8.0, -7.2, 0.85],
    [-9.6, -8.0, 1.75],
    [-8.6, -9.6, 2.65],
  ];
  for (const [x, z, top] of stepSpots) {
    const g = new THREE.Group();
    g.position.set(x, top, z);
    scene.add(g);
    const m = new Marigolds();
    m.heap(0, -0.08, 0, 0.9, 0.9, 30, 0.08).build(1.4);
    g.add(m.group);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.4, 0.12, 14), glow(Palette.marigold, 0.8));
    pad.position.y = -0.1;
    g.add(pad);
    const col = world.box([x - 0.55, top - 0.25, z - 0.55], [x + 0.55, top, z + 0.55], { noCamera: true, enabled: false });
    echoSteps.push({ mesh: g, col });
  }
  const waltzCard = new THREE.Group();
  waltzCard.position.set(-10.4, 3.85, -10.4);
  scene.add(waltzCard);
  box(waltzCard, 0.32, 0.02, 0.45, mat(Palette.cream, { emissive: Palette.candle, emissiveIntensity: 0.4 }), 0, 0, 0);
  sphere(waltzCard, 0.05, glow(Palette.rose, 2), 0.08, 0.03, -0.1);
  const waltzHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(Palette.candle), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  waltzHalo.scale.setScalar(1.1);
  waltzCard.add(waltzHalo);
  const setShrine = () => {
    const on = st.has("shrine_awake");
    for (const s of echoSteps) {
      s.mesh.visible = on;
      s.col.enabled = on;
    }
    waltzCard.visible = !st.hasItem("memory_waltz");
  };
  setShrine();
  updatables.push((_dt, t) => {
    echoSteps.forEach((s, i) => (s.mesh.position.y = stepSpots[i][2] + Math.sin(t * 1.4 + i) * 0.03));
    waltzCard.rotation.y = t * 0.6;
  });

  // ---------------------------------------------------------------- the Bell Gate
  const gate = new THREE.Group();
  gate.position.set(0, 0, -R + 1.2);
  scene.add(gate);
  const boneM = plaster(Palette.cream);
  const ironM = mat(Palette.marigoldDeep, { metal: 0.6, rough: 0.4, emissive: Palette.marigoldDeep, emissiveIntensity: 0.15 });
  for (const s of [-1, 1]) {
    box(gate, 0.7, 5.4, 0.7, boneM, s * 3.0, 2.7, 0, { tile: 1 });
    sphere(gate, 0.45, boneM, s * 3.0, 5.6, 0);
    // painted skull finials
    sphere(gate, 0.1, mat(Palette.twilightDeep), s * 3.0 - 0.15, 5.65, 0.38);
    sphere(gate, 0.1, mat(Palette.twilightDeep), s * 3.0 + 0.15, 5.65, 0.38);
    world.boxAt(s * 3.0, 2.7, gate.position.z, 0.8, 5.4, 0.8);
  }
  const lintel = new THREE.Mesh(new THREE.TorusGeometry(3.0, 0.16, 8, 32, Math.PI), ironM);
  lintel.position.set(0, 5.0, 0);
  gate.add(lintel);
  box(gate, 6.6, 0.25, 0.3, ironM, 0, 5.0, 0);
  const bells: THREE.Group[] = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Group();
    const x = -2.2 + i * 0.88;
    b.position.set(x, 4.85 - Math.abs(i - 2.5) * 0.1, 0);
    gate.add(b);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3 - i * 0.02, 0.45, 16, 1, true), mat(0xc8913a, { metal: 0.9, rough: 0.3, side: THREE.DoubleSide }));
    bell.position.y = -0.35;
    b.add(bell);
    sphere(b, 0.07, mat(Palette.woodDark), 0, -0.6, 0);
    bells.push(b);
  }
  // the closed gate: two lattice doors
  const doors: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const d = new THREE.Group();
    d.position.set(s * 2.65, 0, 0);
    gate.add(d);
    for (let k = 0; k < 6; k++) box(d, 0.08, 4.3, 0.08, ironM, -s * (0.2 + k * 0.42), 2.15, 0);
    for (let k = 0; k < 4; k++) box(d, 2.5, 0.08, 0.08, ironM, -s * 1.25, 0.6 + k * 1.1, 0);
    const flower = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 20), ironM);
    flower.position.set(-s * 1.25, 2.6, 0.05);
    d.add(flower);
    doors.push(d);
  }
  const gateCol = world.box([-2.7, 0, gate.position.z - 0.3], [2.7, 5, gate.position.z + 0.3]);
  // the petal stair beyond: floating steps rising toward the City
  const stair = new THREE.Group();
  scene.add(stair);
  const stairCols: Collider[] = [];
  const STEPS = 15;
  for (let i = 0; i < STEPS; i++) {
    const top = 0.35 * (i + 1);
    const z = -R - 0.2 - i * 0.85;
    const x = Math.sin(i * 0.35) * 0.6;
    const g = new THREE.Group();
    g.position.set(x, top, z);
    stair.add(g);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 0.9), glow(Palette.marigold, 0.9));
    slab.position.y = -0.08;
    g.add(slab);
    const fl = new Marigolds();
    fl.heap(0, 0.0, 0, 2.8, 0.75, 26, 0.05).build(1.2);
    g.add(fl.group);
    stairCols.push(world.box([x - 1.5, top - 0.3, z - 0.45], [x + 1.5, top, z + 0.45], { noCamera: true, enabled: false }));
  }
  const topZ = -R - 0.2 - STEPS * 0.85 - 2.2;
  const topY = 0.35 * STEPS;
  const summit = new THREE.Group();
  summit.position.set(Math.sin(STEPS * 0.35) * 0.6, topY, topZ);
  stair.add(summit);
  const sp = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 0.4, 24), plaster(Palette.tealLight));
  sp.position.y = -0.2;
  summit.add(sp);
  const sumFlowers = new Marigolds();
  sumFlowers.arc(new THREE.Vector3(0, 0.1, 0), 2.3, 0, Math.PI * 2, 30, "x", 1.4).build(1.1);
  summit.add(sumFlowers.group);
  stairCols.push(world.box([summit.position.x - 2.4, topY - 0.4, topZ - 2.4], [summit.position.x + 2.4, topY, topZ + 2.4], { enabled: false }));
  // the petal gondola: a lantern-lit cabin on a cable up into the City
  const gondola = new THREE.Group();
  gondola.position.set(0, 0, -3.4);
  summit.add(gondola);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.9, 1.6), plaster(Palette.rose));
  cab.position.y = 1.35;
  gondola.add(cab);
  const cabRoof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.8, 4), plaster(Palette.tealLight));
  cabRoof.position.y = 2.7;
  cabRoof.rotation.y = Math.PI / 4;
  gondola.add(cabRoof);
  const cabWin = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.8), glow(Palette.candle, 1.4));
  cabWin.position.set(0, 1.6, 0.81);
  gondola.add(cabWin);
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 80, 4), new THREE.MeshStandardMaterial({ color: Palette.shadow }));
  cable.position.set(0, 3.1 + 18, -36);
  cable.rotation.x = -1.11;
  gondola.add(cable);
  const gondolaCol = world.box([summit.position.x - 1.2, topY, topZ - 4.2], [summit.position.x + 1.2, topY + 2.4, topZ - 2.6], { enabled: false });
  stairCols.push(gondolaCol);
  const stairLight = new THREE.PointLight(Palette.marigold, 0, 18, 1.5);
  stairLight.position.set(0, 3, -R - 5);
  scene.add(stairLight);

  let gateT = st.has("gate_open") ? 1 : 0;
  const setGate = () => {
    const open = st.has("gate_open");
    gateCol.enabled = !open;
    stair.visible = open;
    for (const c of stairCols) c.enabled = open;
  };
  setGate();
  updatables.push((dt, t) => {
    if (st.has("gate_open")) gateT = Math.min(1, gateT + dt * 0.5);
    doors[0].rotation.y = -gateT * 1.7;
    doors[1].rotation.y = gateT * 1.7;
    stairLight.intensity = gateT * 18;
    bells.forEach((b, i) => (b.rotation.z = Math.sin(t * (gateT > 0 ? 6 : 0.8) + i) * (gateT > 0 && gateT < 1 ? 0.5 : 0.04)));
    stair.children.forEach((c, i) => {
      if (c === summit) return;
      c.position.y = 0.35 * (i + 1) + Math.sin(t * 1.2 + i * 0.6) * 0.02;
    });
  });

  // ---------------------------------------------------------------- the City of the Remembered (distant)
  const city = new THREE.Group();
  scene.add(city);
  const cityCols = [Palette.violet, Palette.pink, Palette.tealLight, Palette.mustard, Palette.cobalt, Palette.rose, Palette.orange, Palette.sky];
  const winTex = cityWindowTexture();
  const towerGeo = new THREE.BoxGeometry(1, 1, 1);
  const cityMats = cityCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 1.4 }));
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let cluster = 0; cluster < 7; cluster++) {
    const ccx = -110 + cluster * 36 + rnd() * 10;
    const ccz = -90 - rnd() * 70;
    const baseY = -6 + rnd() * 14;
    const rock = new THREE.Mesh(new THREE.ConeGeometry(14 + rnd() * 6, 22, 9), mat(Palette.duskViolet, { rough: 1, flat: true }));
    rock.rotation.x = Math.PI;
    rock.position.set(ccx, baseY - 11, ccz);
    city.add(rock);
    const n = 9 + Math.floor(rnd() * 8);
    for (let k = 0; k < n; k++) {
      const w = 2.5 + rnd() * 3.5;
      const h = 4 + rnd() * (k < 3 ? 26 : 14);
      const t = new THREE.Mesh(towerGeo, cityMats[Math.floor(rnd() * cityMats.length)]);
      t.scale.set(w, h, w);
      t.position.set(ccx + (rnd() - 0.5) * 18, baseY + h / 2 + Math.floor(rnd() * 3) * 3, ccz + (rnd() - 0.5) * 14);
      city.add(t);
      if (rnd() < 0.4) {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(w * 0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), glow(FestiveColours[k % FestiveColours.length], 0.9));
        dome.position.set(t.position.x, t.position.y + h / 2, t.position.z);
        city.add(dome);
      }
    }
  }
  // tram-bridges of light between the islands
  const cityLights = new StringLights();
  for (let i = 0; i < 6; i++) cityLights.line(new THREE.Vector3(-110 + i * 36, 8, -120), new THREE.Vector3(-74 + i * 36, 10, -130), 6, 3.5);
  cityLights.line(new THREE.Vector3(0, 5.5, -R - 16), new THREE.Vector3(-2, 14, -105), 4, 2.5);
  cityLights.build(3);
  scene.add(cityLights.group);
  updatables.push(cityLights.update);
  const cityGlow = new THREE.PointLight(Palette.spiritViolet, 30, 60, 1.2);
  cityGlow.position.set(0, 10, -40);
  scene.add(cityGlow);

  // floating lanterns drifting up out of the abyss
  const lanternGeo = new THREE.BufferGeometry();
  const LN = 220;
  const lp = new Float32Array(LN * 3);
  for (let i = 0; i < LN; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = R + 6 + Math.random() * 70;
    lp[i * 3] = Math.cos(a) * r;
    lp[i * 3 + 1] = -30 + Math.random() * 60;
    lp[i * 3 + 2] = Math.sin(a) * r - 20;
  }
  lanternGeo.setAttribute("position", new THREE.BufferAttribute(lp, 3));
  const lanternPts = new THREE.Points(lanternGeo, new THREE.PointsMaterial({ size: 1.2, map: glowTexture(), color: new THREE.Color(Palette.candle).multiplyScalar(1.8), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  lanternPts.frustumCulled = false;
  scene.add(lanternPts);
  updatables.push((dt) => {
    const arr = lanternGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < LN; i++) {
      arr[i * 3 + 1] += dt * (0.4 + (i % 5) * 0.12);
      if (arr[i * 3 + 1] > 34) arr[i * 3 + 1] = -30;
    }
    lanternGeo.attributes.position.needsUpdate = true;
  });
  // hanging paper lanterns over the plaza + papel picado
  const papel = new PapelPicado();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    papel.line(new THREE.Vector3(Math.cos(a) * 12, 6.5, Math.sin(a) * 12), new THREE.Vector3(Math.cos(a + 2.1) * 12, 6.5, Math.sin(a + 2.1) * 12), 1.3, 0.65, k * 2);
  }
  papel.build();
  scene.add(papel.group);
  updatables.push(papel.update);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const l = paperLantern(scene, Math.cos(a) * 7, 5.2 + (i % 2) * 0.6, Math.sin(a) * 7, FestiveColours[i % FestiveColours.length], 1.4);
    const ph = i;
    updatables.push((_dt, t) => (l.position.y = 5.2 + (ph % 2) * 0.6 + Math.sin(t + ph) * 0.15));
  }
  const candles = new Candles();
  for (let a = 0; a < 40; a++) {
    const ang = (a / 40) * Math.PI * 2;
    if (Math.abs(ang - Math.PI * 1.5) < 0.25 || Math.abs(ang - Math.PI * 0.5) < 0.14) continue; // gate & bridge gaps
    candles.cluster(Math.cos(ang) * (R - 0.9), 0, Math.sin(ang) * (R - 0.9), 3, 0.25);
  }
  for (let a = 0; a < 12; a++) {
    const ang = (a / 12) * Math.PI * 2;
    candles.cluster(Math.cos(ang) * 4.6, 0, Math.sin(ang) * 4.6, 2, 0.15);
  }
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  pathCrates.build();
  scene.add(pathCrates.group);
  updatables.push(pathCrates.update);
  const petals = new PetalDrift(240, new THREE.Box3(new THREE.Vector3(-R, 0.2, -R - 12), new THREE.Vector3(R, 9, R + 20)), 0.2, new THREE.Vector3(0.1, -0.2, 0.15));
  scene.add(petals.points);
  updatables.push(petals.update);

  // ---------------------------------------------------------------- light
  scene.add(new THREE.HemisphereLight(0x7a6ad8, 0x3a1c4a, 1.25));
  const key = new THREE.DirectionalLight(0xbfe8ff, 1.15);
  key.position.set(18, 30, 14);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -24;
  sc.right = 24;
  sc.top = 24;
  sc.bottom = -24;
  sc.far = 90;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.04;
  scene.add(key);
  const warm = new THREE.PointLight(Palette.marigold, 28, 26, 1.4);
  warm.position.set(0, 4.5, 2);
  scene.add(warm);
  for (const [x, y, z, c, i] of [
    [0, 4.5, -R + 3, Palette.candle, 14],
    [9.5, 3, -1, Palette.spiritCyan, 8],
    [-9, 2.5, -5, Palette.candle, 9],
    [0, 2, R + 6, Palette.marigold, 12],
  ] as [number, number, number, number, number][]) {
    const pl = new THREE.PointLight(c, i, 16, 1.5);
    pl.position.set(x, y, z);
    scene.add(pl);
  }

  // ---------------------------------------------------------------- characters
  const A = ctx.assets;
  const ofelio = new Npc(A.character("warden_ofelio"), { id: "ofelio", name: "Warden Ofelio", position: new THREE.Vector3(3.9, 0, -R + 2.6), yaw: -2.6 });
  ofelio.char.attach(lantern(), "hand.L", [0, -0.12, 0.05], [0, 0, 0], true);
  const marisol = new Npc(A.character("marisol"), { id: "marisol", name: "Marisol", position: new THREE.Vector3(9.0, 0, 2.6), yaw: -1.9, base: st.has("marisol_restored") ? "Dance" : "Sad" });
  const tintSpirit = (shift: number) => (m: THREE.MeshStandardMaterial) => {
    if (m.name.startsWith("Cloth") || m.name === "Ribbon" || m.name === "Flower") m.color.offsetHSL(shift, 0, 0);
  };
  const spirits = [
    new Npc(A.character("spirit_stout"), { id: "sp1", name: "Spirit", position: new THREE.Vector3(-3.2, 0, 3.2), yaw: 0.6, base: "Dance", facePlayer: false }),
    new Npc(A.character("spirit_dancer"), { id: "sp2", name: "Spirit", position: new THREE.Vector3(-1.4, 0, 4.4), yaw: -2.4, base: "Dance", facePlayer: false }),
    new Npc(A.character("spirit_dancer", tintSpirit(0.4)), { id: "sp3", name: "Spirit", position: new THREE.Vector3(3.0, 0, 5.0), yaw: -2.0, base: "Dance", facePlayer: false }),
    new Npc(A.character("spirit_stout", tintSpirit(0.6)), {
      id: "sp4",
      name: "Spirit",
      position: new THREE.Vector3(-6, 0, 8),
      yaw: 0,
      path: [new THREE.Vector3(-6, 0, 8), new THREE.Vector3(-8, 0, -1), new THREE.Vector3(-3, 0, -8), new THREE.Vector3(4, 0, 9)],
      speed: 0.9,
    }),
    new Npc(A.character("spirit_dancer", tintSpirit(0.75)), { id: "sp5", name: "Spirit", position: new THREE.Vector3(-5.2, 0, -1.4), yaw: 1.2 }),
  ];
  const npcs = [ofelio, marisol, ...spirits];
  for (const n of npcs) scene.add(n.root);
  world.boxAt(ofelio.position.x, 1, ofelio.position.z, 0.7, 2, 0.7, { noCamera: true });
  world.boxAt(marisol.position.x, 1, marisol.position.z, 0.7, 2, 0.7, { noCamera: true });
  world.boxAt(-5.2, 1, -1.4, 0.6, 2, 0.6, { noCamera: true });

  // ---------------------------------------------------------------- interactions
  const interactables: Interactable[] = [
    { id: "ofelio", position: ofelio.position, radius: 2.6, label: "Talk to Warden Ofelio", action: () => ctx.talk("ofelio", ofelio), marker: 2.5, npc: ofelio },
    { id: "marisol", position: marisol.position, radius: 2.4, label: "Talk to Marisol", action: () => ctx.talk("marisol", marisol), marker: 2.2, npc: marisol },
    { id: "spirit", position: spirits[4].position, radius: 2.0, label: "Greet the spirit", action: () => ctx.talk("spirit_bark", spirits[4]), marker: 0, npc: spirits[4] },
    {
      id: "verse",
      position: new THREE.Vector3(cx, 5.2, cz),
      radius: 1.9,
      label: "Catch the Lost Verse",
      action: () => ctx.talk("verse"),
      marker: 0,
      enabled: verseVisible,
    },
    { id: "bell_gate", position: new THREE.Vector3(0, 0, -R + 2.0), radius: 2.6, label: "Examine the Bell Gate", action: () => ctx.talk("bell_gate"), marker: 6.2, enabled: () => !st.has("gate_open") },
    { id: "shrine", position: new THREE.Vector3(-8.3, 0, -4.8), radius: 2.0, label: "Read the shrine", action: () => ctx.talk("shrine"), marker: 2.2 },
    { id: "waltz", position: new THREE.Vector3(-10.4, 3.6, -10.4), radius: 1.7, label: "Pick up the dance card", action: () => ctx.talk("waltz"), marker: 0, enabled: () => !st.hasItem("memory_waltz") },
    { id: "veil", position: new THREE.Vector3(0, 0, R + 22), radius: 2.6, label: "Look back along the bridge", action: () => ctx.talk("landing_veil"), marker: 0, enabled: () => !homeward },
    {
      id: "gondola",
      position: new THREE.Vector3(summit.position.x, topY, topZ - 1.6),
      radius: 2.2,
      label: "Ride the petal gondola into the City",
      action: () => ctx.goTo("market", "from_landing"),
      marker: 2.6,
      enabled: () => st.has("chapter1_complete"),
    },
  ];

  const musicTargets: MusicTarget[] = [
    {
      id: "bell_gate",
      position: new THREE.Vector3(0, 0, -R + 2.0),
      radius: 6.5,
      melody: "welcome_chime",
      cond: { flag: "marisol_restored" },
      solved: () => st.has("gate_open"),
      onSolved: () => {
        st.set("gate_open");
        setGate();
        ctx.audio.sfxPlay("magic");
        [5, 4, 3, 1, 2, 3].forEach((n, i) => window.setTimeout(() => ctx.audio.note(n, "bell", 0.6), 250 + i * 260));
        ctx.camera.addShake(0.15);
        ofelio.char.playOnce("Cheer", "Idle", 2);
        for (const s of spirits) s.char.playOnce("Cheer", s.base, 2);
        ctx.cinematic(new THREE.Vector3(0, 3.5, -R - 4), 4.2, () => {
          ctx.celebrate();
          ctx.hint("The Bell Gate is open. Climb the petal stair.", 6);
        });
      },
      onNotReady: () => ctx.hint("The bells shiver, but only half of a song isn't enough. Someone on the Landing knows the rest."),
    },
    {
      id: "shrine",
      position: new THREE.Vector3(-9.0, 0, -5.5),
      radius: 4.5,
      melody: "music_box_phrase",
      solved: () => st.has("shrine_awake"),
      onSolved: () => {
        st.set("shrine_awake");
        setShrine();
        ctx.audio.sfxPlay("magic");
        ctx.cinematic(new THREE.Vector3(-9.2, 2.2, -8.8), 2.6, () => ctx.hint("Floating petals lead up to the high ledge.", 5));
      },
    },
  ];

  const triggers: Trigger[] = [
    {
      id: "homeward",
      min: new THREE.Vector3(-2, -0.5, R + 23.6),
      max: new THREE.Vector3(2, 4, R + 26),
      enabled: () => st.has("final_choice_made"),
      onEnter: () => {
        st.set("crossed_home");
        ctx.goTo("street", "dawn_arch");
      },
    },
    {
      id: "summit",
      min: new THREE.Vector3(summit.position.x - 2.4, topY - 0.5, topZ - 2.4),
      max: new THREE.Vector3(summit.position.x + 2.4, topY + 3, topZ + 2.4),
      enabled: () => st.has("gate_open") && !st.has("chapter1_complete"),
      onEnter: () => {
        st.set("chapter1_complete");
        ctx.celebrate();
        ctx.cinematic(new THREE.Vector3(-2, 12, -105), 5, () => ctx.hint("The City of the Remembered waits — and somewhere in it, Celestina. The petal gondola at the top of the stair will take you there.", 9));
        ctx.chapterCard("End of Part One", "The City Awaits", "Every song you carry is a door.");
      },
    },
  ];

  const hooks: Record<string, () => void> = {
    "verse:taken": () => {
      verse.visible = false;
      ctx.audio.sfxPlay("memory");
      ctx.hint("Bring the Lost Verse back down to Marisol.", 5);
    },
    "marisol:restored": () => {
      marisol.setBase("Dance");
      ctx.celebrate();
      ctx.hint(`You learned the <b>Welcome Chime</b>: 5 · 4 · 3 · 1 · 2 · 3. Play it at the Bell Gate (<kbd>${ctx.key("instrument")}</kbd>).`, 8);
    },
  };
  offs.push(
    st.events.on("itemAdded", (e) => {
      if (e.id === "memory_waltz") setShrine();
    }),
  );

  batchStatic(statics);

  return {
    id: "afterlife",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      bridge: { pos: new THREE.Vector3(0, 0, R + 9), yaw: Math.PI },
      return: { pos: new THREE.Vector3(0, 0, R + 4), yaw: 0 },
      plaza: { pos: new THREE.Vector3(0, 0, 6), yaw: Math.PI },
      summit: { pos: new THREE.Vector3(summit.position.x, topY, topZ + 0.8), yaw: Math.PI },
    },
    env: { track: "afterlife", camera: "exterior", killY: -12, bloom: 0.85, exposure: 1.15 },
    updatables,
    hooks,
    musicProximity: () => 0.6,
    onEnter: () => {
      if (!st.has("arrived_afterlife")) {
        st.set("arrived_afterlife");
        ctx.chapterCard("Chapter III", "The Petal Landing", "Where the remembered arrive.");
      }
      if (homeward && !st.has("dawn_card")) {
        st.set("dawn_card");
        ctx.chapterCard("Chapter IX", "Dawn", "The petals only fall one night a year. Time to go home.");
      }
    },
    dispose: () => {
      offs.forEach((f) => f());
      disposeScene(scene);
    },
  };
}

function mosaicTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#2a5fa8";
  g.fillRect(0, 0, 512, 512);
  g.translate(256, 256);
  const ring = (r: number, n: number, col: string, s: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      g.save();
      g.rotate(a);
      g.fillStyle = col;
      g.beginPath();
      g.ellipse(r, 0, s * 1.6, s, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
  };
  ring(230, 48, "#3fb7b0", 9);
  ring(200, 24, "#f06292", 18);
  ring(150, 16, "#ff9a1f", 30);
  ring(100, 12, "#f2b134", 22);
  g.fillStyle = "#ffc75a";
  g.beginPath();
  g.arc(0, 0, 62, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "#f4e7ce";
  g.beginPath();
  g.arc(0, 0, 40, 0, Math.PI * 2);
  g.fill();
  // a small skull-flower in the middle
  g.fillStyle = "#1b1f4a";
  g.beginPath();
  g.arc(-13, -4, 9, 0, Math.PI * 2);
  g.arc(13, -4, 9, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(0, 6);
  g.lineTo(-4, 14);
  g.lineTo(4, 14);
  g.fill();
  // grout
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.strokeStyle = "rgba(20,10,30,0.25)";
  g.lineWidth = 1;
  for (let i = 0; i < 512; i += 12) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cityWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 64, 128);
  for (let y = 4; y < 128; y += 10) {
    for (let x = 4; x < 64; x += 12) {
      if (Math.random() < 0.6) {
        g.fillStyle = Math.random() < 0.7 ? "#ffc75a" : "#7ef0e0";
        g.fillRect(x, y, 6, 6);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
