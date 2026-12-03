import * as THREE from "three";
import { Palette } from "../config/palette";
import { glow, mat } from "../engine/kit";

/** Hand-held props, modelled to match the figurine style. Local +z faces the holder's front. */

export function guitarrita(): THREE.Group {
  const g = new THREE.Group();
  const body = mat(Palette.adobe, { rough: 0.55 });
  const dark = mat(Palette.woodDark, { rough: 0.6 });
  const lower = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 12), body);
  lower.scale.set(1, 1.05, 0.32);
  const upper = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 12), body);
  upper.scale.set(1, 1, 0.32);
  upper.position.y = 0.17;
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.045, 16), mat(Palette.shadow));
  hole.position.set(0, 0.1, 0.053);
  const rosette = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.009, 6, 20), mat(Palette.teal));
  rosette.position.set(0, 0.1, 0.052);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.018, 0.02), dark);
  bridge.position.set(0, -0.06, 0.05);
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.34, 0.03), dark);
  neck.position.set(0, 0.42, 0.02);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, 0.03), mat(Palette.scarlet));
  head.position.set(0, 0.63, 0.015);
  head.rotation.x = -0.25;
  g.add(lower, upper, hole, rosette, bridge, neck, head);
  // five strings
  const strM = new THREE.MeshBasicMaterial({ color: 0xf4e7ce });
  for (let i = 0; i < 5; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.66, 0.003), strM);
    s.position.set(-0.016 + i * 0.008, 0.27, 0.058);
    g.add(s);
  }
  // painted marigolds on the lower bout
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), mat(Palette.marigold, { emissive: Palette.marigoldDeep, emissiveIntensity: 0.4 }));
    f.position.set(-0.08 + i * 0.03, -0.09 + (i % 2) * 0.03, 0.045);
    f.scale.z = 0.4;
    g.add(f);
  }
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return g;
}

export function accordion(): THREE.Group {
  const g = new THREE.Group();
  const side = mat(Palette.scarlet, { rough: 0.5 });
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.16), side);
    p.position.x = s * 0.17;
    g.add(p);
    for (let k = 0; k < 6; k++) {
      const key = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), mat(Palette.cream));
      key.position.set(s * 0.2, -0.1 + k * 0.04, 0.05);
      g.add(key);
    }
  }
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.15), mat(i % 2 ? Palette.cream : Palette.teal));
    b.position.x = -0.12 + i * 0.04;
    b.name = "bellows";
    g.add(b);
  }
  g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  return g;
}

export function lantern(): THREE.Group {
  const g = new THREE.Group();
  const iron = mat(Palette.shadow, { metal: 0.6, rough: 0.4 });
  const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.2, 6, 1, true), mat(Palette.mustard, { metal: 0.5, rough: 0.4, side: THREE.DoubleSide }));
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), glow(Palette.candle, 6));
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 6), iron);
  top.position.y = 0.14;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 4, 12), iron);
  ring.position.y = 0.2;
  g.add(cage, flame, top, ring);
  const light = new THREE.PointLight(Palette.candle, 2.5, 5, 1.6);
  g.add(light);
  return g;
}

export function trumpet(): THREE.Group {
  const g = new THREE.Group();
  const brass = mat(Palette.mustard, { metal: 0.8, rough: 0.3 });
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 8), brass);
  tube.rotation.x = Math.PI / 2;
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.14, 14, 1, true), brass);
  bell.rotation.x = -Math.PI / 2;
  bell.position.z = 0.22;
  const valves = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.08), brass);
  valves.position.y = 0.03;
  g.add(tube, bell, valves);
  return g;
}

export function drum(): THREE.Group {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 18), mat(Palette.cobalt));
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.02, 18), mat(Palette.cream));
  head.position.y = 0.15;
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.225, 0.015, 6, 24), mat(Palette.mustard));
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.1;
  g.add(shell, head, band);
  return g;
}

/** Lucho's repair: two extra strings (in the new notes' colours) and two bone pegs. Idempotent. */
export function addGuitarStrings(g: THREE.Group): void {
  if (g.getObjectByName("seven_strings")) return;
  const extra = new THREE.Group();
  extra.name = "seven_strings";
  const cols = [0x7ef0e0, 0xff6f61];
  cols.forEach((c, i) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.66, 0.003), new THREE.MeshBasicMaterial({ color: c }));
    s.position.set(-0.024 + i * 0.048, 0.27, 0.06);
    extra.add(s);
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 6), mat(0xf4e7ce));
    peg.rotation.z = Math.PI / 2;
    peg.position.set(i ? 0.05 : -0.05, 0.64, 0.015);
    extra.add(peg);
  });
  g.add(extra);
}
