import * as THREE from "three";
import { FestiveColours, Palette } from "../config/palette";
import { accordion, drum, trumpet } from "../actors/props";
import { Candles, PapelPicado, PetalDrift, StringLights, bench, building, lampPost, paperLantern } from "../engine/decor";
import { batchStatic, box, cyl, glow, mat, plaster, sphere } from "../engine/kit";
import { glowTexture, tileTexture } from "../engine/textures";
import { addNpc, boundary, district, exitArch, floor, motes, pointLight, signpost, talkTo, tintCloth } from "./cityKit";
import type { GameContext, GameScene, Interactable, MusicTarget, Trigger } from "./types";
import { disposeScene } from "./types";

const R = 15;
const STAGE = { x: 0, z: -8, r: 3.4, h: 0.9 };

/**
 * Plaza del Compás — the music plaza. Magenta and gold stage light, a domed
 * bandstand with Maestro Ruperto's band, a dance floor full of spirits and,
 * on the east tower, the giant metronome that gives the plaza its name and
 * keeps time for the whole City.
 */
export function buildPlaza(ctx: GameContext): GameScene {
  const st = ctx.state;
  const d = district({
    sky: { top: 0x1a0626, mid: 0x4a1150, horizon: 0xc0307a, glow: 0xffb040, stars: 0xffe8f4 },
    fog: 0x3a0f3a,
    fogDensity: 0.014,
    hemi: [0xff9ad0, 0x2a0f30, 1.0],
    key: { colour: 0xffd2a0, intensity: 0.7, pos: [16, 30, 20], extent: 22 },
  });
  const { scene, world, statics, updatables } = d;

  // ---------------------------------------------------------------- ground: a round plaza of magenta and gold tiles
  const tiles = tileTexture();
  tiles.repeat.set(8, 8);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R + 1, R + 1, 0.4, 64), mat(0xffc8e0, { map: tiles, rough: 0.7 }));
  disc.position.y = -0.2;
  disc.receiveShadow = true;
  statics.add(disc);
  world.box([-R - 1, -0.4, -R - 1], [R + 1, 0, R + 1]);
  // the dance floor: a gold and magenta checkerboard ring
  const dance = new THREE.Group();
  dance.position.set(0, 0.015, 3);
  statics.add(dance);
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      if (i * i + j * j > 11) continue;
      const tile = box(dance, 1.18, 0.02, 1.18, mat((i + j) & 1 ? Palette.mustard : Palette.rose, { rough: 0.5, emissive: (i + j) & 1 ? Palette.mustard : Palette.rose, emissiveIntensity: 0.12 }), i * 1.2, 0, j * 1.2, { cast: false });
      tile.receiveShadow = true;
    }

  // ---------------------------------------------------------------- the ring of buildings
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.3) continue; // west gap: the arch to the market
    if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.2) continue; // east: the metronome tower
    const x = Math.cos(a) * (R + 3.2);
    const z = Math.sin(a) * (R + 3.2);
    const h = 6 + ((i * 7) % 5);
    const g = building({ x: 0, z: 0, w: 6.5, d: 5, h, wall: [Palette.rose, Palette.violet, Palette.pink, Palette.mustard, Palette.cream][i % 5], trim: [Palette.mustard, Palette.teal, Palette.cream][i % 3], door: Palette.woodDark, face: 2, balcony: i % 2 === 0, roof: i % 3 ? "flat" : "tile", seed: 700 + i * 11, windowsLit: 0.9 });
    g.position.set(x, 0, z);
    g.rotation.y = -a - Math.PI / 2;
    statics.add(g);
  }
  // round boundary of slices
  for (let k = 0; k < 80; k++) {
    const a = (k / 80) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.12) continue;
    world.boxAt(Math.cos(a) * (R + 0.2), 4, Math.sin(a) * (R + 0.2), 1.6, 8, 1.6, { noCamera: true });
  }

  // ---------------------------------------------------------------- the bandstand (north)
  const stand = new THREE.Group();
  stand.position.set(STAGE.x, 0, STAGE.z);
  statics.add(stand);
  const oct = new THREE.Mesh(new THREE.CylinderGeometry(STAGE.r, STAGE.r + 0.2, STAGE.h, 8), plaster(Palette.cream));
  oct.position.y = STAGE.h / 2;
  stand.add(oct);
  const trim = new THREE.Mesh(new THREE.CylinderGeometry(STAGE.r + 0.05, STAGE.r + 0.05, 0.14, 8), mat(Palette.rose));
  trim.position.y = STAGE.h - 0.05;
  stand.add(trim);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * (STAGE.r - 0.3);
    const pz = Math.sin(a) * (STAGE.r - 0.3);
    cyl(stand, 0.1, 0.12, 3.4, mat(Palette.mustard, { metal: 0.6, rough: 0.35 }), px, STAGE.h + 1.7, pz, 8);
    if (pz < 1.0) world.boxAt(STAGE.x + px, STAGE.h + 1.7, STAGE.z + pz, 0.3, 3.4, 0.3, { noCamera: true });
  }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(STAGE.r + 0.3, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(Palette.rose, { rough: 0.5, emissive: Palette.rose, emissiveIntensity: 0.15 }));
  dome.scale.y = 0.55;
  dome.position.y = STAGE.h + 3.4;
  stand.add(dome);
  sphere(stand, 0.3, glow(Palette.mustard, 2.5), 0, STAGE.h + 5.4, 0);
  // stage platform collider (octagon ≈ a few boxes) and a front stair ramp
  world.box([STAGE.x - STAGE.r * 0.92, 0, STAGE.z - STAGE.r * 0.92], [STAGE.x + STAGE.r * 0.92, STAGE.h, STAGE.z + STAGE.r * 0.92]);
  world.box([STAGE.x - STAGE.r * 0.6, 0, STAGE.z - STAGE.r - 0.15], [STAGE.x + STAGE.r * 0.6, STAGE.h, STAGE.z + STAGE.r + 0.15]);
  world.box([STAGE.x - STAGE.r - 0.15, 0, STAGE.z - STAGE.r * 0.6], [STAGE.x + STAGE.r + 0.15, STAGE.h, STAGE.z + STAGE.r * 0.6]);
  // the ramp tops out exactly at the stage's front edge so the last stride never meets a lip
  const front = STAGE.z + STAGE.r + 0.15;
  for (let i = 0; i < 3; i++) box(statics, 2.2, 0.3 * (i + 1), 0.62, plaster(Palette.cream), STAGE.x, 0.15 * (i + 1), front + 1.55 - i * 0.62, { tile: 1 });
  world.ramp([STAGE.x - 1.1, 0, front], [STAGE.x + 1.1, STAGE.h, front + 1.86], "z", -1);
  // the guest musician's spot: a glowing rosette on the stage floor
  const spot = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.55, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(Palette.candle).multiplyScalar(1.5), transparent: true, opacity: 0.8 }));
  spot.rotation.x = -Math.PI / 2;
  spot.position.set(STAGE.x + 0.9, STAGE.h + 0.02, STAGE.z + 1.4);
  scene.add(spot);
  updatables.push((_dt, t) => ((spot.material as THREE.MeshBasicMaterial).opacity = 0.5 + Math.sin(t * 3) * 0.3));

  // ---------------------------------------------------------------- stage lights: magenta and gold
  const beams: THREE.Mesh[] = [];
  for (const [x, z, c] of [
    [-6, -11, Palette.rose],
    [6, -11, Palette.mustard],
    [-9, -3, Palette.pink],
    [9, -3, Palette.marigold],
  ] as [number, number, number][]) {
    cyl(statics, 0.1, 0.14, 6, mat(Palette.shadow, { metal: 0.6, rough: 0.4 }), x, 3, z, 8);
    world.boxAt(x, 3, z, 0.35, 6, 0.35, { noCamera: true });
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 0.5, 10), mat(Palette.shadow, { metal: 0.6 }));
    head.position.set(x, 6.1, z);
    statics.add(head);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.6, 7, 16, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    beam.position.set(x, 6.1, z);
    beam.geometry.translate(0, -3.5, 0);
    beam.lookAt(STAGE.x, 0, STAGE.z + 2);
    beam.rotateX(-Math.PI / 2);
    scene.add(beam);
    beams.push(beam);
    pointLight(d, x * 0.6, 3.5, z * 0.6 + STAGE.z * 0.4, c, 14, 14);
  }

  // ---------------------------------------------------------------- the metronome tower (east landmark)
  const tower = new THREE.Group();
  tower.position.set(R + 3.5, 0, 0);
  statics.add(tower);
  box(tower, 5, 13, 5, plaster(Palette.violet), 0, 6.5, 0, { tile: 3 });
  box(tower, 5.4, 0.4, 5.4, plaster(Palette.mustard), 0, 13.1, 0);
  world.boxAt(R + 3.5, 6.5, 0, 5, 13, 5);
  // the metronome on its face (facing the plaza, -x)
  const metro = new THREE.Group();
  metro.position.set(R + 0.9, 7.5, 0);
  metro.rotation.y = -Math.PI / 2;
  scene.add(metro);
  const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.2, 6.5, 4), mat(Palette.woodDark, { rough: 0.5 }));
  casing.rotation.y = Math.PI / 4;
  casing.scale.z = 0.25;
  metro.add(casing);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 5), mat(Palette.cream, { emissive: Palette.candle, emissiveIntensity: 0.25 }));
  face.position.z = 0.4;
  metro.add(face);
  const pendulum = new THREE.Group();
  pendulum.position.set(0, -2.6, 0.5);
  metro.add(pendulum);
  const rod = new THREE.Mesh(new THREE.BoxGeometry(0.12, 5, 0.06), mat(Palette.mustard, { metal: 0.8, rough: 0.3 }));
  rod.position.y = 2.5;
  pendulum.add(rod);
  const weight = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.2), glow(Palette.rose, 1.8));
  weight.position.y = 3.6;
  pendulum.add(weight);
  const beatsPerSec = 116 / 60;
  updatables.push((_dt, t) => (pendulum.rotation.z = Math.sin(t * Math.PI * beatsPerSec) * 0.42));
  pointLight(d, R - 1, 6, 0, Palette.rose, 16, 14);

  // ---------------------------------------------------------------- dressing
  for (const [x, z, r] of [
    [-10, 6, 1.2],
    [-6, 10.5, 0.6],
    [6, 10.5, -0.6],
    [10, 6, -1.2],
  ] as [number, number, number][]) {
    bench(statics, x, z, r + Math.PI, 2.0);
    world.boxAt(x, 0.4, z, 1.6, 0.8, 1.6, { noCamera: true });
  }
  for (const [x, z] of [
    [-12, -4],
    [12, -6],
    [-4, 13],
    [4, 13],
  ]) {
    lampPost(statics, x, z, 3.4);
    world.boxAt(x, 1.7, z, 0.25, 3.4, 0.25, { noCamera: true });
  }
  const papel = new PapelPicado();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    papel.line(new THREE.Vector3(0, 7.5, STAGE.z + 2), new THREE.Vector3(Math.cos(a) * 14, 5.6, Math.sin(a) * 14), 1.2, 0.6, k);
  }
  papel.build();
  scene.add(papel.group);
  updatables.push(papel.update);
  const lights = new StringLights([Palette.rose, Palette.mustard, Palette.candleHot, Palette.pink]);
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const b = a + Math.PI * 0.55;
    lights.line(new THREE.Vector3(Math.cos(a) * 13.5, 5.2, Math.sin(a) * 13.5), new THREE.Vector3(Math.cos(b) * 13.5, 5.2, Math.sin(b) * 13.5), 1.4, 0.8);
  }
  lights.build(2.4);
  scene.add(lights.group);
  updatables.push(lights.update);
  const candles = new Candles();
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.25) continue;
    candles.cluster(Math.cos(a) * (R - 0.6), 0, Math.sin(a) * (R - 0.6), 3, 0.25);
  }
  candles.cluster(STAGE.x - 2, STAGE.h, STAGE.z + 2.2, 3, 0.3).cluster(STAGE.x + 2, STAGE.h, STAGE.z + 2.2, 3, 0.3);
  candles.build();
  scene.add(candles.group);
  updatables.push(candles.update);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const l = paperLantern(scene, Math.cos(a) * 8, 6, Math.sin(a) * 8 + 1, FestiveColours[(i * 2) % 8], 1.4);
    updatables.push((_dt, t) => (l.position.y = 6 + Math.sin(t + i) * 0.15));
  }
  const petals = new PetalDrift(160, new THREE.Box3(new THREE.Vector3(-R, 0.3, -R), new THREE.Vector3(R, 8, R)), 0.18);
  (petals.points.material as THREE.PointsMaterial).color.set(Palette.pink).multiplyScalar(1.6);
  scene.add(petals.points);
  updatables.push(petals.update);
  motes(d, new THREE.Box3(new THREE.Vector3(-30, 8, -30), new THREE.Vector3(30, 30, 30)), 60, Palette.mustard, 0.8, 0.3);

  // confetti burst used when the band (and later Chela) plays
  const confetti = new THREE.Group();
  scene.add(confetti);
  const confettiBits: { m: THREE.Sprite; v: THREE.Vector3; life: number }[] = [];
  const burst = () => {
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(FestiveColours[i % 8]).multiplyScalar(1.6), transparent: true, depthWrite: false }));
      m.scale.setScalar(0.25);
      m.position.set(STAGE.x + (Math.random() - 0.5) * 3, STAGE.h + 4.5, STAGE.z + (Math.random() - 0.5) * 3);
      confetti.add(m);
      const a = Math.random() * Math.PI * 2;
      confettiBits.push({ m, v: new THREE.Vector3(Math.cos(a) * 3, 3 + Math.random() * 2, Math.sin(a) * 3), life: 2.2 });
    }
  };
  updatables.push((dt) => {
    for (const b of confettiBits) {
      b.life -= dt;
      b.v.y -= dt * 4;
      b.m.position.addScaledVector(b.v, dt);
      b.m.material.opacity = Math.max(0, Math.min(1, b.life));
    }
    for (const b of confettiBits.filter((x) => x.life <= 0)) {
      confetti.remove(b.m);
      b.m.material.dispose();
    }
    for (let i = confettiBits.length - 1; i >= 0; i--) if (confettiBits[i].life <= 0) confettiBits.splice(i, 1);
  });

  // ---------------------------------------------------------------- the exit to the market
  const triggers: Trigger[] = [
    exitArch(d, { id: "to_market", x: -R - 0.4, z: 0, rotY: Math.PI / 2, colour: Palette.marigold, title: "Mercado de los Ecos", sub: "crafts · instruments · the gondola", onEnter: () => ctx.goTo("market", "from_plaza") }),
  ];
  floor(d, -R - 3, -2.5, -R + 1, 2.5, 0, mat(0xffc8e0, { map: tiles, rough: 0.7 }), 0.4);
  boundary(d, -R - 2.2, -2.5, -R - 1.8, 2.5);
  boundary(d, -R - 3, -2.9, -R + 0.5, -2.5, 0, 8, true);
  boundary(d, -R - 3, 2.5, -R + 0.5, 2.9, 0, 8, true);
  signpost(d, -11.5, -2.6, [
    ["Mercado · Gondola", Math.PI, Palette.marigold],
    ["Bandstand", Math.PI / 2 + 0.6, Palette.rose],
  ]);

  // ---------------------------------------------------------------- the band and the crowd
  const chelaBack = () => st.has("chela_returned");
  const ruperto = addNpc(ctx, d, "ruperto", { id: "ruperto", name: "Maestro Ruperto", position: new THREE.Vector3(STAGE.x - 0.6, STAGE.h, STAGE.z + 1.9), yaw: 0.2, base: st.has("ruperto_confronted") && !chelaBack() ? "Sad" : "Talk" });
  const tuba = addNpc(ctx, d, "spirit_stout", { id: "b1", name: "Bandsman", position: new THREE.Vector3(STAGE.x - 2.0, STAGE.h, STAGE.z - 0.6), yaw: 0.5, base: "Play", facePlayer: false }, { tint: tintCloth(0.9) });
  tuba.char.attach(trumpet(), "hand.R", [0, -0.05, 0.12], [Math.PI / 2, 0, 0], true);
  const drummer = addNpc(ctx, d, "spirit_dancer", { id: "b2", name: "Bandsman", position: new THREE.Vector3(STAGE.x, STAGE.h, STAGE.z - 1.6), yaw: 0, base: "Play", facePlayer: false }, { tint: tintCloth(0.15) });
  drummer.char.attach(drum(), "chest", [0, -0.25, 0.25], [0, 0, 0]);
  const squeeze = addNpc(ctx, d, "spirit_stout", { id: "b3", name: "Bandsman", position: new THREE.Vector3(STAGE.x + 2.0, STAGE.h, STAGE.z - 0.6), yaw: -0.5, base: "Play", facePlayer: false }, { tint: tintCloth(0.45) });
  squeeze.char.attach(accordion(), "chest", [0, -0.05, 0.22], [0, 0, 0]);
  const chela = addNpc(ctx, d, "chela", { id: "chela", name: "Chela", position: new THREE.Vector3(STAGE.x + 1.9, STAGE.h, STAGE.z + 0.9), yaw: -0.4, base: "Play" });
  chela.char.attach(trumpet(), "hand.R", [0, -0.05, 0.12], [Math.PI / 2, 0, 0], true);
  chela.root.visible = chelaBack();
  // an empty chair where the trumpeter used to sit
  const chair = new THREE.Group();
  chair.position.set(STAGE.x + 1.9, STAGE.h, STAGE.z + 0.9);
  scene.add(chair);
  box(chair, 0.5, 0.06, 0.5, mat(Palette.wood), 0, 0.48, 0);
  box(chair, 0.5, 0.6, 0.06, mat(Palette.wood), 0, 0.8, -0.22);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(chair, 0.05, 0.48, 0.05, mat(Palette.woodDark), sx * 0.2, 0.24, sz * 0.2);
  chair.visible = !chelaBack();
  const dancers = [
    addNpc(ctx, d, "spirit_dancer", { id: "d1", name: "Spirit", position: new THREE.Vector3(-1.6, 0, 2.2), yaw: 0.5, base: "Dance", facePlayer: false }, { tint: tintCloth(0.05) }),
    addNpc(ctx, d, "spirit_stout", { id: "d2", name: "Spirit", position: new THREE.Vector3(1.4, 0, 3.6), yaw: -2.2, base: "Dance", facePlayer: false }, { tint: tintCloth(0.6) }),
    addNpc(ctx, d, "spirit_dancer", { id: "d3", name: "Spirit", position: new THREE.Vector3(-0.4, 0, 5.4), yaw: 2.8, base: "Dance", facePlayer: false }, { tint: tintCloth(0.33) }),
    addNpc(ctx, d, "marisol", { id: "d4", name: "Spirit", position: new THREE.Vector3(2.8, 0, 1.4), yaw: -0.9, base: "Dance", facePlayer: false }, { tint: tintCloth(0.5) }),
  ];
  const crowd = [
    addNpc(ctx, d, "spirit_stout", { id: "c1", name: "Spirit", position: new THREE.Vector3(-6.4, 0, -2.4), yaw: -2.4, base: "Idle" }, { tint: tintCloth(0.25) }),
    addNpc(ctx, d, "spirit_dancer", { id: "c2", name: "Spirit", position: new THREE.Vector3(6.2, 0, -1.8), yaw: 2.4, base: "Cheer", facePlayer: false }, { tint: tintCloth(0.72) }),
    addNpc(ctx, d, "spirit_dancer", { id: "c3", name: "Spirit", position: new THREE.Vector3(-8, 0, 8), yaw: 0, path: [new THREE.Vector3(-8, 0, 8), new THREE.Vector3(0, 0, 11), new THREE.Vector3(8, 0, 8), new THREE.Vector3(0, 0, -1.5)], speed: 0.8 }, { tint: tintCloth(0.9) }),
  ];
  const npcs = [ruperto, tuba, drummer, squeeze, chela, ...dancers, ...crowd];

  const interactables: Interactable[] = [
    { ...talkTo(ctx, ruperto, "ruperto", "Talk to Maestro Ruperto", 2.4), radius: 3.4 },
    { ...talkTo(ctx, chela, "chela_plaza", "Talk to Chela", 2.3), enabled: chelaBack },
    { id: "chair", position: chair.position, radius: 1.8, label: "Look at the empty chair", action: () => ctx.talk("empty_chair"), marker: 0, enabled: () => !chelaBack() },
    { ...talkTo(ctx, crowd[0], "plaza_spirit", "Chat with the spirit", 0), radius: 2.0 },
    { id: "metronome", position: new THREE.Vector3(R - 1.2, 0, 0), radius: 2.4, label: "Read the plaque under the metronome", action: () => ctx.talk("metronome"), marker: 0 },
  ];

  const musicTargets: MusicTarget[] = [];

  const hooks: Record<string, () => void> = {
    "band:cheer": () => {
      burst();
      ctx.audio.sfxPlay("success");
      for (const n of [...dancers, ...crowd]) n.char.playOnce("Cheer", n.base, 2);
    },
    "ruperto:confess": () => {
      ruperto.setBase("Sad");
      ctx.cinematic(ruperto.headPosition, 2.6, () => {
        ctx.audio.sfxPlay("magic");
        for (const n of [...dancers, ...crowd]) n.char.playOnce("Cheer", n.base, 2);
      });
    },
    "chela:return": () => {
      chela.root.visible = true;
      chair.visible = false;
      ruperto.setBase("Talk");
      burst();
      ctx.audio.variation = Math.max(ctx.audio.variation, 2);
      ctx.cinematic(chela.headPosition, 3.0, () => ctx.celebrate());
    },
  };

  updatables.push((_dt, t) => {
    beams.forEach((b, i) => ((b.material as THREE.MeshBasicMaterial).opacity = 0.06 + Math.max(0, Math.sin(t * Math.PI * beatsPerSec + i * 1.3)) * 0.07));
  });

  batchStatic(statics);

  return {
    id: "plaza",
    scene,
    world,
    interactables,
    musicTargets,
    triggers,
    npcs,
    spawns: {
      from_market: { pos: new THREE.Vector3(-R + 4.2, 0, 0), yaw: Math.PI / 2 },
      stage: { pos: new THREE.Vector3(STAGE.x + 0.9, STAGE.h, STAGE.z + 1.4), yaw: 0 },
    },
    env: { track: "plaza", camera: "exterior", killY: -8, bloom: 0.9, exposure: 1.1 },
    updatables,
    hooks,
    musicProximity: (p) => Math.max(0, 1 - Math.hypot(p.x - STAGE.x, p.z - STAGE.z) / 18),
    hints: () => {
      if (!st.has("met_ruperto")) return ["The bandstand is the domed pavilion at the north of the plaza. Maestro Ruperto is the one in the magenta coat."];
      if (!st.has("band_played")) return ["Talk to Ruperto to play along with his band. Watch the lanes: pluck each string as its marker reaches the line.", "If the band is too fast, ask them to slow down after a try — nobody minds."];
      if (!st.has("met_chela")) return ["Ruperto's trumpeter, Chela, went up to the rooftops of the Barrio de los Puentes. The way there is through the market's north-east stairway."];
      if (!st.has("ruperto_confronted")) return ["Bring Chela's trumpet mute back to Ruperto on the bandstand."];
      if (!st.knows("var_trumpet") && !st.has("seven_strings")) return ["The Trumpet's Answer climbs higher than five strings can reach. Lucho the luthier in the market can add two more."];
      if (!st.knows("var_trumpet")) return [chelaBack() ? "Talk to Chela on the bandstand — she'll teach you her Answer." : "Talk to Ruperto again — he'll teach you the Answer."];
      if (st.has("ruperto_secret") && !st.has("chela_returned")) return ["Chela is still on her rooftop. Maybe it isn't too late for Ruperto to tell the plaza the truth."];
      return [];
    },
    onEnter: () => {
      if (!st.has("visited_plaza")) {
        st.set("visited_plaza");
        ctx.chapterCard("Chapter V", "Plaza del Compás", "The whole City keeps time by this plaza.");
      }
    },
    dispose: () => {
      d.offs.forEach((f) => f());
      disposeScene(scene);
    },
  };
}
