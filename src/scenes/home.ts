import * as THREE from "three";
import { Palette } from "../config/palette";
import { Npc } from "../actors/npc";
import { guitarrita } from "../actors/props";
import { Candles, Marigolds, PapelPicado, PetalDrift, type Updatable, bench } from "../engine/decor";
import { batchStatic, box, cyl, flowerPot, glow, mat, plaster, sphere } from "../engine/kit";
import { CollisionWorld } from "../engine/physics";
import { portraitTexture, signTexture, tileTexture, woodTexture } from "../engine/textures";
import { MELODIES } from "../data/melodies";
import { ENDINGS, resolveEnding } from "../systems/endings";
import type { GameContext, GameScene, Interactable, MusicTarget } from "./types";
import { disposeScene } from "./types";

/**
 * Casa Altamar — the family home on the night of the celebration.
 * Room: x ∈ [-6, 6], z ∈ [-4.5, 4.5], ceiling 3.6 m. Ofrenda on the north wall.
 */
export function buildHome(ctx: GameContext): GameScene {
  /** Coming home at dawn, after the Quiet Quarter. */
  const dawn = ctx.state.has("final_choice_made");
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(dawn ? 0x8a6a8a : Palette.twilightDeep);
  scene.fog = new THREE.Fog(dawn ? 0x6a4a5a : Palette.shadow, 14, 30);
  const world = new CollisionWorld();
  const updatables: Updatable[] = [];
  const statics = new THREE.Group();
  scene.add(statics);

  const W = 6;
  const D = 4.5;
  const H = 3.6;

  // ---------------------------------------------------------------- shell
  const floorTex = tileTexture();
  const floorM = mat(0xffffff, { map: floorTex, rough: 0.75 });
  box(statics, W * 2, 0.2, D * 2, floorM, 0, -0.1, 0, { tile: 1.6 });
  world.box([-W, -1, -D], [W, 0, D]);
  const wallLower = plaster(Palette.terracotta);
  const wallUpper = plaster(Palette.plasterWarm);
  const addWall = (cx: number, cz: number, w: number, d: number) => {
    box(statics, w, 1.1, d, wallLower, cx, 0.55, cz, { tile: 2.5 });
    box(statics, w, H - 1.1, d, wallUpper, cx, 1.1 + (H - 1.1) / 2, cz, { tile: 2.5 });
    box(statics, Math.max(w, 0.05) + 0.02, 0.08, Math.max(d, 0.05) + 0.02, mat(Palette.teal), cx, 1.12, cz); // painted dado rail
    world.boxAt(cx, H / 2, cz, w, H, d);
  };
  addWall(0, -D - 0.2, W * 2 + 0.8, 0.4); // north
  addWall(-W - 0.2, 0, 0.4, D * 2); // west
  addWall(W + 0.2, 0, 0.4, D * 2); // east (window cut is painted on)
  // south wall with the front door at x = 3.5
  addWall(-1.3, D + 0.2, 9.4, 0.4);
  addWall(5.6, D + 0.2, 1.6, 0.4);
  box(statics, 1.4, H - 2.5, 0.4, wallUpper, 4.1, 2.5 + (H - 2.5) / 2, D + 0.2);
  world.boxAt(4.1, 3.05, D + 0.2, 1.4, 1.1, 0.4);
  world.boxAt(4.1, 1.25, D + 0.45, 1.4, 2.5, 0.2); // the closed door itself
  // painted stencil border of flowers under the ceiling
  for (let x = -W + 0.4; x < W; x += 0.8) {
    sphere(statics, 0.07, mat(Palette.rose), x, H - 0.3, -D + 0.02, 1, 1, 0.3);
    sphere(statics, 0.05, mat(Palette.mustard), x + 0.4, H - 0.3, -D + 0.02, 1, 1, 0.3);
  }
  // ceiling + beams (no shadows from the ceiling so the key light reaches the room)
  const ceiling = box(statics, W * 2 + 0.8, 0.2, D * 2 + 0.8, plaster(Palette.plaster), 0, H + 0.1, 0, { tile: 3, cast: false });
  ceiling.castShadow = false;
  world.boxAt(0, H + 0.1, 0, W * 2 + 0.8, 0.2, D * 2 + 0.8);
  const beamM = mat(0xffffff, { map: woodTexture(), rough: 0.8 });
  for (let x = -5; x <= 5; x += 2) {
    const b = box(statics, 0.24, 0.26, D * 2, beamM, x, H - 0.13, 0, { tile: 1, cast: false });
    b.castShadow = false;
  }
  // door: wooden, with painted frame
  box(statics, 1.6, 2.7, 0.14, mat(Palette.teal), 4.1, 1.35, D - 0.02);
  box(statics, 1.3, 2.45, 0.12, mat(0xffffff, { map: woodTexture(), rough: 0.7 }), 4.1, 1.24, D - 0.06, { tile: 1 });
  sphere(statics, 0.06, mat(Palette.mustard, { metal: 0.7, rough: 0.3 }), 3.6, 1.2, D - 0.15);
  // window on the east wall: a glowing view of the street
  const view = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.6), new THREE.MeshBasicMaterial({ map: streetViewTexture(dawn), toneMapped: false }));
  view.position.set(W - 0.01, 1.85, -2.2);
  view.rotation.y = -Math.PI / 2;
  scene.add(view);
  box(statics, 0.18, 1.85, 1.75, mat(Palette.teal), W - 0.02, 1.85, -2.2);
  for (const s of [-1, 1]) box(statics, 0.1, 1.7, 0.45, mat(Palette.rose), W - 0.08, 1.85, -2.2 + s * 1.1);
  box(statics, 0.4, 0.08, 1.9, mat(Palette.cream), W - 0.2, 0.98, -2.2);

  // ---------------------------------------------------------------- the ofrenda
  const ofr = new THREE.Group();
  statics.add(ofr);
  const tiers = [
    { w: 3.8, h: 0.7, d: 1.3, z: -3.85, cloth: Palette.rose },
    { w: 3.0, h: 1.3, d: 0.9, z: -4.05, cloth: Palette.teal },
    { w: 2.1, h: 1.9, d: 0.5, z: -4.25, cloth: Palette.violet },
  ];
  for (const t of tiers) {
    box(ofr, t.w, t.h, t.d, mat(t.cloth, { rough: 0.95 }), 0, t.h / 2, t.z, { tile: 1 });
    box(ofr, t.w + 0.04, 0.12, t.d + 0.04, mat(Palette.cream), 0, t.h - 0.04, t.z); // lace edge
    for (let x = -t.w / 2 + 0.15; x < t.w / 2; x += 0.3) sphere(ofr, 0.05, mat(Palette.cream), x, t.h - 0.16, t.z + t.d / 2 + 0.01, 1, 1.2, 0.3);
  }
  world.box([-1.95, 0, -D], [1.95, 1.95, -3.18]);
  // photographs
  const frames: [number, number, number, number, number, number][] = [
    [-1.15, 1.3, -3.85, Palette.cobalt, Palette.woodDark, 0],
    [-0.4, 1.3, -3.85, Palette.adobe, Palette.shadow, 1],
    [0.45, 1.3, -3.85, Palette.leaf, Palette.wood, 2],
    [1.2, 1.3, -3.85, Palette.mustard, Palette.terracottaDark, 3],
    [-0.65, 1.9, -4.1, Palette.sky, Palette.shadow, 4],
    [0.7, 1.9, -4.1, Palette.pink, Palette.woodDark, 5],
  ];
  for (const [x, y, z, bg, fig, v] of frames) photo(ofr, x, y, z, portraitTexture(bg, fig, v), 0.38);
  const celestinaFrame = photo(ofr, 0, 2.0, -4.15, portraitTexture(Palette.plaster, Palette.shadow, 7, true), 0.55, true);
  // the frame that appears at the end, if Amalia came home too
  const amaliaFrame = photo(scene, 0.62, 2.32, -4.2, portraitTexture(0xc3b2ee, Palette.shadow, 8), 0.36, true);
  // sugar-skull ornaments, bread, cups
  for (let i = 0; i < 6; i++) {
    const x = -1.6 + i * 0.64;
    const c = [Palette.rose, Palette.teal, Palette.mustard, Palette.violet, Palette.sky, Palette.orange][i];
    sphere(ofr, 0.1, mat(Palette.cream, { rough: 0.5 }), x, 0.8, -3.32, 1, 0.95, 0.9);
    sphere(ofr, 0.03, mat(c), x - 0.04, 0.82, -3.23);
    sphere(ofr, 0.03, mat(c), x + 0.04, 0.82, -3.23);
    sphere(ofr, 0.022, mat(Palette.shadow), x - 0.04, 0.82, -3.215);
    sphere(ofr, 0.022, mat(Palette.shadow), x + 0.04, 0.82, -3.215);
  }
  for (const x of [-1.4, 1.4]) {
    sphere(ofr, 0.2, mat(Palette.adobe, { rough: 0.7 }), x, 1.3, -3.85, 1, 0.55, 1);
    for (let k = 0; k < 3; k++) sphere(ofr, 0.04, mat(Palette.terracottaDark), x + (k - 1) * 0.1, 1.42, -3.85, 1.6, 0.6, 0.6);
  }
  cyl(ofr, 0.06, 0.05, 0.14, mat(Palette.terracotta), 0.9, 0.77, -3.4, 10);
  cyl(ofr, 0.06, 0.05, 0.14, mat(Palette.terracotta), -0.9, 0.77, -3.4, 10);
  // marigolds: heaps, arch, and the petal path from the door to the altar
  const mg = new Marigolds();
  mg.heap(0, 0.72, -3.55, 3.4, 0.4, 70, 0.1).heap(0, 1.32, -3.78, 2.6, 0.25, 40, 0.08).heap(0, 1.92, -4.2, 1.8, 0.2, 25, 0.06);
  mg.arc(new THREE.Vector3(0, 2.0, -4.05), 2.0, 0, Math.PI, 46, "z", 1.5);
  mg.heap(-2.3, 0.05, -3.7, 0.6, 0.6, 20, 0.3).heap(2.3, 0.05, -3.7, 0.6, 0.6, 20, 0.3);
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const x = THREE.MathUtils.lerp(3.8, 0, t) + Math.sin(t * 6) * 0.4;
    const z = THREE.MathUtils.lerp(3.6, -2.9, t);
    mg.add(x + (Math.random() - 0.5) * 0.3, 0.02, z + (Math.random() - 0.5) * 0.3, 0.6);
    mg.add(x + (Math.random() - 0.5) * 0.4, 0.02, z + (Math.random() - 0.5) * 0.3, 0.5);
  }
  mg.build(0.55);
  scene.add(mg.group);
  const candles = new Candles();
  for (let i = 0; i < 9; i++) candles.add(-1.7 + i * 0.42, 0.7, -3.3 + (i % 2) * 0.12, 0.2 + (i % 3) * 0.08);
  for (let i = 0; i < 6; i++) candles.add(-1.3 + i * 0.52, 1.3, -3.66, 0.18 + (i % 2) * 0.1);
  for (let i = 0; i < 4; i++) candles.add(-0.9 + i * 0.6, 1.9, -4.05, 0.2);
  candles.cluster(-2.4, 0, -3.3, 5, 0.25).cluster(2.4, 0, -3.3, 5, 0.25);
  candles.cluster(-1.6, 0.8, 0.8, 3, 0.15); // dining table
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  const papel = new PapelPicado();
  papel.line(new THREE.Vector3(-2.2, 3.1, -4.4), new THREE.Vector3(2.2, 3.1, -4.4), 0.35, 0.5);
  papel.line(new THREE.Vector3(-W + 0.1, 3.3, -3), new THREE.Vector3(W - 0.1, 3.3, 1.5), 0.6, 0.6, 2);
  papel.line(new THREE.Vector3(-W + 0.1, 3.3, 2.5), new THREE.Vector3(W - 0.1, 3.3, -1), 0.6, 0.6, 5);
  papel.build();
  scene.add(papel.group);
  updatables.push(papel.update);

  // ---------------------------------------------------------------- furniture
  // dining table with chairs, cloth and pan dulce
  const tbl = new THREE.Group();
  statics.add(tbl);
  box(tbl, 2.2, 0.08, 1.2, mat(0xffffff, { map: woodTexture() }), -1.6, 0.78, 0.8, { tile: 1 });
  box(tbl, 2.3, 0.04, 1.3, mat(Palette.cream), -1.6, 0.83, 0.8);
  box(tbl, 2.32, 0.18, 0.02, mat(Palette.rose), -1.6, 0.74, 1.45);
  box(tbl, 2.32, 0.18, 0.02, mat(Palette.rose), -1.6, 0.74, 0.15);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(tbl, 0.1, 0.76, 0.1, mat(Palette.woodDark), -1.6 + sx * 0.95, 0.38, 0.8 + sz * 0.45);
  for (const [cx, cz, ry] of [
    [-2.2, 1.75, 0],
    [-1.0, 1.75, 0],
    [-2.2, -0.15, Math.PI],
    [-1.0, -0.15, Math.PI],
  ]) chair(tbl, cx, cz, ry);
  sphere(tbl, 0.28, mat(Palette.teal, { rough: 0.4 }), -1.3, 0.92, 0.85, 1, 0.4, 1);
  for (let i = 0; i < 4; i++) sphere(tbl, 0.09, mat([Palette.orange, Palette.lime, Palette.scarlet, Palette.mustard][i]), -1.42 + i * 0.08, 1.0, 0.8 + (i % 2) * 0.1);
  for (let i = 0; i < 3; i++) sphere(tbl, 0.11, mat(Palette.adobe), -2.0 + i * 0.16, 0.92, 0.75, 1, 0.6, 1);
  world.box([-2.75, 0, 0.2], [-0.45, 0.9, 1.4]);
  // rug under the table
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.4), mat(0xffffff, { map: rugTexture(), rough: 1 }));
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(-1.6, 0.006, 0.8);
  rug.receiveShadow = true;
  scene.add(rug);

  // painted cabinet (Celestina's portrait) on the west wall
  const cab = new THREE.Group();
  statics.add(cab);
  box(cab, 0.6, 2.0, 1.5, mat(Palette.teal, { rough: 0.7 }), -W + 0.3, 1.0, -1.4, { tile: 1 });
  for (let i = 0; i < 3; i++) {
    box(cab, 0.05, 0.42, 1.3, mat(Palette.tealLight), -W + 0.62, 0.4 + i * 0.55, -1.4);
    sphere(cab, 0.04, mat(Palette.mustard, { metal: 0.6 }), -W + 0.67, 0.4 + i * 0.55, -1.4);
  }
  for (let i = 0; i < 7; i++) sphere(cab, 0.06, mat([Palette.rose, Palette.mustard, Palette.cream][i % 3]), -W + 0.62, 1.85, -1.95 + i * 0.18, 0.4, 1, 1);
  box(cab, 0.7, 0.1, 1.6, mat(Palette.rose), -W + 0.32, 2.03, -1.4);
  flowerPot(statics, -W + 0.32, 2.08, -1.0, Palette.marigold, 0.8);
  world.box([-W, 0, -2.2], [-W + 0.65, 2.0, -0.6]);

  // side table with Celestina's music box, under the window
  cyl(statics, 0.5, 0.5, 0.06, mat(0xffffff, { map: woodTexture() }), W - 1.0, 0.8, -1.1, 20);
  cyl(statics, 0.06, 0.12, 0.78, mat(Palette.woodDark), W - 1.0, 0.39, -1.1, 10);
  world.boxAt(W - 1.0, 0.45, -1.1, 0.9, 0.9, 0.9);
  const musicBox = new THREE.Group();
  musicBox.position.set(W - 1.0, 0.83, -1.1);
  musicBox.rotation.y = -0.6;
  scene.add(musicBox);
  box(musicBox, 0.32, 0.16, 0.22, mat(Palette.mustard, { rough: 0.4, metal: 0.3 }), 0, 0.08, 0);
  for (let i = 0; i < 5; i++) sphere(musicBox, 0.022, mat(Palette.marigold, { emissive: Palette.marigoldDeep, emissiveIntensity: 0.6 }), -0.12 + i * 0.06, 0.08, 0.112, 1, 1, 0.4);
  const lid = new THREE.Group();
  lid.position.set(0, 0.16, -0.11);
  musicBox.add(lid);
  box(lid, 0.33, 0.04, 0.23, mat(Palette.scarlet, { rough: 0.4 }), 0, 0.02, 0.11);
  cyl(musicBox, 0.012, 0.012, 0.12, mat(Palette.shadow, { metal: 0.7 }), 0.2, 0.08, 0, 6).rotation.z = Math.PI / 2;
  const tinyDancer = sphere(musicBox, 0.03, mat(Palette.rose), 0, 0.2, 0, 1, 1.6, 1);
  tinyDancer.visible = false;

  // Nico's bed and his guitarrita
  box(statics, 1.3, 0.45, 2.2, mat(Palette.woodDark), -W + 0.9, 0.23, 3.25, { tile: 1 });
  box(statics, 1.25, 0.2, 2.1, mat(0xffffff, { map: sarapeTexture(), rough: 1 }), -W + 0.9, 0.55, 3.25, { tile: 2.1 });
  sphere(statics, 0.32, mat(Palette.cream), -W + 0.9, 0.7, 4.0, 1.3, 0.45, 0.8);
  box(statics, 1.3, 1.0, 0.12, mat(Palette.woodDark), -W + 0.9, 0.6, 4.35);
  world.box([-W, 0, 2.1], [-W + 1.6, 0.7, 4.5]);
  const guitar = guitarrita();
  guitar.position.set(-W + 1.75, 0.38, 2.4);
  guitar.rotation.set(0, Math.PI / 2 + 0.2, -0.32);
  guitar.scale.setScalar(1.15);
  scene.add(guitar);
  // the plaza poster above the bed
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), mat(0xffffff, { map: signTexture(["TONIGHT!", "Young Musicians", "of the Calle", "de las Velas", "— 9 pm —", "Nicko Altamarr"], Palette.mustard, Palette.shadow), rough: 0.9 }));
  poster.position.set(-2.6, 1.9, D - 0.01);
  poster.rotation.y = Math.PI;
  scene.add(poster);

  // shelves, pots, plants
  box(statics, 2.2, 0.08, 0.35, mat(Palette.woodDark), 2.6, 2.3, -D + 0.18);
  for (let i = 0; i < 5; i++) cyl(statics, 0.09 + (i % 2) * 0.04, 0.07, 0.22 + (i % 3) * 0.06, mat([Palette.terracotta, Palette.cobalt, Palette.mustard, Palette.teal, Palette.rose][i]), 1.8 + i * 0.4, 2.45, -D + 0.18, 10);
  flowerPot(statics, -W + 0.5, 0, -3.9, Palette.marigold, 1.5);
  flowerPot(statics, W - 0.5, 0, 3.9, Palette.rose, 1.5);
  flowerPot(statics, W - 0.5, 0, -3.9, Palette.marigold, 1.3);
  world.boxAt(-W + 0.5, 0.4, -3.9, 0.7, 0.8, 0.7);
  world.boxAt(W - 0.5, 0.4, 3.9, 0.7, 0.8, 0.7);
  world.boxAt(W - 0.5, 0.4, -3.9, 0.7, 0.8, 0.7);
  bench(statics, 0.5, 3.9, Math.PI, 2.0);
  world.boxAt(0.5, 0.45, 3.9, 2.0, 0.9, 0.6);
  // hanging lamp over the table
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(Palette.mustard, { side: THREE.DoubleSide, rough: 0.5 }));
  lamp.rotation.x = Math.PI;
  lamp.position.set(-1.6, 2.6, 0.8);
  scene.add(lamp);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glow(Palette.candleHot, 4));
  bulb.position.set(-1.6, 2.55, 0.8);
  scene.add(bulb);
  cyl(scene, 0.01, 0.01, 1.0, mat(Palette.shadow), -1.6, 3.1, 0.8, 4);

  // ---------------------------------------------------------------- light
  scene.add(dawn ? new THREE.HemisphereLight(0xffd8c0, Palette.terracottaDark, 1.15) : new THREE.HemisphereLight(Palette.duskViolet, Palette.terracottaDark, 0.95));
  const key = new THREE.DirectionalLight(dawn ? 0xffd2a0 : Palette.candleHot, 1.6);
  key.position.set(3, 7, 4);
  key.target.position.set(-1, 0, -1);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 7;
  key.shadow.camera.bottom = -7;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const altarLight = new THREE.PointLight(Palette.candle, 9, 9, 1.6);
  altarLight.position.set(0, 1.6, -2.6);
  scene.add(altarLight);
  const tableLight = new THREE.PointLight(Palette.candleHot, 6, 7, 1.6);
  tableLight.position.set(-1.6, 2.3, 0.8);
  scene.add(tableLight);
  const windowLight = new THREE.PointLight(dawn ? 0xffc88a : Palette.moon, dawn ? 7 : 3, 7, 1.6);
  windowLight.position.set(W - 1.0, 2.0, -2.2);
  scene.add(windowLight);
  updatables.push((_dt, t) => {
    altarLight.intensity = 9 + Math.sin(t * 9) * 0.6 + Math.sin(t * 17) * 0.4;
  });
  const motes = new PetalDrift(40, new THREE.Box3(new THREE.Vector3(-5, 0.4, -4), new THREE.Vector3(5, 3.2, 4)), 0.07, new THREE.Vector3(0.05, 0.03, 0.02));
  (motes.points.material as THREE.PointsMaterial).color.set(Palette.candleHot);
  scene.add(motes.points);
  updatables.push(motes.update);

  // ---------------------------------------------------------------- characters
  const abuelaAt = dawn ? new THREE.Vector3(1.9, 0, -1.9) : new THREE.Vector3(2.5, 0, -2.5);
  const abuela = new Npc(ctx.assets.character("abuela_ines"), { id: "abuela", name: "Abuela Inés", position: abuelaAt, yaw: -2.3, base: dawn && !ctx.state.has("abuela_dawn_talked") ? "Sad" : "Idle" });
  scene.add(abuela.root);
  world.boxAt(abuelaAt.x, 0.8, abuelaAt.z, 0.7, 1.6, 0.7, { noCamera: true });
  if (dawn) {
    // the chair she sat up in all night, and her shawl
    chair(statics, 2.5, -1.3, Math.PI * 0.8);
    world.boxAt(2.5, 0.5, -1.3, 0.6, 1.0, 0.6, { noCamera: true });
  }

  // ---------------------------------------------------------------- interactions
  const st = ctx.state;
  const guitarVisible = () => (guitar.visible = !st.hasItem("guitarrita"));
  guitarVisible();
  const portraitMat = (celestinaFrame.userData.picture as THREE.Mesh).material as THREE.MeshStandardMaterial;
  const refreshPortrait = () => {
    portraitMat.emissive.set(st.hasItem("memory_portrait") ? Palette.candle : 0x000000);
    portraitMat.emissiveIntensity = st.hasItem("memory_portrait") ? 0.25 : 0;
    // once the song is sung whole, Celestina's portrait comes back; Amalia's appears beside it if she made peace
    const done = st.has("game_complete");
    if (done && !portraitMat.userData.restored) {
      portraitMat.userData.restored = true;
      portraitMat.map = portraitTexture(Palette.mustard, Palette.shadow, 7);
      portraitMat.needsUpdate = true;
    }
    const ending = resolveEnding(st);
    amaliaFrame.visible = done && !!ending && ENDINGS[ending].amaliaFrame;
  };
  refreshPortrait();

  const interactables: Interactable[] = [
    { id: "abuela", position: abuela.position, radius: 2.3, label: "Talk to Abuela Inés", action: () => ctx.talk(dawn ? "abuela_dawn" : "abuela", abuela), marker: 2.05, npc: abuela },
    { id: "ofrenda", position: new THREE.Vector3(0, 0, -3.0), radius: 1.9, label: "Look at the ofrenda", action: () => ctx.talk("ofrenda"), marker: 2.6 },
    {
      id: "cabinet",
      position: new THREE.Vector3(-W + 0.8, 0, -1.4),
      radius: 1.6,
      label: () => (st.hasItem("memory_portrait") ? "Open the cabinet" : "Search the painted cabinet"),
      action: () => ctx.talk("cabinet"),
      marker: 2.3,
      enabled: () => st.has("talked_abuela") || st.hasItem("memory_portrait"),
    },
    {
      id: "music_box",
      position: new THREE.Vector3(W - 1.0, 0, -1.1),
      radius: 1.7,
      label: "Wind Celestina's music box",
      action: () => ctx.talk("music_box"),
      marker: 1.35,
      enabled: () => st.has("talked_abuela"),
    },
    {
      id: "guitar",
      position: new THREE.Vector3(-W + 1.75, 0, 2.4),
      radius: 1.6,
      label: "Take your guitarrita",
      action: () => ctx.talk("guitar"),
      marker: 1.2,
      enabled: () => !st.hasItem("guitarrita"),
    },
    { id: "poster", position: new THREE.Vector3(-2.6, 0, D - 0.6), radius: 1.5, label: "Read the poster", action: () => ctx.talk("poster"), marker: 0 },
    { id: "window", position: new THREE.Vector3(W - 0.7, 0, -2.4), radius: 1.3, label: "Look out of the window", action: () => ctx.talk("window"), marker: 0 },
    { id: "door", position: new THREE.Vector3(4.1, 0, D - 0.5), radius: 1.6, label: "Go out to the street", action: () => ctx.talk("home_door"), marker: 2.8 },
  ];

  let lidOpen = 0;
  updatables.push((dt, t) => {
    lid.rotation.x = THREE.MathUtils.damp(lid.rotation.x, -1.6 * lidOpen, 6, dt);
    tinyDancer.visible = lidOpen > 0.5;
    tinyDancer.rotation.y = t * 3;
  });

  const playMusicBox = () => {
    lidOpen = 1;
    ctx.camera.setFocus(musicBox.position);
    const melody = MELODIES.music_box_phrase;
    ctx.audio.phrase(melody.notes, "musicbox", 0.55);
    ctx.hint(`The music box plays: <b>${melody.notes.join(" · ")}</b>`, 4);
    window.setTimeout(() => {
      ctx.camera.setFocus(null);
      const first = st.learn("music_box_phrase");
      st.addItem("song_music_box");
      if (first) ctx.hint(`Celestina's Phrase is in your journal. With your guitarrita raised (<kbd>${ctx.key("instrument")}</kbd>), you can play any tune you've learned.`, 7);
      window.setTimeout(() => (lidOpen = 0), 2500);
    }, melody.notes.length * 550 + 600);
  };

  const hooks: Record<string, () => void> = {
    "musicbox:play": playMusicBox,
    "musicbox:replay": playMusicBox,
    "door:street": () => ctx.goTo("street", "from_home"),
    "ending:frames": () => refreshPortrait(),
  };
  const musicTargets: MusicTarget[] = dawn
    ? [
        {
          id: "ofrenda",
          position: new THREE.Vector3(0, 0, -2.6),
          radius: 3.2,
          melody: "whole_song",
          cond: { flag: "abuela_dawn_talked" },
          solved: () => st.has("game_complete"),
          onSolved: () => ctx.event("ending:play"),
          onNotReady: () => ctx.hint("Abuela's dozing in her chair. Wake her gently — talk to her first."),
        },
      ]
    : [];
  const offFlag = st.events.on("flag", (e) => {
    if (e.flag === "abuela_dawn_talked" && e.value) abuela.setBase("Idle");
    if (e.flag === "game_complete") refreshPortrait();
  });
  const offItem = st.events.on("itemAdded", (e) => {
    if (e.id === "guitarrita") guitarVisible();
    if (e.id === "memory_portrait") refreshPortrait();
  });

  batchStatic(statics);

  return {
    id: "home",
    scene,
    world,
    interactables,
    musicTargets,
    triggers: [],
    npcs: [abuela],
    spawns: {
      start: { pos: new THREE.Vector3(1.2, 0, 1.6), yaw: -2.88 },
      from_street: { pos: new THREE.Vector3(4.1, 0, 3.2), yaw: Math.PI },
    },
    env: { track: dawn ? "dawn" : "home", camera: "interior", killY: -10, bloom: 0.5, exposure: dawn ? 1.12 : 1.05 },
    updatables,
    hooks,
    hints: () => {
      if (!dawn) return [];
      if (!st.has("abuela_dawn_talked")) return ["Abuela Inés is asleep in her chair by the ofrenda. Talk to her."];
      return [`Stand in front of the ofrenda, raise your guitarrita (<kbd>${ctx.key("instrument")}</kbd>) and play the whole song: 3 2 1 2 3 6 7 6 5 3 2 1.`];
    },
    onEnter: () => {
      if (!st.has("intro_card")) {
        st.set("intro_card");
        ctx.chapterCard("Chapter I", "Casa Altamar", "The night the remembered come home.");
      }
    },
    dispose: () => {
      offItem();
      offFlag();
      disposeScene(scene);
    },
  };
}

function photo(parent: THREE.Object3D, x: number, y: number, z: number, tex: THREE.Texture, s: number, ornate = false): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.x = -0.12;
  parent.add(g);
  box(g, s * 0.86, s * 1.08, 0.05, mat(ornate ? Palette.mustard : Palette.woodDark, { metal: ornate ? 0.6 : 0, rough: 0.5 }), 0, s * 0.54, 0);
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.68, s * 0.88), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  pic.position.set(0, s * 0.54, 0.03);
  pic.userData.static = false;
  g.add(pic);
  g.userData.picture = pic;
  if (ornate) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      sphere(g, 0.035, mat(Palette.marigold, { emissive: Palette.marigoldDeep, emissiveIntensity: 0.5 }), Math.cos(a) * s * 0.5, s * 0.54 + Math.sin(a) * s * 0.6, 0.04);
    }
  }
  return g;
}

function chair(parent: THREE.Object3D, x: number, z: number, ry: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  parent.add(g);
  const wood = mat(Palette.wood);
  box(g, 0.5, 0.06, 0.5, mat(Palette.mustard), 0, 0.48, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.05, 0.48, 0.05, wood, sx * 0.21, 0.24, sz * 0.21);
  box(g, 0.5, 0.5, 0.05, wood, 0, 0.75, 0.23);
  box(g, 0.42, 0.08, 0.06, mat(Palette.rose), 0, 0.95, 0.23);
}

function canvasTex(w: number, hgt: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = hgt;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Striped woven blanket. */
function sarapeTexture(): THREE.Texture {
  const cols = ["#C8352B", "#F2B134", "#1F7A78", "#F4E7CE", "#7E3FB0", "#E4572E", "#2A5FA8", "#F06292"];
  return canvasTex(
    256,
    256,
    (g) => {
      let y = 0;
      let i = 0;
      while (y < 256) {
        const hgt = 6 + ((i * 37) % 22);
        g.fillStyle = cols[i % cols.length];
        g.fillRect(0, y, 256, hgt);
        if (i % 3 === 0) {
          g.fillStyle = "rgba(255,255,255,0.35)";
          for (let x = 0; x < 256; x += 12) g.fillRect(x, y + hgt / 2 - 1, 6, 2);
        }
        y += hgt;
        i++;
      }
    },
    true,
  );
}

function rugTexture(): THREE.Texture {
  return canvasTex(256, 192, (g) => {
    g.fillStyle = "#7E3FB0";
    g.fillRect(0, 0, 256, 192);
    g.fillStyle = "#F2B134";
    g.fillRect(12, 12, 232, 168);
    g.fillStyle = "#C8352B";
    g.fillRect(24, 24, 208, 144);
    g.fillStyle = "#F4E7CE";
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(48 + i * 32, 96);
      g.lineTo(64 + i * 32, 60);
      g.lineTo(80 + i * 32, 96);
      g.lineTo(64 + i * 32, 132);
      g.closePath();
      g.fill();
    }
  });
}

/** What Nico sees through the window: the glowing street. */
function streetViewTexture(dawn = false): THREE.Texture {
  return canvasTex(256, 272, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 272);
    sky.addColorStop(0, dawn ? "#4A5A9A" : "#1B1F4A");
    sky.addColorStop(0.6, dawn ? "#E8A0A0" : "#3A2A6A");
    sky.addColorStop(1, dawn ? "#FFD08A" : "#C8577A");
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 272);
    const houses = ["#E36A7A", "#F2B134", "#3FB7B0", "#D99A6C", "#7E3FB0"];
    for (let i = 0; i < 6; i++) {
      g.fillStyle = houses[i % houses.length];
      const hh = 90 + ((i * 53) % 70);
      g.fillRect(i * 46 - 10, 272 - hh, 44, hh);
      g.fillStyle = "#FFD27A";
      g.fillRect(i * 46 + 4, 272 - hh + 20, 12, 16);
      g.fillRect(i * 46 + 20, 272 - hh + 50, 12, 16);
    }
    for (let k = 0; k < 3; k++) {
      for (let x = 0; x < 256; x += 14) {
        g.fillStyle = ["#FFE3A3", "#FF9A1F", "#F06292", "#3FB7B0"][(x / 14 + k) % 4];
        const y = 90 + k * 40 + Math.sin(x / 40) * 14;
        g.beginPath();
        g.arc(x, y, 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    // window cross bars
    g.fillStyle = "#1F7A78";
    g.fillRect(124, 0, 8, 272);
    g.fillRect(0, 132, 256, 8);
  });
}

