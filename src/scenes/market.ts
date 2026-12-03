import * as THREE from "three";
import { FestiveColours, Palette } from "../config/palette";
import { accordion, drum, guitarrita } from "../actors/props";
import { Candles, Marigolds, PapelPicado, PetalDrift, StringLights, building, paperLantern, stall } from "../engine/decor";
import { batchStatic, box, crate, cyl, flowerPot, mat, plaster, sphere } from "../engine/kit";
import { cobbleTexture, glowTexture, signTexture } from "../engine/textures";
import { addNpc, boundary, district, exitArch, floor, glowPickup, motes, pointLight, railing, signpost, talkTo, tintCloth } from "./cityKit";
import type { GameContext, GameScene, Interactable, MusicTarget, Trigger } from "./types";
import { disposeScene } from "./types";

/** Crate symbols for the tuning-peg search; the rosette one holds the peg. */
export const MARKET_CRATES = ["sun", "rosette", "moon", "star"] as const;

/**
 * Mercado de los Ecos — the first district of the City and its hub. A warm,
 * crowded market of spirit-made crafts and instruments under saffron and
 * teal awnings, with the Árbol de los Instrumentos at its heart. Exits lead
 * to the Plaza (east), the Garden (north-west) and the Bridges (north-east);
 * the gondola (south) returns to the Petal Landing.
 */
export function buildMarket(ctx: GameContext): GameScene {
  const st = ctx.state;
  const d = district({
    sky: { top: 0x120b2e, mid: 0x3d1f5c, horizon: 0xd0603a, glow: 0xffa040, stars: 0xfff0dd },
    fog: 0x3a1f40,
    fogDensity: 0.016,
    hemi: [0xffb59a, 0x3a1f4a, 1.05],
    key: { colour: 0xc6d4ff, intensity: 0.85, pos: [-20, 32, 18], extent: 26 },
    moon: new THREE.Vector3(-120, 110, 260),
  });
  const { scene, world, statics, updatables } = d;

  // ---------------------------------------------------------------- ground
  const cob = cobbleTexture();
  floor(d, -18, -16, 18, 16, 0, mat(0xd9b89a, { map: cob, rough: 0.9 }), 0.4, 3);
  // saffron and teal inlaid paths crossing the square
  box(statics, 2.2, 0.02, 30, mat(Palette.mustard, { rough: 0.8 }), 0, 0.011, 0, { cast: false });
  box(statics, 34, 0.02, 2.2, mat(Palette.teal, { rough: 0.8 }), 0, 0.012, 2, { cast: false });

  // ---------------------------------------------------------------- the gondola station (south)
  floor(d, -3, 16, 3, 19, 0, plaster(Palette.terracottaDark), 0.6);
  const cabin = new THREE.Group();
  cabin.position.set(0, 0, 17.4);
  scene.add(cabin);
  const petalM = mat(Palette.marigold, { emissive: Palette.marigoldDeep, emissiveIntensity: 0.5, rough: 0.7 });
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), petalM);
    p.scale.set(0.45, 1.3, 0.2);
    const a = (i / 8) * Math.PI * 2;
    p.position.set(Math.cos(a) * 0.95, 1.4, Math.sin(a) * 0.95);
    p.rotation.y = -a;
    p.rotation.z = Math.cos(a) * 0.3;
    p.rotation.x = Math.sin(a) * 0.3;
    cabin.add(p);
  }
  cyl(cabin, 1.1, 0.8, 0.3, plaster(Palette.cream), 0, 0.15, 0, 16);
  cyl(cabin, 0.05, 0.05, 30, mat(Palette.shadow), 0, 16, 0, 4);
  world.boxAt(0, 1.2, 17.4, 2.4, 2.4, 2.4);
  const gondolaCable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 90, 4), mat(Palette.shadow));
  gondolaCable.position.set(0, 18, 60);
  gondolaCable.rotation.x = Math.PI / 2 - 0.35;
  scene.add(gondolaCable);
  railing(d, -18, 16, -3, 16, 0, Palette.marigoldDeep);
  railing(d, 3, 16, 18, 16, 0, Palette.marigoldDeep);
  boundary(d, -3.2, 19, 3.2, 19.4);
  boundary(d, -3.4, 16, -3.0, 19.4);
  boundary(d, 3.0, 16, 3.4, 19.4);
  updatables.push((_dt, t) => (cabin.rotation.y = Math.sin(t * 0.4) * 0.05));

  // ---------------------------------------------------------------- buildings ringing the market
  const ring: [number, number, number, number, number, number, 1 | -1 | 2 | -2][] = [
    // x, z, w, d, h, colour, face
    [-20.5, 13, 5, 6, 7, Palette.terracotta, 1],
    [-20.5, 1, 5, 18, 8.5, Palette.adobe, 1],
    [-20.5, -12, 5, 8, 7.5, Palette.mustard, 1],
    [20.5, 12, 5, 8, 7, Palette.teal, -1],
    [20.5, -1.5, 5, 3, 6.5, Palette.rose, -1],
    [-14, -19, 8, 5, 8, Palette.violet, 2],
    [0.5, -19, 7, 5, 9, Palette.orange, 2],
    [13.5, -19, 5, 5, 7, Palette.cobalt, 2],
  ];
  ring.forEach(([x, z, w, dd, h, colour, face], i) => {
    statics.add(building({ x, z, w, d: dd, h, wall: colour, trim: [Palette.mustard, Palette.teal, Palette.rose, Palette.cream][i % 4], door: Palette.woodDark, face, balcony: i % 2 === 0, roof: i % 3 === 1 ? "tile" : "flat", seed: 300 + i * 17, windowsLit: 0.8 }));
    world.boxAt(x, h / 2, z, w, h, dd);
  });
  boundary(d, -18.4, -16, -18, 16, 0, 9, true);
  boundary(d, 18, -16, 18.4, 16, 0, 9, true);

  // ---------------------------------------------------------------- Lucho's workshop (east)
  const shop = building({ x: 20.5, z: -8.5, w: 5, d: 8, h: 7, wall: Palette.cream, trim: Palette.teal, door: Palette.woodDark, face: -1, balcony: true, roof: "tile", seed: 911, windowsLit: 1 });
  statics.add(shop);
  world.boxAt(20.5, 3.5, -8.5, 5, 7, 8);
  // giant guitar sign above the door
  const sign = new THREE.Group();
  sign.position.set(17.7, 4.6, -8.5);
  sign.rotation.y = -Math.PI / 2;
  scene.add(sign);
  const bigGuitar = guitarrita();
  bigGuitar.scale.setScalar(4.2);
  bigGuitar.rotation.z = 0.5;
  sign.add(bigGuitar);
  const shopSign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), new THREE.MeshStandardMaterial({ map: signTexture(["LUCHO", "luthier · since 1890"], Palette.teal, Palette.cream, 512, 160), emissive: 0xffffff, emissiveMap: signTexture(["LUCHO", "luthier · since 1890"], Palette.teal, Palette.cream, 512, 160), emissiveIntensity: 0.35 }));
  shopSign.position.set(0, -1.4, 0.3);
  sign.add(shopSign);
  // awning, workbench with Amparo's unfinished guitar, hanging instruments
  box(statics, 1.8, 0.1, 6, mat(Palette.teal), 16.9, 2.8, -8.5);
  for (let k = 0; k < 6; k++) box(statics, 1.82, 0.11, 0.5, mat(Palette.cream), 16.9, 2.8, -11 + k);
  for (const z of [-11.4, -5.6]) cyl(statics, 0.06, 0.06, 2.8, mat(Palette.woodDark), 16.1, 1.4, z, 6);
  world.boxAt(16.1, 1.4, -11.4, 0.2, 2.8, 0.2, { noCamera: true });
  world.boxAt(16.1, 1.4, -5.6, 0.2, 2.8, 0.2, { noCamera: true });
  const bench = new THREE.Group();
  bench.position.set(15.4, 0, -12.4);
  statics.add(bench);
  box(bench, 2.2, 0.12, 0.9, mat(Palette.wood), 0, 0.9, 0, { tile: 1 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(bench, 0.1, 0.9, 0.1, mat(Palette.woodDark), sx * 0.95, 0.45, sz * 0.35);
  world.boxAt(15.4, 0.5, -12.4, 2.2, 1.0, 0.9);
  const amparo = guitarrita();
  amparo.scale.setScalar(2.2);
  amparo.position.set(15.4, 1.02, -12.4);
  amparo.rotation.set(-Math.PI / 2, 0, 0.3);
  scene.add(amparo);
  const amparoGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(Palette.candle), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  amparoGlow.position.set(15.4, 1.4, -12.4);
  amparoGlow.scale.setScalar(2.4);
  scene.add(amparoGlow);
  for (let i = 0; i < 5; i++) {
    const g = guitarrita();
    g.scale.setScalar(1.5);
    g.position.set(17.85, 1.3 + (i % 2) * 0.9, -11 + i * 1.2);
    g.rotation.y = -Math.PI / 2;
    scene.add(g);
  }
  pointLight(d, 15.5, 2.6, -9, Palette.candle, 14, 10);

  // ---------------------------------------------------------------- the arcade (west) and its rooftop route
  const arcade = new THREE.Group();
  statics.add(arcade);
  const roofTop = 3.6;
  // roof slab with a gap you must jump (z -1.0 .. 0.2)
  for (const [z0, z1] of [
    [-13, -1.0],
    [0.2, 11],
  ]) {
    box(arcade, 3.2, 0.4, z1 - z0, plaster(Palette.terracotta), -14.0, roofTop - 0.2, (z0 + z1) / 2, { tile: 2 });
    world.box([-15.6, roofTop - 0.4, z0], [-12.4, roofTop, z1]);
  }
  // painted arches along the front
  for (let z = -12; z <= 10; z += 2.75) {
    box(arcade, 0.45, roofTop - 0.4, 0.45, plaster(Palette.cream), -12.65, (roofTop - 0.4) / 2, z, { tile: 1 });
    world.boxAt(-12.65, (roofTop - 0.4) / 2, z, 0.5, roofTop - 0.4, 0.5);
  }
  box(arcade, 0.3, 0.5, 24, plaster(Palette.teal), -12.5, roofTop - 0.6, -1, { tile: 2 });
  // parapet at the back of the roof
  box(arcade, 0.3, 0.6, 24, plaster(Palette.cream), -15.7, roofTop + 0.3, -1, { tile: 2 });
  world.box([-16.0, roofTop, -13], [-15.6, roofTop + 1.4, 11], { noCamera: true });
  // under the arcade: instrument and pottery stalls
  for (let i = 0; i < 6; i++) {
    const z = -10.5 + i * 3.6;
    const tbl = new THREE.Group();
    tbl.position.set(-14.6, 0, z);
    arcade.add(tbl);
    box(tbl, 1.0, 0.8, 2.2, mat(Palette.wood), 0, 0.4, 0, { tile: 1 });
    for (let k = 0; k < 4; k++) {
      const col = FestiveColours[(i * 3 + k) % FestiveColours.length];
      if (i % 2) cyl(tbl, 0.14, 0.2, 0.4, mat(col, { rough: 0.7 }), 0, 1.0, -0.75 + k * 0.5, 10);
      else sphere(tbl, 0.17, mat(col), 0, 0.98, -0.75 + k * 0.5, 1, 0.8, 1);
    }
    world.boxAt(-14.6, 0.5, z, 1.0, 1.0, 2.2, { noCamera: true });
  }
  // the climb: crates → stacked crate → striped awning → arcade roof
  crate(statics, -10.6, 0, 8.8, 0.9, 0.2);
  world.boxAt(-10.6, 0.45, 8.8, 0.9, 0.9, 0.9, { noCamera: true });
  crate(statics, -11.4, 0, 7.6, 0.9, -0.1);
  crate(statics, -11.4, 0.9, 7.6, 0.9, 0.3);
  world.boxAt(-11.4, 0.9, 7.6, 0.9, 1.8, 0.9, { noCamera: true });
  const aw = new THREE.Group();
  aw.position.set(-11.75, 0, 6.2);
  statics.add(aw);
  box(aw, 1.3, 0.12, 1.4, mat(Palette.rose), 0, 2.66, 0);
  for (let k = 0; k < 4; k++) box(aw, 0.16, 0.13, 1.41, mat(Palette.cream), -0.48 + k * 0.32, 2.66, 0);
  for (const s of [-1, 1]) cyl(aw, 0.04, 0.04, 2.7, mat(Palette.woodDark), 0.55, 1.35, s * 0.6, 6);
  world.box([-12.4, 2.4, 5.5], [-11.1, 2.72, 6.9], { noCamera: true });
  // a rooftop gutter where the bone peg landed (north end of the roof)
  const pegRoof = glowPickup(d, -14.0, roofTop + 0.45, -11.6, 0xf4e7ce, () => !st.hasItem("tuning_peg_roof") && !st.has("lucho_pegs_given"), "peg");
  void pegRoof;
  const roofCandles = new Candles();
  roofCandles.cluster(-14.4, roofTop, -12.2, 4, 0.3).cluster(-14.0, roofTop, 9.8, 3, 0.25);
  flowerPot(statics, -15.1, roofTop, -12.3, Palette.marigold, 1.2);
  flowerPot(statics, -15.1, roofTop, 5, Palette.rose, 1.2);

  // ---------------------------------------------------------------- the instrument crates (peg search)
  const crateSyms: Record<string, (g: CanvasRenderingContext2D) => void> = {
    sun: (g) => {
      g.fillStyle = "#f2b134";
      g.beginPath();
      g.arc(64, 64, 22, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        g.fillRect(64 + Math.cos(a) * 30 - 3, 64 + Math.sin(a) * 30 - 3, 6, 6);
      }
    },
    rosette: (g) => {
      g.strokeStyle = "#3fb7b0";
      g.lineWidth = 6;
      for (const r of [16, 26, 36]) {
        g.beginPath();
        g.arc(64, 64, r, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = "#1b1f4a";
      g.beginPath();
      g.arc(64, 64, 11, 0, Math.PI * 2);
      g.fill();
    },
    moon: (g) => {
      g.fillStyle = "#cfe0ff";
      g.beginPath();
      g.arc(64, 64, 30, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#7a4a2c";
      g.beginPath();
      g.arc(78, 56, 26, 0, Math.PI * 2);
      g.fill();
    },
    star: (g) => {
      g.fillStyle = "#f06292";
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 14 : 34;
        g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      }
      g.fill();
    },
  };
  const crateInteractables: Interactable[] = [];
  MARKET_CRATES.forEach((sym, i) => {
    const z = -13.2 + i * 1.45;
    const x = -10.2;
    crate(statics, x, 0, z, 1.0, 0);
    world.boxAt(x, 0.5, z, 1.0, 1.0, 1.0, { noCamera: true });
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.fillStyle = "#7a4a2c";
    g.fillRect(0, 0, 128, 128);
    crateSyms[sym](g);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.72), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 }));
    plaque.position.set(x + 0.515, 0.5, z);
    plaque.rotation.y = Math.PI / 2;
    scene.add(plaque);
    crateInteractables.push({
      id: `crate_${sym}`,
      position: new THREE.Vector3(x + 0.6, 0, z),
      radius: 1.3,
      label: `Search the crate painted with a ${sym}`,
      action: () => ctx.talk(`crate_${sym}`),
      marker: 0,
      enabled: () => !(sym === "rosette" && (st.hasItem("tuning_peg_crates") || st.has("lucho_pegs_given"))),
    });
  });
  pointLight(d, -9.5, 2.5, -11.5, Palette.candle, 8, 8);

  // ---------------------------------------------------------------- Doña Quica's pastry stall
  stall(statics, 9.7, 8.2, -Math.PI / 2, Palette.pink, Palette.cream);
  world.box([9.1, 0, 6.8], [10.3, 1.0, 9.6]);
  for (let k = 0; k < 7; k++) sphere(statics, 0.13, mat(k % 2 ? Palette.mustard : Palette.pink, { rough: 0.6 }), 9.4, 1.03, 7.1 + k * 0.33, 1, 0.55, 1);
  pointLight(d, 8.5, 2.6, 8.2, Palette.candle, 9, 8);

  // ---------------------------------------------------------------- more stalls: crafts of the dead and the living
  const stalls: [number, number, number, number, number][] = [
    [5.5, -11.5, 0, Palette.teal, Palette.mustard],
    [-4.5, -11.5, 0, Palette.mustard, Palette.rose],
    [10.5, 0.5, -Math.PI / 2, Palette.violet, Palette.cream],
    [-7.5, 11.5, Math.PI, Palette.orange, Palette.teal],
    [6.5, 12.6, Math.PI, Palette.cobalt, Palette.mustard],
  ];
  for (const [x, z, r, a, b] of stalls) {
    stall(statics, x, z, r, a, b);
    const along = Math.abs(Math.sin(r)) > 0.5;
    world.boxAt(x, 0.5, z, along ? 1.2 : 2.8, 1.0, along ? 2.8 : 1.2);
    for (let k = 0; k < 5; k++) {
      const off = -1 + k * 0.5;
      const px = along ? x : x + off;
      const pz = along ? z + off : z;
      if (k % 2) cyl(statics, 0.12, 0.17, 0.32, mat(FestiveColours[(k + Math.round(x)) & 7], { rough: 0.7 }), px, 1.12, pz, 10);
      else sphere(statics, 0.14, mat(FestiveColours[(k * 3 + Math.round(z)) & 7]), px, 1.1, pz, 1, 0.8, 1);
    }
  }

  // ---------------------------------------------------------------- the Árbol de los Instrumentos (landmark)
  const tree = new THREE.Group();
  tree.position.set(0, 0, -2);
  scene.add(tree);
  const bark = mat(Palette.woodDark, { rough: 1 });
  cyl(tree, 0.55, 0.9, 6.5, bark, 0, 3.25, 0, 10);
  cyl(tree, 1.9, 2.1, 0.5, plaster(Palette.cream), 0, 0.25, 0, 24);
  world.boxAt(0, 0.4, -2, 3.6, 0.8, 3.6, { noCamera: true });
  world.boxAt(0, 3.5, -2, 1.4, 7, 1.4);
  const hung: THREE.Object3D[] = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const len = 3.2 + (i % 3) * 0.5;
    const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.22, len, 6), bark);
    branch.position.set(Math.cos(a) * len * 0.42, 5.2 + (i % 2) * 0.7, Math.sin(a) * len * 0.42);
    branch.rotation.set(Math.sin(a) * 1.0, 0, -Math.cos(a) * 1.0);
    tree.add(branch);
    const tip = new THREE.Vector3(Math.cos(a) * len * 0.82, 5.9 + (i % 2) * 0.7, Math.sin(a) * len * 0.82);
    const inst = i % 3 === 0 ? guitarrita() : i % 3 === 1 ? drum() : accordion();
    inst.scale.setScalar(i % 3 === 0 ? 2.0 : 1.6);
    inst.position.copy(tip).add(new THREE.Vector3(0, -1.4, 0));
    tree.add(inst);
    hung.push(inst);
    const lan = paperLantern(tree, tip.x * 0.7, tip.y - 0.4, tip.z * 0.7, FestiveColours[i % FestiveColours.length], 1.1);
    hung.push(lan);
  }
  const leaves = new Marigolds();
  for (let i = 0; i < 180; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1 + Math.random() * 2.6;
    leaves.add(Math.cos(a) * r, 6.2 + Math.random() * 1.6 - r * 0.2, Math.sin(a) * r, 1.6, i % 4 ? Palette.marigold : Palette.rose);
  }
  leaves.build(1.3);
  tree.add(leaves.group);
  updatables.push((_dt, t) => hung.forEach((h, i) => (h.rotation.z = Math.sin(t * 1.3 + i) * 0.08)));
  pointLight(d, 0, 4.5, -2, Palette.marigold, 22, 18);

  // ---------------------------------------------------------------- exits
  const triggers: Trigger[] = [
    exitArch(d, { id: "to_plaza", x: 17.6, z: 6, rotY: Math.PI / 2, colour: Palette.pink, title: "Plaza del Compás", sub: "music · dancing · the band", onEnter: () => ctx.goTo("plaza", "from_market") }),
    exitArch(d, { id: "to_garden", x: -8, z: -15.6, rotY: 0, colour: 0x8be0b0, title: "Jardín de las Ofrendas", sub: "a quiet garden", onEnter: () => ctx.goTo("garden", "from_market") }),
    exitArch(d, { id: "to_bridges", x: 7, z: -15.6, rotY: 0, colour: Palette.spiritViolet, title: "Barrio de los Puentes", sub: "bridges · lifts · the Archive", onEnter: () => ctx.goTo("bridges", "from_market") }),
  ];
  floor(d, 17.4, 3, 20, 9, 0, mat(0xd9b89a, { map: cob, rough: 0.9 }), 0.4, 3);
  boundary(d, 19.2, 3, 19.6, 9);
  boundary(d, 17.4, 2.6, 20, 3.0);
  boundary(d, 17.4, 9.0, 20, 9.4);
  for (const x of [-8, 7]) {
    floor(d, x - 2.4, -18.5, x + 2.4, -16, 0, mat(0xd9b89a, { map: cob, rough: 0.9 }), 0.4, 3);
    boundary(d, x - 2.6, -17.8, x + 2.6, -17.4);
  }
  // the bridges stair is visible beyond its arch, rising into the violet haze
  for (let i = 0; i < 10; i++) box(statics, 3.6, 0.3, 0.8, plaster(Palette.stone), 7, 0.15 + i * 0.3, -18.4 - i * 0.8, { tile: 1 });
  signpost(d, 2.8, 3.4, [
    ["Plaza del Compás", -0.3, Palette.pink],
    ["Jardín", 2.2, 0x8be0b0],
    ["Puentes · Archivo", 1.2, Palette.spiritViolet],
    ["Gondola", -1.7, Palette.marigold],
  ]);

  // ---------------------------------------------------------------- festive dressing
  const papel = new PapelPicado();
  for (let k = 0; k < 5; k++) papel.line(new THREE.Vector3(-17.5, 6.2, -12 + k * 6), new THREE.Vector3(17.5, 6.2, -10 + k * 6), 1.2, 0.6, k * 3);
  papel.build();
  scene.add(papel.group);
  updatables.push(papel.update);
  const lights = new StringLights();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    lights.line(new THREE.Vector3(0, 6.6, -2), new THREE.Vector3(Math.cos(a) * 15, 4.8, -2 + Math.sin(a) * 13), 0.8, 0.8);
  }
  lights.build(2.2);
  scene.add(lights.group);
  updatables.push(lights.update);
  const candles = new Candles();
  candles.cluster(-2.2, 0.5, -0.4, 4, 0.4).cluster(2.2, 0.5, -3.6, 4, 0.4).cluster(15.4, 1.0, -12.0, 3, 0.25);
  for (const [x, z] of [
    [-6, 15.2],
    [6, 15.2],
    [-17, -14.6],
    [16.6, 14.6],
  ])
    candles.cluster(x, 0, z, 5, 0.4);
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  roofCandles.build();
  scene.add(roofCandles.group);
  updatables.push(roofCandles.update);
  for (const [x, z, c] of [
    [-9, 4, Palette.rose],
    [9, -4, Palette.teal],
    [-4, 9, Palette.mustard],
    [5, -8, Palette.violet],
  ] as [number, number, number][]) {
    const l = paperLantern(scene, x, 5.2, z, c, 1.3);
    const ph = x + z;
    updatables.push((_dt, t) => (l.position.y = 5.2 + Math.sin(t * 0.9 + ph) * 0.12));
  }
  const petals = new PetalDrift(160, new THREE.Box3(new THREE.Vector3(-18, 0.3, -16), new THREE.Vector3(18, 8, 16)), 0.18);
  scene.add(petals.points);
  updatables.push(petals.update);
  motes(d, new THREE.Box3(new THREE.Vector3(-40, -20, 20), new THREE.Vector3(40, 30, 80)), 90, Palette.candle, 1.0, 0.5);
  for (const [x, y, z, c, i] of [
    [-13.5, 2.6, -4, Palette.candle, 9],
    [-13.5, 2.6, 6, Palette.candle, 9],
    [0, 3, 12, Palette.marigold, 10],
    [12, 3, 2, Palette.rose, 8],
  ] as [number, number, number, number, number][])
    pointLight(d, x, y, z, c, i, 12);

  // ---------------------------------------------------------------- characters
  const lucho = addNpc(ctx, d, "lucho", { id: "lucho", name: "Lucho", position: new THREE.Vector3(14.2, 0, -8.6), yaw: -Math.PI / 2, base: st.has("lucho_restored") ? "Play" : "Sad" });
  const quica = addNpc(ctx, d, "spirit_stout", { id: "quica", name: "Doña Quica", position: new THREE.Vector3(8.4, 0, 10.2), yaw: -2.2, base: "Idle" }, { tint: tintCloth(0.85, 0.05) });
  const pita = addNpc(ctx, d, "pita", { id: "pita", name: "Pita", position: new THREE.Vector3(-2.4, 0, 9.4), yaw: 2.6, base: st.has("met_pita") ? "Idle" : "Wave" });
  const busker = addNpc(ctx, d, "spirit_stout", { id: "busker", name: "Busker", position: new THREE.Vector3(-3.2, 0, -5.4), yaw: 0.6, base: "Play", facePlayer: false }, { tint: tintCloth(0.3) });
  busker.char.attach(accordion(), "chest", [0, -0.05, 0.22], [0, 0, 0]);
  const vendors = [
    addNpc(ctx, d, "spirit_dancer", { id: "v1", name: "Spirit", position: new THREE.Vector3(5.5, 0, -10.2), yaw: Math.PI, base: "Talk", facePlayer: false }, { tint: tintCloth(0.2) }),
    addNpc(ctx, d, "spirit_stout", { id: "v2", name: "Spirit", position: new THREE.Vector3(-4.5, 0, -10.2), yaw: Math.PI, base: "Idle" }, { tint: tintCloth(0.55) }),
    addNpc(ctx, d, "spirit_dancer", { id: "v3", name: "Spirit", position: new THREE.Vector3(-13.6, 0, 1.2), yaw: Math.PI / 2, base: "Talk", facePlayer: false }, { tint: tintCloth(0.65) }),
    addNpc(ctx, d, "spirit_dancer", { id: "s1", name: "Spirit", position: new THREE.Vector3(-6, 0, 4), yaw: 0, path: [new THREE.Vector3(-6, 0, 4), new THREE.Vector3(4, 0, 6), new THREE.Vector3(6, 0, -6), new THREE.Vector3(-5, 0, -7)], speed: 0.9 }, { tint: tintCloth(0.1) }),
    addNpc(ctx, d, "spirit_stout", { id: "s2", name: "Spirit", position: new THREE.Vector3(8, 0, -3), yaw: 0, path: [new THREE.Vector3(8, 0, -3), new THREE.Vector3(-7, 0, 1), new THREE.Vector3(-3, 0, 12), new THREE.Vector3(7, 0, 10)], speed: 0.8 }, { tint: tintCloth(0.4) }),
    addNpc(ctx, d, "spirit_dancer", { id: "s3", name: "Spirit", position: new THREE.Vector3(3, 0, 3), yaw: 1, base: "Dance", facePlayer: false }, { tint: tintCloth(0.8) }),
  ];
  const npcs = [lucho, quica, pita, busker, ...vendors];

  // ---------------------------------------------------------------- interactions
  const pegsHeld = () => ["tuning_peg_crates", "tuning_peg_roof", "tuning_peg_quica"].filter((p) => st.hasItem(p)).length;
  const interactables: Interactable[] = [
    talkTo(ctx, lucho, "lucho", "Talk to Lucho the luthier", 2.3),
    talkTo(ctx, quica, "quica", "Talk to Doña Quica", 2.1),
    talkTo(ctx, pita, "pita", "Talk to Pita the courier", 1.7),
    { ...talkTo(ctx, busker, "busker", "Listen to the busker", 0), radius: 2.0 },
    { ...talkTo(ctx, vendors[1], "market_vendor", "Browse the pottery", 0), radius: 2.0 },
    ...crateInteractables,
    {
      id: "amparo_guitar",
      position: new THREE.Vector3(15.4, 0, -12.4),
      radius: 2.0,
      label: "Look at the unfinished guitar",
      action: () => ctx.talk("amparo_guitar"),
      marker: 1.6,
      enabled: () => st.has("met_lucho") && !st.has("lucho_restored"),
    },
    {
      id: "pegs_roof",
      position: new THREE.Vector3(-14.0, roofTop, -11.6),
      radius: 1.5,
      label: "Pick up the bone peg",
      action: () => {
        st.addItem("tuning_peg_roof");
        ctx.hint(pegsHeld() === 3 ? "That's all three pegs — take them to Lucho." : `A tuning peg! (${pegsHeld()}/3)`, 4);
      },
      marker: 0,
      enabled: () => !st.hasItem("tuning_peg_roof") && !st.has("lucho_pegs_given"),
    },
    { id: "gondola", position: new THREE.Vector3(0, 0, 15.4), radius: 2.2, label: "Ride the gondola back to the Petal Landing", action: () => ctx.goTo("afterlife", "summit"), marker: 0 },
    { id: "tree", position: new THREE.Vector3(0, 0, -0.1), radius: 1.8, label: "Read the plaque on the tree", action: () => ctx.talk("instrument_tree"), marker: 0 },
  ];

  const musicTargets: MusicTarget[] = [
    {
      id: "amparo_guitar",
      position: new THREE.Vector3(15.4, 0, -12.4),
      radius: 4.0,
      melody: "var_luthier",
      cond: { flag: "seven_strings" },
      solved: () => st.has("lucho_restored"),
      onSolved: () => {
        ctx.audio.sfxPlay("magic");
        [5, 4, 3, 4, 5, 6].forEach((n, i) => window.setTimeout(() => ctx.audio.note(n, "guitar", 0.5), 300 + i * 280));
        ctx.cinematic(new THREE.Vector3(15.4, 1.3, -12.4), 2.4, () => ctx.talk("lucho_memory", lucho));
      },
    },
    {
      id: "quica_song",
      position: quica.position,
      radius: 4.0,
      melody: "calling_tune",
      cond: { flag: "quica_asked_song" },
      solved: () => st.hasItem("tuning_peg_quica") || st.has("lucho_pegs_given") || st.has("quica_sung"),
      onSolved: () => {
        quica.char.playOnce("Cheer", "Idle", 2);
        ctx.talk("quica_sung", quica);
      },
      onNotReady: () => ctx.hint("Doña Quica smiles at the tune, but you haven't asked her about the peg yet."),
    },
  ];

  const hooks: Record<string, () => void> = {
    "lucho:fixing": () => {
      lucho.setBase("Play");
      ctx.cinematic(lucho.headPosition, 2.0);
    },
    "lucho:restored": () => {
      lucho.setBase("Dance");
      ctx.celebrate();
    },
    "pita:met": () => pita.setBase("Idle"),
  };
  updatables.push((dt, t) => {
    const on = st.has("lucho_restored");
    amparoGlow.material.opacity = THREE.MathUtils.damp(amparoGlow.material.opacity, on ? 0.7 + Math.sin(t * 3) * 0.15 : st.has("seven_strings") ? 0.25 : 0, 3, dt);
  });

  batchStatic(statics);

  return {
    id: "market",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      from_landing: { pos: new THREE.Vector3(0, 0, 12.5), yaw: Math.PI },
      from_plaza: { pos: new THREE.Vector3(12.6, 0, 6), yaw: -Math.PI / 2 },
      from_garden: { pos: new THREE.Vector3(-8, 0, -10.8), yaw: 0 },
      from_bridges: { pos: new THREE.Vector3(7, 0, -10.8), yaw: 0 },
    },
    env: { track: "market", camera: "exterior", killY: -8, bloom: 0.8, exposure: 1.1 },
    updatables,
    hooks,
    hints: () => {
      if (!st.has("met_pita")) return ["Someone near the gondola is waving at you — the courier by the south end of the market."];
      if (!st.has("met_lucho")) return ["Look for the giant guitar sign on the east side of the market: that's Lucho's workshop.", "From the Instrument Tree, head east towards the plaza arch; Lucho stands under the guitar sign, just south of it."];
      if (!st.has("lucho_pegs_given")) {
        const out: string[] = [];
        if (!st.hasItem("tuning_peg_crates")) out.push("Lucho said the rosewood peg fell into the crate with the rosette — the ring pattern round a guitar's soundhole. The crates are stacked by the west arcade.", "Of the four painted crates (sun, rosette, moon, star), search the one with three teal rings.");
        if (!st.hasItem("tuning_peg_roof")) out.push("Something glints on the arcade roof on the west side. Climb the crates by the arcade's south end, jump to the pink awning, then up onto the roof.", "On the arcade roof, walk north — there's a gap to jump — and the peg is in the gutter at the far end.");
        if (!st.hasItem("tuning_peg_quica")) out.push("Doña Quica at the pink pastry stall near the Plaza arch has the ebony peg. Ask her for it — how you ask is up to you.");
        if (out.length === 0) out.push("You have all three pegs. Bring them to Lucho under the guitar sign.");
        return out;
      }
      if (!st.knows("var_luthier")) return ["Talk to Lucho again — he wants to teach you the tuning."];
      if (!st.has("lucho_restored")) return [`Stand by the workbench with Amparo's guitar, raise your guitarrita (${ctx.key("instrument")}) and play the Luthier's Tuning: 5 4 3 4 5 6.`];
      return [];
    },
    onEnter: () => {
      if (!st.has("visited_market")) {
        st.set("visited_market");
        ctx.chapterCard("Chapter IV", "Mercado de los Ecos", "Everything here was made by someone who remembered how.");
      }
    },
    dispose: () => {
      d.offs.forEach((f) => f());
      disposeScene(scene);
    },
  };
}
