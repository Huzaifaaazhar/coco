import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import type { Quality } from "../systems/save";

/** Colour grade + vignette — the "global volume" of the look. */
const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    vignette: { value: 0.28 },
    saturation: { value: 1.1 },
    warmth: { value: 0.03 },
    fade: { value: 0 },
    /** Split-tone: cool violet into the shadows, warm amber into the highlights. */
    split: { value: 1 },
    contrast: { value: 0.14 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette; uniform float saturation; uniform float warmth; uniform float fade;
    uniform float split; uniform float contrast;
    varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299,0.587,0.114));
      c.rgb = mix(vec3(l), c.rgb, saturation);
      c.r += warmth * 0.6; c.b -= warmth * 0.4;
      // split-tone: night-blue shadows, candle-warm highlights
      vec3 cool = vec3(0.86, 0.9, 1.16);
      vec3 warm = vec3(1.07, 0.99, 0.86);
      c.rgb *= mix(vec3(1.0), mix(cool, warm, smoothstep(0.04, 0.7, l)), split);
      // gentle filmic S-curve
      vec3 sc = clamp(c.rgb, 0.0, 1.0);
      c.rgb = mix(c.rgb, sc * sc * (3.0 - 2.0 * sc), contrast);
      vec2 d = vUv - 0.5;
      float v = smoothstep(0.85, 0.2, length(d * vec2(1.15, 1.0)));
      c.rgb *= mix(1.0 - vignette, 1.0, v);
      c.rgb = mix(c.rgb, vec3(0.0), fade);
      gl_FragColor = c;
    }`,
};

export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloom: UnrealBloomPass | null = null;
  private bokeh: BokehPass | null = null;
  readonly grade = new ShaderPass(GradeShader);
  quality: Quality;
  /** Lower the resolution a little when frames are slow, and raise it again when there is headroom. */
  adaptive = true;
  private dprMax = 1;
  private dprScale = 1;
  private slow = 0;
  private fast = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    quality: Quality,
  ) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== "low", powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyQuality(quality);
  }

  applyQuality(q: Quality): void {
    this.quality = q;
    // low is for weak GPUs: render at 80% and let the upscale soften it
    this.dprMax = q === "low" ? 0.8 : Math.min(window.devicePixelRatio || 1, q === "high" ? 2 : 1.5);
    this.dprScale = 1;
    this.renderer.setPixelRatio(this.dprMax);
    this.renderer.shadowMap.enabled = q !== "low";
    this.composer?.dispose();
    this.composer = null;
    if (q !== "low") {
      this.composer = new EffectComposer(this.renderer);
      this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
      this.composer.addPass(this.renderPass);
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), q === "high" ? 0.55 : 0.45, 0.55, 0.92);
      this.composer.addPass(this.bloom);
      if (q === "high") {
        // shallow depth of field on the player: the festival behind softens like a long lens
        this.bokeh = new BokehPass(new THREE.Scene(), new THREE.PerspectiveCamera(), { focus: 4, aperture: 0.0016, maxblur: 0.005 });
        this.composer.addPass(this.bokeh);
      } else this.bokeh = null;
      this.composer.addPass(new OutputPass());
      this.composer.addPass(this.grade);
    }
    this.resize();
  }

  /**
   * Low quality drops normal maps (surface relief, cloth weave): at 80% resolution
   * they barely read, and they are the most expensive texture lookups per pixel.
   * Higher presets put them back. Safe to call repeatedly.
   */
  applyMaterialDetail(root: THREE.Object3D): void {
    const low = this.quality === "low";
    root.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      if (!mats) return;
      for (const m of Array.isArray(mats) ? mats : [mats]) {
        const sm = m as THREE.MeshStandardMaterial;
        if (low && sm.normalMap) {
          sm.userData.normalMap = sm.normalMap;
          sm.normalMap = null;
          sm.needsUpdate = true;
        } else if (!low && !sm.normalMap && sm.userData.normalMap) {
          sm.normalMap = sm.userData.normalMap;
          sm.needsUpdate = true;
        }
      }
    });
  }

  /** Feed the real (unclamped) frame time; adjusts the pixel ratio between 60% and 100% of the quality's maximum. */
  adapt(frameSeconds: number): void {
    if (!this.adaptive || frameSeconds > 0.5) return;
    if (frameSeconds > 1 / 38) {
      this.slow += frameSeconds;
      this.fast = 0;
    } else if (frameSeconds < 1 / 70) {
      this.fast += frameSeconds;
      this.slow = Math.max(0, this.slow - frameSeconds);
    } else this.slow = Math.max(0, this.slow - frameSeconds * 0.5);
    let next = this.dprScale;
    if (this.slow > 2 && this.dprScale > 0.6) next = Math.max(0.6, this.dprScale - 0.15);
    else if (this.fast > 5 && this.dprScale < 1) next = Math.min(1, this.dprScale + 0.1);
    if (next !== this.dprScale) {
      this.dprScale = next;
      this.slow = this.fast = 0;
      this.renderer.setPixelRatio(Math.max(0.5, this.dprMax * next));
      this.resize();
    }
  }

  get resolutionScale(): number {
    return this.dprScale;
  }

  setBloom(strength: number, threshold = 0.92): void {
    if (this.bloom) {
      this.bloom.strength = strength;
      this.bloom.threshold = threshold;
    }
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer?.setSize(w, h);
  }

  get aspect(): number {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return w / Math.max(1, h);
  }

  /**
   * Compile every material in the scene now (behind the loading fade) rather
   * than the first time each one comes into view, which shows up as a hitch.
   * Compiled against the same target the real frame draws into, so the
   * shader variants match.
   */
  precompile(scene: THREE.Scene, camera: THREE.Camera): void {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    if (this.composer) r.setRenderTarget(this.composer.readBuffer);
    try {
      r.compile(scene, camera);
      // compile() builds shaders but textures only upload on their first draw;
      // upload them now too, or a character's atlas stalls the frame the first
      // time they walk into view
      const seen = new Set<THREE.Texture>();
      scene.traverse((o) => {
        const mats = (o as THREE.Mesh).material;
        if (!mats) return;
        for (const m of Array.isArray(mats) ? mats : [mats]) {
          for (const v of Object.values(m)) if (v instanceof THREE.Texture && !seen.has(v) && v.image) seen.add(v);
        }
      });
      for (const t of seen) r.initTexture(t);
    } catch {
      /* best effort: anything missed compiles on first use as before */
    }
    r.setRenderTarget(prev);
  }

  /** Distance from the camera to whatever should be sharp (normally the player). */
  focusDistance = 4;

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.composer && this.renderPass) {
      this.renderPass.scene = scene;
      this.renderPass.camera = camera;
      if (this.bokeh) {
        const b = this.bokeh as unknown as { scene: THREE.Scene; camera: THREE.Camera; uniforms: Record<string, { value: number }> };
        b.scene = scene;
        b.camera = camera;
        b.uniforms.focus.value = this.focusDistance;
        const pc = camera as THREE.PerspectiveCamera;
        b.uniforms.nearClip.value = pc.near;
        b.uniforms.farClip.value = pc.far;
      }
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }
}
