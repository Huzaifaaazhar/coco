import * as THREE from "three";
import { FestiveColours, Palette } from "../config/palette";
import { Npc } from "../actors/npc";
import { accordion, drum, trumpet } from "../actors/props";
import {
  Candles,
  Marigolds,
  PapelPicado,
  PetalDrift,
  StringLights,
  type Updatable,
  bench,
  building,
  lampPost,
  paperLantern,
  stall,
} from "../engine/decor";
import { batchStatic, box, crate, cyl, flowerPot, glow, mat, plaster, sphere } from "../engine/kit";
import { CollisionWorld } from "../engine/physics";
import { createSky } from "../engine/sky";
import { cobbleTexture, glowTexture } from "../engine/textures";
import type { GameContext, GameScene, Interactable, MusicTarget, Trigger } from "./types";
import { disposeScene } from "./types";

/**
 * Calle de las Velas — the celebration street. Runs north along -Z:
 *  z  +14 … -16  residential street (Casa Altamar on the east side)
 *  z  -16 … -44  market plaza with fountain, band and stalls
 *  z  -44 … -63  lane of candles
 *  z  -63 … -69  stairs up to the old terrace (y = 1.6)
 *  z  -69 … -88  terrace with the Arco Viejo at z = -80
 */
export function buildStreet(ctx: GameContext): GameScene {
  const scene = new THREE.Scene();
  const st = ctx.state;
  /** After the final choice the street is seen again at first light. */
  const dawn = st.has("final_choice_made");
  scene.fog = dawn ? new THREE.FogExp2(0xc89aa8, 0.012) : new THREE.FogExp2(Palette.duskViolet, 0.017);
  const world = new CollisionWorld();
  const updatables: Updatable[] = [];
  const statics = new THREE.Group();
  scene.add(statics);

  scene.add(
    dawn
      ? createSky({ top: 0x3a4a8a, mid: 0x9a7aa8, horizon: 0xffc08a, glow: 0xffe2a8, stars: 0x8a90b0 }, { moon: new THREE.Vector3(140, 40, -260), starCount: 200 })
      : createSky({ top: Palette.twilightDeep, mid: Palette.twilight, horizon: Palette.horizonRose, glow: Palette.horizonGold, stars: 0xfff3dc }, { moon: new THREE.Vector3(-120, 170, -260) }),
  );

  // ---------------------------------------------------------------- ground
  const cob = cobbleTexture();
  const cobM = mat(0xffffff, { map: cob, rough: 0.9 });
  const slab = (x0: number, x1: number, z0: number, z1: number, y = 0, m: THREE.Material = cobM, tile = 2.2) => {
    box(statics, x1 - x0, 0.3, z1 - z0, m, (x0 + x1) / 2, y - 0.15, (z0 + z1) / 2, { tile, cast: false });
    world.box([x0, y - 2, z0], [x1, y, z1]);
  };
  slab(-7, 7, -16, 14); // street
  slab(-17, 17, -44, -16); // plaza
  slab(-6.5, 6.5, -63, -44); // candle lane
  const sideM = plaster(Palette.stone);
  for (const s of [-1, 1]) {
    // raised sidewalks
    box(statics, 1.2, 0.15, 30, sideM, s * 6.4, 0.075, -1, { tile: 1.5 });
    world.box([s > 0 ? 5.8 : -7, 0, -16], [s > 0 ? 7 : -5.8, 0.15, 14]);
  }

  // stairs to the terrace (ramp collider + stepped visuals)
  world.ramp([-3, 0, -69], [3, 1.6, -63], "z", -1);
  for (let i = 0; i < 8; i++) {
    const y = (i + 1) * 0.2;
    box(statics, 6, 0.2, 0.75, plaster(Palette.stone), 0, y - 0.1, -63.4 - i * 0.75, { tile: 1 });
  }
  for (const s of [-1, 1]) {
    // stair cheek walls + planters, blocking
    box(statics, 3.5, 2.2, 6.5, plaster(Palette.adobe), s * 4.75, 1.1, -66, { tile: 2 });
    world.box([s > 0 ? 3 : -6.5, 0, -69.2], [s > 0 ? 6.5 : -3, 2.2, -62.8]);
    const pm = new Marigolds();
    pm.heap(s * 4.75, 2.25, -66, 3.0, 6.0, 70, 0.25).build(0.5);
    scene.add(pm.group);
  }
  // terrace
  slab(-9, 9, -88, -69, 1.6, plaster(Palette.stone), 2.5);
  const balM = plaster(Palette.cream);
  const balustrade = (x0: number, z0: number, x1: number, z1: number) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
    box(statics, alongX ? len : 0.35, 0.2, alongX ? 0.35 : len, balM, (x0 + x1) / 2, 2.55, (z0 + z1) / 2);
    box(statics, alongX ? len : 0.3, 0.12, alongX ? 0.3 : len, balM, (x0 + x1) / 2, 1.7, (z0 + z1) / 2);
    const n = Math.floor(len / 0.4);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      cyl(statics, 0.07, 0.09, 0.75, balM, x0 + (x1 - x0) * t, 2.1, z0 + (z1 - z0) * t, 8);
    }
    world.box([Math.min(x0, x1) - 0.2, 1.6, Math.min(z0, z1) - 0.2], [Math.max(x0, x1) + 0.2, 2.65, Math.max(z0, z1) + 0.2], { noCamera: true });
  };
  balustrade(-9, -88, 9, -88);
  balustrade(-9, -88, -9, -69.3);
  balustrade(9, -88, 9, -69.3);
  balustrade(-9, -69.3, -6.6, -69.3);
  balustrade(6.6, -69.3, 9, -69.3);

  // ---------------------------------------------------------------- buildings
  const wallCols = [Palette.rose, Palette.mustard, Palette.tealLight, Palette.adobe, Palette.pink, Palette.cobalt, Palette.plasterWarm, Palette.orange, Palette.lime];
  const trimCols = [Palette.teal, Palette.rose, Palette.cream, Palette.violet, Palette.mustard];
  let bi = 0;
  const house = (x: number, z: number, along: number, depth: number, h: number, face: 1 | -1 | 2 | -2, extra: Partial<Parameters<typeof building>[0]> = {}) => {
    const alongX = Math.abs(face) === 2;
    const w = alongX ? along : depth;
    const d = alongX ? depth : along;
    const g = building({
      x,
      z,
      w,
      d,
      h,
      wall: wallCols[bi % wallCols.length],
      trim: trimCols[bi % trimCols.length],
      door: [Palette.teal, Palette.scarlet, Palette.cobalt, Palette.woodDark][bi % 4],
      face,
      balcony: bi % 2 === 0,
      roof: bi % 3 === 0 ? "tile" : "flat",
      seed: bi * 17 + 3,
      ...extra,
    });
    bi++;
    statics.add(g);
    world.boxAt(x, h / 2, z, w, h, d);
  };
  // residential street: east side (Casa Altamar first)
  house(9.5, 8.5, 9, 5, 6.2, -1, { wall: Palette.plasterWarm, trim: Palette.teal, door: Palette.teal, roof: "tile", windowsLit: 1 });
  house(9.5, -1.5, 8, 5, 8.4, -1);
  house(9.5, -10.5, 7.5, 5, 6.8, -1);
  house(-9.5, 9, 8, 5, 7.4, 1);
  house(-9.5, 0.5, 8, 5, 6.2, 1);
  house(-9.5, -9, 8, 5, 9, 1);
  house(0, 16.5, 14, 4, 7.5, -2); // closes the street behind the player
  // plaza ring
  house(-19.5, -22, 9, 5, 8, 1);
  house(-19.5, -32, 9, 5, 6.4, 1);
  house(-19.5, -40.5, 7, 5, 9.5, 1);
  house(19.5, -22, 9, 5, 7.2, -1);
  house(19.5, -31.5, 9, 5, 9, -1);
  house(19.5, -40.5, 7, 5, 6.5, -1);
  house(-12, -47, 10, 5, 7.5, 2);
  house(12, -47, 10, 5, 8.2, 2);
  house(-12, -13.5, 10, 5, 7, -2);
  house(12, -13.5, 10, 5, 7.6, -2);
  // candle lane
  house(-9, -53, 6, 5, 6.5, 1);
  house(-9, -59.5, 6, 5, 8, 1);
  house(9, -53, 6, 5, 7.4, -1);
  house(9, -59.5, 6, 5, 6.2, -1);
  world.box([-17, 0, -44.2], [-6.5, 8, -44]);
  world.box([6.5, 0, -44.2], [17, 8, -44]);
  // a church tower and hills beyond the terrace for depth
  const tower = new THREE.Group();
  tower.position.set(-22, 0, -72);
  statics.add(tower);
  box(tower, 5, 16, 5, plaster(Palette.plaster), 0, 8, 0, { tile: 4 });
  box(tower, 4, 4, 4, plaster(Palette.plasterWarm), 0, 18, 0, { tile: 4 });
  cyl(tower, 0.01, 2.4, 3, mat(Palette.terracotta), 0, 21.5, 0, 4);
  const bellGlow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2, 4.1), glow(Palette.candle, 1.8));
  bellGlow.position.set(0, 18, 0);
  tower.add(bellGlow);
  for (let i = 0; i < 9; i++) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(30 + i * 4, 16, 8), mat(i % 2 ? Palette.duskViolet : Palette.twilight, { rough: 1 }));
    hill.scale.y = 0.28;
    hill.position.set(-90 + i * 24, -4, -150 - (i % 3) * 18);
    scene.add(hill);
  }
  // hillside cemetery vigil: hundreds of candle glows in the distance
  const vigilGeo = new THREE.BufferGeometry();
  const vp: number[] = [];
  for (let i = 0; i < 500; i++) vp.push(-60 + Math.random() * 120, 2 + Math.random() * 7, -105 - Math.random() * 40);
  vigilGeo.setAttribute("position", new THREE.Float32BufferAttribute(vp, 3));
  scene.add(new THREE.Points(vigilGeo, new THREE.PointsMaterial({ color: new THREE.Color(Palette.candle).multiplyScalar(2.2), size: 0.35, map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));

  // ---------------------------------------------------------------- fountain
  const fountain = new THREE.Group();
  fountain.position.set(0, 0, -31);
  statics.add(fountain);
  cyl(fountain, 2.5, 2.7, 0.65, plaster(Palette.tealLight), 0, 0.33, 0, 28);
  cyl(fountain, 2.6, 2.6, 0.1, mat(Palette.cream), 0, 0.68, 0, 28);
  const water = new THREE.Mesh(new THREE.CircleGeometry(2.35, 28), mat(Palette.teal, { rough: 0.1, emissive: Palette.teal, emissiveIntensity: 0.35 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.58;
  water.userData.static = false;
  fountain.add(water);
  cyl(fountain, 0.35, 0.5, 1.6, plaster(Palette.mustard), 0, 1.3, 0, 16);
  cyl(fountain, 1.1, 0.3, 0.35, plaster(Palette.tealLight), 0, 2.2, 0, 20);
  sphere(fountain, 0.32, mat(Palette.marigold, { emissive: Palette.marigoldDeep, emissiveIntensity: 0.6 }), 0, 2.6, 0);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    sphere(fountain, 0.1, mat(FestiveColours[i % FestiveColours.length]), Math.cos(a) * 2.55, 0.5, Math.sin(a) * 2.55, 1, 1, 0.4);
  }
  world.boxAt(0, 0.4, -31, 4.6, 0.8, 4.6);
  world.boxAt(0, 1.6, -31, 1.0, 3.2, 1.0);

  // ---------------------------------------------------------------- stalls & props
  stall(statics, -12.5, -24, Math.PI / 2, Palette.marigold, Palette.cream); // Paloma's marigold stall
  world.boxAt(-12.5, 1.25, -24, 1.2, 2.5, 2.8);
  stall(statics, 12.5, -37, -Math.PI / 2, Palette.rose, Palette.cream); // bread & sweets
  world.boxAt(12.5, 1.25, -37, 1.2, 2.5, 2.8);
  stall(statics, -12.5, -37, Math.PI / 2, Palette.violet, Palette.mustard); // candles
  world.boxAt(-12.5, 1.25, -37, 1.2, 2.5, 2.8);
  const flowers = new Marigolds();
  flowers.heap(-12.2, 0.95, -24, 0.9, 2.4, 120, 0.25); // Paloma's flowers
  for (const dz of [-1.6, 1.6, 2.6]) {
    cyl(statics, 0.28, 0.22, 0.5, mat(Palette.cobalt), -11.5, 0.25, -24 + dz, 12);
    flowers.heap(-11.5, 0.5, -24 + dz, 0.4, 0.4, 18, 0.35);
  }
  flowers.build(0.6);
  scene.add(flowers.group);
  for (let i = 0; i < 6; i++) sphere(statics, 0.16, mat(Palette.adobe), 12.2, 1.05, -38 + i * 0.4, 1, 0.6, 1);
  const candles = new Candles();
  for (let i = 0; i < 14; i++) candles.add(-12.2, 0.97, -38.1 + i * 0.16, 0.12 + (i % 3) * 0.08, 0.04);
  // candles lining sidewalks and the lane
  for (let z = 12; z > -15; z -= 2.2) {
    candles.cluster(6.3, 0.15, z, 3, 0.2);
    candles.cluster(-6.3, 0.15, z + 1.1, 3, 0.2);
  }
  for (let z = -45; z > -62.5; z -= 1.6) {
    candles.cluster(5.6, 0, z, 4, 0.25);
    candles.cluster(-5.6, 0, z + 0.8, 4, 0.25);
  }
  for (let i = 0; i < 8; i++) {
    candles.cluster(-2.9 + (i % 2) * 5.8, 0.2 * (i + 1), -63.6 - i * 0.75, 2, 0.15);
  }
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2;
    candles.cluster(Math.cos(ang) * 3.0, 0, -31 + Math.sin(ang) * 3.0, 2, 0.12);
  }
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  for (const [x, z] of [
    [-15, -18],
    [15, -18],
    [-15, -42],
    [15, -42],
  ]) {
    crate(statics, x, 0, z, 0.9, 0.3);
    crate(statics, x + 0.3, 0.9, z - 0.2, 0.7, 1.0);
    world.boxAt(x, 0.6, z, 1.4, 1.2, 1.4);
  }
  bench(statics, -6, -27, Math.PI / 2, 2.2);
  world.boxAt(-6, 0.45, -27, 0.6, 0.9, 2.2);
  bench(statics, 6, -38, -Math.PI / 2, 2.2);
  world.boxAt(6, 0.45, -38, 0.6, 0.9, 2.2);
  for (const [x, z] of [
    [-6.1, 4],
    [6.1, -5],
    [-6.1, -10],
    [-16, -30],
    [16, -26],
    [-5.8, -52],
    [5.8, -58],
  ]) {
    flowerPot(statics, x, x === 6.1 || x === -6.1 ? 0.15 : 0, z, z % 2 ? Palette.rose : Palette.marigold, 1.6);
    world.boxAt(x, 0.5, z, 0.7, 1.0, 0.7, { noCamera: true });
  }
  for (const [x, z] of [
    [-6.2, 7],
    [6.2, 0],
    [-6.2, -7],
    [6.2, -13],
    [-15.5, -20],
    [15.5, -20],
    [-15.5, -43],
    [15.5, -43],
    [-6, -48],
    [6, -48],
    [-7.5, -72],
    [7.5, -72],
    [-7.5, -86],
    [7.5, -86],
  ]) {
    const y = z < -69 ? 1.6 : x === 6.2 || x === -6.2 ? 0.15 : 0;
    const lp = lampPost(statics, x, z);
    lp.position.y = y;
    world.boxAt(x, y + 1.6, z, 0.3, 3.2, 0.3, { noCamera: true });
  }

  // ---------------------------------------------------------------- festive overhead
  const papel = new PapelPicado();
  for (let z = 12; z > -15; z -= 3.2) {
    papel.line(new THREE.Vector3(-7, 5.4, z), new THREE.Vector3(7, 5.6, z - 1.2), 0.9, 0.55, Math.round(z));
  }
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    papel.line(new THREE.Vector3(0, 7.5, -31), new THREE.Vector3(Math.cos(a) * 15, 6.0, -31 + Math.sin(a) * 12), 1.1, 0.6, k);
  }
  for (let z = -46; z > -62; z -= 3.4) papel.line(new THREE.Vector3(-6.4, 5.2, z), new THREE.Vector3(6.4, 5.4, z - 0.8), 0.8, 0.55, Math.round(-z));
  papel.build();
  scene.add(papel.group);
  updatables.push(papel.update);
  cyl(statics, 0.08, 0.1, 7.6, mat(Palette.woodDark), 0, 3.8, -31 + 0.0, 8); // central banner pole above the fountain
  const lights = new StringLights();
  for (let z = 13; z > -15; z -= 3.2) lights.line(new THREE.Vector3(-7, 4.6, z - 1.6), new THREE.Vector3(7, 4.8, z - 2.4), 0.7);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + 0.2;
    const b = a + Math.PI / 2.5;
    lights.line(new THREE.Vector3(Math.cos(a) * 15, 6.5, -31 + Math.sin(a) * 12), new THREE.Vector3(Math.cos(b) * 15, 6.5, -31 + Math.sin(b) * 12), 1.6, 0.8);
  }
  for (let z = -45; z > -62; z -= 3.4) lights.line(new THREE.Vector3(-6.4, 4.4, z - 1.6), new THREE.Vector3(6.4, 4.6, z - 1.0), 0.6);
  lights.build();
  scene.add(lights.group);
  updatables.push(lights.update);
  for (let i = 0; i < 10; i++) {
    const l = paperLantern(scene, -5 + (i % 5) * 2.5, 4.5 + (i % 2) * 0.4, -20 - Math.floor(i / 5) * 22, FestiveColours[i % FestiveColours.length], 1.2);
    const ph = i * 1.3;
    updatables.push((_dt, t) => (l.rotation.z = Math.sin(t * 1.2 + ph) * 0.08));
  }

  // ---------------------------------------------------------------- the Arco Viejo
  const arch = new THREE.Group();
  arch.position.set(0, 1.6, -80);
  scene.add(arch);
  const stoneM = plaster(Palette.stone);
  const stoneD = plaster(Palette.stoneDark);
  for (const s of [-1, 1]) {
    box(arch, 1.0, 3.6, 1.0, stoneM, s * 2.0, 1.8, 0, { tile: 1.5 });
    box(arch, 1.3, 0.35, 1.3, stoneD, s * 2.0, 0.17, 0, { tile: 1.5 });
    box(arch, 1.25, 0.25, 1.25, stoneD, s * 2.0, 3.65, 0, { tile: 1.5 });
    world.boxAt(s * 2.0, 1.6 + 2, -80, 1.1, 4, 1.1);
  }
  const archStones: THREE.Mesh[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI - (i / 10) * Math.PI;
    const r = 2.0;
    const m = box(arch, 0.75, 0.5, 0.95, i === 5 ? stoneD : stoneM, Math.cos(a) * r, 3.8 + Math.sin(a) * r * 0.95, 0, { tile: 1.5 });
    m.rotation.z = a - Math.PI / 2;
    archStones.push(m);
  }
  // keystone carving: a guitar wrapped in marigolds
  const carve = new THREE.Group();
  carve.position.set(0, 5.7, 0.5);
  arch.add(carve);
  sphere(carve, 0.17, stoneD, 0, -0.1, 0, 1, 1, 0.3);
  sphere(carve, 0.12, stoneD, 0, 0.12, 0, 1, 1, 0.3);
  box(carve, 0.05, 0.35, 0.05, stoneD, 0, 0.38, 0);
  const archFlowers = new Marigolds();
  archFlowers.arc(new THREE.Vector3(0, 3.8, 0.45), 2.35, 0, Math.PI, 40, "z", 1.4).build(0.9);
  archFlowers.group.visible = false;
  arch.add(archFlowers.group);
  // the portal: hidden until the arch is awake
  const portalMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { time: { value: 0 }, strength: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float time; uniform float strength; varying vec2 vUv;
      void main(){
        vec2 p = vUv - vec2(0.5, 0.42);
        float r = length(p * vec2(1.0, 0.8));
        float a = atan(p.y, p.x);
        float swirl = sin(a * 6.0 + r * 18.0 - time * 3.0) * 0.5 + 0.5;
        vec3 warm = vec3(1.6, 0.75, 0.2);
        vec3 deep = vec3(0.35, 0.2, 0.8);
        vec3 col = mix(deep, warm, swirl * smoothstep(0.55, 0.0, r));
        float alpha = smoothstep(0.62, 0.15, r) * strength;
        gl_FragColor = vec4(col * (1.2 + swirl), alpha);
      }`,
  });
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 5.2), portalMat);
  portal.position.set(0, 2.6, 0);
  arch.add(portal);
  // petal bridge glimpsed through the arch once it wakes
  const bridge = new THREE.Group();
  bridge.position.set(0, 1.55, -82);
  scene.add(bridge);
  const bridgeFlowers = new Marigolds();
  for (let i = 0; i < 260; i++) {
    const t = i / 260;
    bridgeFlowers.add((Math.random() - 0.5) * 2.6, Math.sin(t * Math.PI) * 6 - t * 2, -t * 60, 1.3);
  }
  bridgeFlowers.build(1.6);
  bridge.add(bridgeFlowers.group);
  bridge.visible = false;
  const archLight = new THREE.PointLight(Palette.marigold, 0, 14, 1.4);
  archLight.position.set(0, 4.2, -79);
  scene.add(archLight);
  const swirl = new PetalDrift(120, new THREE.Box3(new THREE.Vector3(-2.5, 1.6, -81.5), new THREE.Vector3(2.5, 6.5, -78.5)), 0.2, new THREE.Vector3(0, 0.6, 0));
  swirl.points.visible = false;
  scene.add(swirl.points);
  updatables.push(swirl.update);

  let awaken = st.has("arch_awake") ? 1 : 0;
  const setArchState = () => {
    archFlowers.group.visible = st.has("arch_dressed");
    const on = st.has("arch_awake");
    bridge.visible = on;
    swirl.points.visible = on;
    awaken = on ? Math.max(awaken, 0.001) : 0;
  };
  setArchState();
  updatables.push((dt, t) => {
    portalMat.uniforms.time.value = t;
    if (st.has("arch_awake")) awaken = Math.min(1, awaken + dt * 0.4);
    portalMat.uniforms.strength.value = awaken;
    archLight.intensity = awaken * 14 + (st.has("arch_dressed") ? 2 + Math.sin(t * 2) : 0);
    bridge.position.y = 1.55 + Math.sin(t * 0.8) * 0.05;
    archStones.forEach((s, i) => {
      const m = s.material as THREE.MeshStandardMaterial;
      if (awaken > 0 && i === 5) m.emissive.setHex(Palette.marigold), (m.emissiveIntensity = awaken * (0.6 + Math.sin(t * 3) * 0.2));
    });
  });

  // ---------------------------------------------------------------- light
  scene.add(dawn ? new THREE.HemisphereLight(0xffd8c0, 0x6a4a5a, 1.35) : new THREE.HemisphereLight(Palette.duskViolet, Palette.terracottaDark, 1.1));
  const moon = new THREE.DirectionalLight(dawn ? 0xffc89a : Palette.moon, dawn ? 1.1 : 0.7);
  moon.position.set(-30, 50, -20);
  scene.add(moon);
  const key = new THREE.DirectionalLight(Palette.candle, 1.3);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -26;
  sc.right = 26;
  sc.top = 26;
  sc.bottom = -26;
  sc.far = 120;
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.04;
  scene.add(key, key.target);
  // the key light's shadow frustum follows the player so shadows stay crisp
  updatables.push(() => {
    const p = ctx.player.position;
    key.target.position.set(p.x, 0, p.z);
    key.position.set(p.x + 14, 26, p.z + 18);
  });
  for (const [x, y, z, i] of [
    [0, 4.5, -31, 26],
    [-11, 3.4, -24, 10],
    [5, 3.4, -27, 10],
    [0, 4, 4, 10],
    [0, 3.4, -54, 10],
  ]) {
    const pl = new THREE.PointLight(Palette.candle, i, 20, 1.5);
    pl.position.set(x, y, z);
    scene.add(pl);
  }
  const petals = new PetalDrift(260, new THREE.Box3(new THREE.Vector3(-14, 0.2, -88), new THREE.Vector3(14, 7, 14)), 0.18);
  scene.add(petals.points);
  updatables.push(petals.update);

  // ---------------------------------------------------------------- characters
  const A = ctx.assets;
  const tint = (shift: number) => (m: THREE.MeshStandardMaterial) => {
    if (m.name.startsWith("Cloth") || m.name === "Straw" || m.name === "Ribbon") m.color.offsetHSL(shift, 0.05, 0);
  };
  const teo = new Npc(A.character("don_teo"), { id: "teo", name: "Don Teo", position: new THREE.Vector3(4.0, 0, -27.0), yaw: -2.4, base: "Play" });
  teo.char.attach(accordion(), "chest", [0, -0.2, 0.25], [0, 0, 0]);
  const paloma = new Npc(A.character("paloma"), { id: "paloma", name: "Paloma", position: new THREE.Vector3(-10.6, 0, -24.4), yaw: Math.PI / 2 });
  const trumpeter = new Npc(A.character("don_teo", tint(0.35)), { id: "band1", name: "Trumpeter", position: new THREE.Vector3(6.2, 0, -28.6), yaw: -2.0, base: "Play", facePlayer: false });
  trumpeter.char.attach(trumpet(), "head", [0, -0.12, 0.25], [0, 0, 0]);
  const drummer = new Npc(A.character("paloma", tint(0.55)), { id: "band2", name: "Drummer", position: new THREE.Vector3(5.6, 0, -25.4), yaw: -2.6, base: "Play", facePlayer: false });
  drummer.char.attach(drum(), "hips", [0, 0.05, 0.3], [0, 0, 0]);
  const dancers = [
    new Npc(A.character("paloma", tint(0.2)), { id: "d1", name: "Dancer", position: new THREE.Vector3(2.5, 0, -22.0), yaw: 0.5, base: "Dance", facePlayer: false }),
    new Npc(A.character("don_teo", tint(0.7)), { id: "d2", name: "Dancer", position: new THREE.Vector3(3.6, 0, -21.4), yaw: -2.6, base: "Dance", facePlayer: false }),
    new Npc(A.character("abuela_ines", tint(0.15)), { id: "d3", name: "Dancer", position: new THREE.Vector3(-3.6, 0, -38.2), yaw: 0.4, base: "Dance", facePlayer: false }),
  ];
  const neighbour = new Npc(A.character("abuela_ines", tint(0.45)), { id: "neighbour", name: "Señora Pilar", position: new THREE.Vector3(-5.2, 0.15, 1.5), yaw: Math.PI / 2 });
  const strollers = [
    new Npc(A.character("paloma", tint(0.85)), {
      id: "s1",
      name: "Neighbour",
      position: new THREE.Vector3(-3, 0, -18),
      yaw: 0,
      path: [new THREE.Vector3(-3, 0, -18), new THREE.Vector3(-4, 0, 6), new THREE.Vector3(-2.5, 0, -12)],
      speed: 1.0,
    }),
    new Npc(A.character("don_teo", tint(0.15)), {
      id: "s2",
      name: "Neighbour",
      position: new THREE.Vector3(9, 0, -33),
      yaw: 0,
      path: [new THREE.Vector3(9, 0, -33), new THREE.Vector3(-8, 0, -41), new THREE.Vector3(-9, 0, -20), new THREE.Vector3(8, 0, -19)],
      speed: 1.2,
    }),
  ];
  const all = [teo, paloma, trumpeter, drummer, neighbour, ...dancers, ...strollers];
  // at dawn the band has gone to bed; if Nico asks, the street gathers around the fountain
  const abuelaDawn = dawn && st.has("choice_street") ? new Npc(A.character("abuela_ines"), { id: "abuela", name: "Abuela Inés", position: new THREE.Vector3(-2.6, 0, -26.2), yaw: 2.6 }) : null;
  const crowd = [trumpeter, drummer, ...dancers, ...(abuelaDawn ? [abuelaDawn] : [])];
  if (dawn) {
    teo.setBase("Idle");
    for (const s2 of strollers) s2.root.visible = false;
    const gatherAt: [number, number][] = [
      [5.2, -28.8],
      [4.6, -25.0],
      [2.2, -24.2],
      [-1.4, -24.0],
      [-4.2, -27.0],
    ];
    trumpeter.position.set(gatherAt[0][0], 0, gatherAt[0][1]);
    drummer.position.set(gatherAt[1][0], 0, gatherAt[1][1]);
    dancers.forEach((n, i) => n.position.set(gatherAt[i + 2][0], 0, gatherAt[i + 2][1]));
    for (const n of [...dancers, trumpeter, drummer]) n.setBase("Idle");
  }
  const gathered = () => !dawn || st.has("teo_gathered");
  updatables.push(() => {
    for (const n of crowd) n.root.visible = gathered();
  });
  const npcs = dawn ? [teo, paloma, neighbour, ...crowd] : all;
  for (const n of [...all, ...(abuelaDawn ? [abuelaDawn] : [])]) scene.add(n.root);
  world.boxAt(4.0, 0.9, -27, 0.8, 1.8, 0.8, { noCamera: true });
  world.boxAt(-10.6, 0.9, -24.4, 0.7, 1.8, 0.7, { noCamera: true });
  // the band stand where they play; at dawn they are only solid once the street has gathered
  const bandCols = [trumpeter, drummer].map((n) => world.boxAt(n.position.x, 0.9, n.position.z, 0.7, 1.8, 0.7, { noCamera: true }));
  updatables.push(() => {
    for (const c of bandCols) c.enabled = gathered();
  });
  world.boxAt(-5.2, 1.0, 1.5, 0.6, 1.8, 0.6, { noCamera: true });

  // ---------------------------------------------------------------- interactions
  const interactables: Interactable[] = [
    { id: "home_door", position: new THREE.Vector3(6.3, 0, 8.5), radius: 1.8, label: "Go back inside Casa Altamar", action: () => ctx.talk("street_door"), marker: 2.8 },
    { id: "teo", position: teo.position, radius: 2.6, label: "Talk to Don Teo", action: () => ctx.talk(dawn ? "teo_dawn" : "teo", teo), marker: 2.3, npc: teo },
    { id: "paloma", position: paloma.position, radius: 2.4, label: "Talk to Paloma", action: () => ctx.talk("paloma", paloma), marker: 2.1, npc: paloma },
    { id: "neighbour", position: neighbour.position, radius: 2.0, label: "Say hello to Señora Pilar", action: () => ctx.talk("neighbour", neighbour), marker: 0, npc: neighbour },
    { id: "band", position: trumpeter.position, radius: 2.0, label: "Listen to the band", action: () => ctx.talk("band", trumpeter), marker: 0, npc: trumpeter, enabled: () => !dawn },
    ...(abuelaDawn ? [{ id: "abuela", position: abuelaDawn.position, radius: 2.2, label: "Talk to Abuela Inés", action: () => ctx.talk("abuela_dawn", abuelaDawn), marker: 0, npc: abuelaDawn, enabled: gathered }] : []),
    {
      id: "arch",
      position: new THREE.Vector3(0, 1.6, -78.6),
      radius: 2.6,
      label: () => (st.hasItem("marigold_garland") && !st.has("arch_dressed") ? "Hang the marigold garland" : "Examine the Arco Viejo"),
      action: () => ctx.talk("arch"),
      marker: 5.0,
      enabled: () => !st.has("arch_awake"),
    },
  ];

  const musicTargets: MusicTarget[] = [
    {
      id: "paloma",
      position: paloma.position,
      radius: 4.5,
      melody: "calling_tune",
      cond: { flag: "met_paloma" },
      solved: () => st.has("paloma_serenaded"),
      onSolved: () => {
        paloma.char.playOnce("Cheer", "Idle", 2);
        window.setTimeout(() => ctx.talk("paloma_serenade", paloma), 1100);
      },
      onNotReady: () => ctx.hint("Paloma's busy shouting about marigolds. Say hello to her first."),
    },
    {
      id: "arch",
      position: new THREE.Vector3(0, 1.6, -79),
      radius: 6,
      melody: "calling_tune",
      cond: { flag: "arch_dressed" },
      solved: () => st.has("arch_awake"),
      onSolved: () => {
        st.set("arch_awake");
        setArchState();
        ctx.audio.sfxPlay("magic");
        ctx.camera.addShake(0.12);
        ctx.cinematic(new THREE.Vector3(0, 3.5, -80), 3.8, () => {
          ctx.celebrate();
          ctx.hint("The arch is open. Walk through onto the Marigold Bridge.", 6);
        });
      },
      onNotReady: () => ctx.hint("The old stones hum for a moment, then fall quiet. Doorways like to be welcomed — maybe with flowers?"),
    },
  ];

  if (dawn)
    musicTargets.push({
      id: "fountain",
      position: new THREE.Vector3(0, 0, -28),
      radius: 5.5,
      melody: "whole_song",
      cond: { flag: "teo_gathered" },
      solved: () => st.has("game_complete"),
      onSolved: () => ctx.event("ending:play"),
      onNotReady: () => ctx.hint("The street is still asleep. Ask Don Teo to wake everyone first."),
    });

  const triggers: Trigger[] = [
    {
      id: "arch_portal",
      min: new THREE.Vector3(-1.4, 1.0, -80.8),
      max: new THREE.Vector3(1.4, 5, -79.5),
      enabled: () => st.has("arch_awake") && !dawn,
      onEnter: () => {
        st.set("crossed_arch");
        ctx.goTo("afterlife", "bridge");
      },
    },
  ];

  const hooks: Record<string, () => void> = {
    "door:home": () => ctx.goTo("home", "from_street"),
    "street:gather": () => {
      ctx.audio.sfxPlay("magic");
      ctx.cinematic(new THREE.Vector3(0, 1.6, -27), 2.6, () => ctx.hint(`The street gathers around the fountain. Raise your guitarrita (<kbd>${ctx.key("instrument")}</kbd>) and play the whole song.`, 7));
    },
    "arch:dress": () => {
      setArchState();
      ctx.audio.sfxPlay("pickup");
      ctx.hint(`The arch is listening. Raise your guitarrita (<kbd>${ctx.key("instrument")}</kbd>) and play the Calling Tune.`, 7);
    },
  };

  batchStatic(statics);

  return {
    id: "street",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      from_home: { pos: new THREE.Vector3(4.4, 0, 8.5), yaw: Math.PI },
      plaza: { pos: new THREE.Vector3(0, 0, -20), yaw: Math.PI },
      arch: { pos: new THREE.Vector3(0, 1.6, -72), yaw: Math.PI },
      dawn_arch: { pos: new THREE.Vector3(0, 1.6, -76.4), yaw: 0 },
    },
    env: { track: dawn ? "dawn" : "street", camera: "exterior", killY: -20, bloom: dawn ? 0.45 : 0.6, exposure: dawn ? 1.15 : 1.1 },
    updatables,
    hooks,
    musicProximity: (p) => THREE.MathUtils.clamp(1 - p.distanceTo(teo.position) / 30, 0, 1),
    hints: () => {
      if (!dawn) return [];
      if (!st.has("choice_street")) return ["Home is at the bottom of the street: the blue door of Casa Altamar, past the fountain."];
      if (!st.has("teo_gathered")) return ["Don Teo is by the fountain. Ask him to wake the street."];
      return [`Stand by the fountain, raise your guitarrita (<kbd>${ctx.key("instrument")}</kbd>) and play the whole song: 3 2 1 2 3 6 7 6 5 3 2 1.`];
    },
    onEnter: () => {
      st.set("left_home");
      if (dawn && st.has("crossed_home") && !st.has("dawn_street_hint")) {
        st.set("dawn_street_hint");
        ctx.hint(st.has("choice_street") ? "Morning on the Calle de las Velas. Find Don Teo by the fountain." : "Morning on the Calle de las Velas. Abuela is waiting at home.", 6);
      }
      if (!st.has("street_card")) {
        st.set("street_card");
        ctx.chapterCard("Chapter II", "Calle de las Velas", "Every window lit, every doorway open.");
      }
    },
    dispose: () => disposeScene(scene),
  };
}
