import * as THREE from "three";
import { glowTexture } from "./textures";

export interface SkyColours {
  top: number;
  mid: number;
  horizon: number;
  /** Warm glow band near the horizon (sunset afterglow / city glow). */
  glow: number;
  stars: number;
}

/** Gradient sky dome with a horizon glow, star field and a painted moon. */
export function createSky(c: SkyColours, opts: { moon?: THREE.Vector3; starCount?: number; radius?: number } = {}): THREE.Group {
  const g = new THREE.Group();
  const radius = opts.radius ?? 400;
  const geo = new THREE.SphereGeometry(radius, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(c.top) },
      mid: { value: new THREE.Color(c.mid) },
      horizon: { value: new THREE.Color(c.horizon) },
      glowCol: { value: new THREE.Color(c.glow) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; uniform vec3 glowCol; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.22, h));
        col = mix(col, top, smoothstep(0.2, 0.75, h));
        float band = exp(-abs(h - 0.02) * 14.0);
        col += glowCol * band * 0.55;
        col = mix(col, horizon * 0.45, smoothstep(0.0, -0.3, h));
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(geo, m);
  dome.renderOrder = -10;
  g.add(dome);

  const n = opts.starCount ?? 900;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const sc = new THREE.Color(c.stars);
  for (let i = 0; i < n; i++) {
    const u = Math.random() * Math.PI * 2;
    const v = 0.12 + Math.random() * 0.88;
    const r = radius * 0.95;
    pos[i * 3] = Math.cos(u) * Math.sqrt(1 - v * v) * r;
    pos[i * 3 + 1] = v * r;
    pos[i * 3 + 2] = Math.sin(u) * Math.sqrt(1 - v * v) * r;
    const b = 0.5 + Math.random() * 1.6;
    col[i * 3] = sc.r * b;
    col[i * 3 + 1] = sc.g * b;
    col[i * 3 + 2] = sc.b * b;
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true }));
  g.add(stars);

  if (opts.moon) {
    const moon = new THREE.Mesh(
      new THREE.CircleGeometry(14, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1d6).multiplyScalar(1.6), fog: false, toneMapped: false }),
    );
    moon.position.copy(opts.moon);
    moon.lookAt(0, 0, 0);
    g.add(moon);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xcfe0ff, transparent: true, opacity: 0.5, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.copy(opts.moon).multiplyScalar(0.98);
    halo.scale.setScalar(110);
    g.add(halo);
  }
  return g;
}
