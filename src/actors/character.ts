import * as THREE from "three";
import type { CharacterAsset } from "../engine/assets";

const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

interface MorphSlot {
  mesh: THREE.Mesh;
  index: number;
}

/** Facial expression presets: morph-target weights layered under blinks and speech. */
export const EXPRESSIONS: Record<string, Record<string, number>> = {
  neutral: {},
  happy: { mouth_smile: 0.85, brow_up: 0.3, squint: 0.3 },
  joy: { mouth_smile: 1, mouth_open: 0.35, brow_up: 0.5, squint: 0.45 },
  sad: { mouth_frown: 0.75, brow_sad: 1, squint: 0.15 },
  surprised: { wide: 0.85, brow_up: 1, mouth_O: 0.65 },
  angry: { brow_angry: 1, squint: 0.45, mouth_frown: 0.45 },
  think: { brow_angry: 0.35, brow_up: 0.25, squint: 0.25, mouth_frown: 0.2 },
  focus: { mouth_smile: 0.45, squint: 0.2, brow_up: 0.15 },
};

/** The expression a clip implies when nobody has asked for a specific one. */
const CLIP_EXPRESSION: Record<string, string> = {
  Cheer: "joy",
  Laugh: "joy",
  Dance: "happy",
  Wave: "happy",
  Sad: "sad",
  Surprised: "surprised",
  Think: "think",
  Play: "focus",
  Nod: "happy",
};

const MORPH_NAMES = ["blink", "squint", "wide", "brow_up", "brow_angry", "brow_sad", "mouth_open", "mouth_smile", "mouth_frown", "mouth_O", "mouth_wide"];

interface Attachment {
  prop: THREE.Object3D;
  bone: THREE.Object3D;
  offset: THREE.Vector3;
  rot: THREE.Euler;
  followBone: boolean;
}

/**
 * An animated figurine: owns the clone, the AnimationMixer with cross-fades,
 * procedural head-look layered on top of the clips, and bone-attached props.
 */
export class Character {
  readonly root = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  private actions = new Map<string, THREE.AnimationAction>();
  current = "";
  private head: THREE.Object3D | null;
  private headYaw = 0;
  private headPitch = 0;
  private attachments: Attachment[] = [];
  /** Point in world space the head should look toward (null = straight ahead). */
  lookTarget: THREE.Vector3 | null = null;
  private oneShot: { name: string; then: string } | null = null;

  // ---- face (only for rigs that carry face morphs and eye bones)
  private morphs = new Map<string, MorphSlot[]>();
  private morphValue = new Map<string, number>();
  private eyes: THREE.Object3D[] = [];
  private eyeRest: THREE.Quaternion[] = [];
  private eyeYaw = 0;
  private eyePitch = 0;
  private saccade = new THREE.Vector2();
  private saccadeTimer = 1;
  private blinkTimer = 1 + Math.random() * 3;
  private blinkPhase = -1;
  private talkTime = 0;
  /** Lip-flap while true (or while a timed line from speak() is still being said). */
  talking = false;
  private speechLeft = 0;
  /** Expression requested by gameplay; null = follow the clip. */
  expression: string | null = null;
  private speechSeed = Math.random() * 100;
  // ---- embedded props (meshes named Prop_<Group><Pose>)
  private props: { mesh: THREE.Object3D; group: string; pose: string }[] = [];
  private propEnabled = new Map<string, boolean>();
  // ---- distance LOD (meshes named <name>_LOD replace <name> far from the camera)
  private lods: { full: THREE.Object3D; lod: THREE.Object3D }[] = [];
  private usingLod = false;

  constructor(asset: CharacterAsset) {
    this.model = asset.scene;
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of asset.animations) {
      const a = this.mixer.clipAction(clip);
      this.actions.set(clip.name, a);
    }
    this.head = this.bone("head");
    this.eyes = ["eye.L", "eye.R"].map((n) => this.bone(n)).filter((b): b is THREE.Object3D => !!b);
    this.eyeRest = this.eyes.map((e) => e.quaternion.clone());
    this.model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.morphTargetDictionary && m.morphTargetInfluences) {
        for (const [name, index] of Object.entries(m.morphTargetDictionary)) {
          if (!this.morphs.has(name)) this.morphs.set(name, []);
          this.morphs.get(name)!.push({ mesh: m, index });
        }
      }
      const pm = /^Prop_([A-Z][a-z]+)([A-Z][a-z]+)?$/.exec(o.name);
      if (pm) {
        this.props.push({ mesh: o, group: pm[1], pose: pm[2] ?? "" });
        if (!this.propEnabled.has(pm[1])) this.propEnabled.set(pm[1], true);
      }
    });
    this.model.traverse((o) => {
      if (!o.name.endsWith("_LOD")) return;
      const full = this.model.getObjectByName(o.name.slice(0, -4));
      if (full) this.lods.push({ full, lod: o });
    });
    this.usingLod = true; // force the first swap so the LOD copies start hidden
    this.setLod(false);
    this.mixer.addEventListener("finished", (e) => {
      if (this.oneShot && (e.action as THREE.AnimationAction).getClip().name === this.oneShot.name) {
        const next = this.oneShot.then;
        this.oneShot = null;
        this.play(next, 0.3);
      }
    });
  }

  /** Swap the heavy meshes for their decimated copies (or back). */
  setLod(on: boolean): void {
    if (on === this.usingLod) return;
    this.usingLod = on;
    for (const l of this.lods) {
      l.full.visible = !on;
      l.lod.visible = on;
    }
  }

  get lod(): boolean {
    return this.usingLod;
  }

  /** Move the lips for about as long as it takes to say `text`. */
  speak(text: string): void {
    this.speechLeft = Math.min(9, 0.5 + text.length * 0.052);
  }

  /** True when the rig carries an animated face (blinks, speech, expressions). */
  get hasFace(): boolean {
    return this.morphs.has("blink");
  }

  /** True when the model carries its own copy of an embedded prop group (e.g. "Guitar"). */
  hasProp(group: string): boolean {
    return this.props.some((p) => p.group === group);
  }

  /** Show or hide an embedded prop group; the pose variant (Play/Back) follows the clip. */
  setPropEnabled(group: string, on: boolean): void {
    this.propEnabled.set(group, on);
    this.updateProps();
  }

  private updateProps(): void {
    const playing = this.current === "Play";
    for (const p of this.props) {
      const on = this.propEnabled.get(p.group) !== false;
      p.mesh.visible = on && (p.pose === "Play" ? playing : p.pose === "Back" || p.pose === "Rest" ? !playing : true);
    }
  }

  bone(name: string): THREE.Object3D | null {
    // GLTFLoader strips "." from node names: "hand.R" → "handR"
    return this.model.getObjectByName(name.replace(/\./g, "")) ?? null;
  }

  has(name: string): boolean {
    return this.actions.has(name);
  }

  play(name: string, fade = 0.25, timeScale = 1): void {
    const next = this.actions.get(name);
    if (!next) return;
    next.timeScale = timeScale;
    if (this.current === name) return;
    const prev = this.actions.get(this.current);
    next.reset();
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.enabled = true;
    next.setEffectiveWeight(1);
    next.play();
    if (prev) prev.crossFadeTo(next, fade, false);
    this.current = name;
    this.updateProps();
  }

  /** Play a clip a few times, then return to `then`. */
  playOnce(name: string, then: string, repetitions = 1): void {
    const a = this.actions.get(name);
    if (!a) return;
    this.play(name, 0.2);
    a.setLoop(THREE.LoopRepeat, repetitions);
    a.clampWhenFinished = false;
    this.oneShot = { name, then };
  }

  setTimeScale(s: number): void {
    const a = this.actions.get(this.current);
    if (a) a.timeScale = s;
  }

  /** Attach a prop to a bone. followBone=false keeps the prop upright (lanterns, instruments held level). */
  attach(prop: THREE.Object3D, boneName: string, offset: [number, number, number], rot: [number, number, number] = [0, 0, 0], followBone = false): void {
    const bone = this.bone(boneName);
    if (!bone) return;
    this.root.add(prop);
    this.attachments.push({ prop, bone, offset: new THREE.Vector3(...offset), rot: new THREE.Euler(...rot), followBone });
  }

  detach(prop: THREE.Object3D): void {
    this.attachments = this.attachments.filter((a) => a.prop !== prop);
    prop.parent?.remove(prop);
  }

  update(dt: number): void {
    this.mixer.update(dt);
    this.model.updateMatrixWorld(true);
    this.applyHeadLook(dt);
    this.updateFace(dt);
    this.updateAttachments();
  }

  private applyHeadLook(dt: number): void {
    if (!this.head || !this.head.parent) return;
    let yaw = 0;
    let pitch = 0;
    if (this.lookTarget) {
      this.head.getWorldPosition(tmpV);
      const to = this.lookTarget.clone().sub(tmpV);
      this.model.getWorldQuaternion(tmpQ);
      to.applyQuaternion(tmpQ.clone().invert());
      yaw = THREE.MathUtils.clamp(Math.atan2(to.x, to.z), -1.0, 1.0);
      pitch = THREE.MathUtils.clamp(-Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.4, 0.4);
    }
    this.headYaw = THREE.MathUtils.damp(this.headYaw, yaw, 5, dt);
    this.headPitch = THREE.MathUtils.damp(this.headPitch, pitch, 5, dt);
    if (Math.abs(this.headYaw) < 1e-3 && Math.abs(this.headPitch) < 1e-3) return;
    // world-space rotation applied around the head pivot: L' = P^-1 * R * P * L
    this.head.parent.getWorldQuaternion(tmpQ);
    this.model.getWorldQuaternion(tmpQ2);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(tmpQ2);
    const r = new THREE.Quaternion().setFromAxisAngle(UP, this.headYaw).multiply(new THREE.Quaternion().setFromAxisAngle(right, this.headPitch * 0.6));
    const pInv = tmpQ.clone().invert();
    this.head.quaternion.premultiply(tmpQ).premultiply(r).premultiply(pInv);
    this.head.updateMatrixWorld(true);
  }

  private setMorph(name: string, v: number): void {
    const slots = this.morphs.get(name);
    if (!slots) return;
    for (const s of slots) s.mesh.morphTargetInfluences![s.index] = v;
  }

  /** Blinks, saccades, eye look-at, expressions and lip-flap — layered on top of the body clips. */
  private updateFace(dt: number): void {
    if (!this.morphs.size && !this.eyes.length) return;
    // expression targets
    const exprName = this.expression ?? CLIP_EXPRESSION[this.current] ?? "neutral";
    const target = EXPRESSIONS[exprName] ?? EXPRESSIONS.neutral;
    // speech: a few overlapping syllable rates make a believable, non-repeating flap
    let open = 0;
    let oShape = 0;
    let wide = 0;
    if (this.speechLeft > 0) this.speechLeft -= dt;
    const talking = this.talking || this.speechLeft > 0;
    if (talking) {
      this.talkTime += dt;
      const t = this.talkTime + this.speechSeed;
      const syl = Math.max(0, Math.sin(t * 11.3) * 0.6 + Math.sin(t * 7.1 + 1.3) * 0.4);
      const phrase = Math.sin(t * 1.7) > -0.75 ? 1 : 0.1; // short pauses between phrases
      open = syl * 0.75 * phrase;
      oShape = Math.max(0, Math.sin(t * 3.3 + 0.7)) * 0.45 * phrase;
      wide = Math.max(0, Math.sin(t * 4.9 + 2.1)) * 0.35 * phrase;
    } else this.talkTime = 0;
    // blinks: random interval, occasional double blink, faster on surprise
    this.blinkTimer -= dt;
    if (this.blinkTimer <= 0 && this.blinkPhase < 0) {
      this.blinkPhase = 0;
      this.blinkTimer = Math.random() < 0.2 ? 0.28 : 1.8 + Math.random() * 3.6;
    }
    let blink = 0;
    if (this.blinkPhase >= 0) {
      this.blinkPhase += dt / 0.17;
      blink = this.blinkPhase < 0.45 ? this.blinkPhase / 0.45 : Math.max(0, 1 - (this.blinkPhase - 0.45) / 0.55);
      if (this.blinkPhase >= 1) this.blinkPhase = -1;
    }
    const want: Record<string, number> = {};
    for (const n of MORPH_NAMES) want[n] = target[n] ?? 0;
    want.mouth_open = Math.min(1, want.mouth_open + open);
    want.mouth_O = Math.min(1, want.mouth_O + oShape);
    want.mouth_wide = Math.min(1, want.mouth_wide + wide);
    if (talking) want.brow_up = Math.min(1, want.brow_up + Math.max(0, Math.sin(this.talkTime * 2.3)) * 0.25);
    for (const n of MORPH_NAMES) {
      const cur = this.morphValue.get(n) ?? 0;
      const rate = n.startsWith("mouth") && talking ? 22 : 7;
      const v = THREE.MathUtils.damp(cur, want[n], rate, dt);
      this.morphValue.set(n, v);
      this.setMorph(n, n === "blink" ? Math.max(v, blink) : n === "wide" ? v * (1 - blink) : v);
    }
    // eyes: lead the head toward the look target, otherwise drift with small saccades
    if (!this.eyes.length || !this.head) return;
    this.saccadeTimer -= dt;
    if (this.saccadeTimer <= 0) {
      this.saccadeTimer = 0.5 + Math.random() * 1.8;
      this.saccade.set((Math.random() - 0.5) * (this.lookTarget ? 0.08 : 0.35), (Math.random() - 0.5) * (this.lookTarget ? 0.05 : 0.14));
    }
    let yaw = this.saccade.x;
    let pitch = this.saccade.y;
    if (this.lookTarget) {
      this.head.getWorldPosition(tmpV);
      const to = this.lookTarget.clone().sub(tmpV);
      this.head.getWorldQuaternion(tmpQ);
      this.model.getWorldQuaternion(tmpQ2);
      // the residual the head has not turned yet, measured in the model frame
      to.applyQuaternion(tmpQ2.clone().invert());
      yaw += Math.atan2(to.x, to.z) - this.headYaw;
      pitch += -Math.atan2(to.y, Math.hypot(to.x, to.z)) - this.headPitch * 0.6;
    }
    yaw = THREE.MathUtils.clamp(yaw, -0.45, 0.45);
    pitch = THREE.MathUtils.clamp(pitch, -0.3, 0.3);
    const fast = 18;
    this.eyeYaw = THREE.MathUtils.damp(this.eyeYaw, yaw, fast, dt);
    this.eyePitch = THREE.MathUtils.damp(this.eyePitch, pitch, fast, dt);
    this.model.getWorldQuaternion(tmpQ2);
    this.head.getWorldQuaternion(tmpQ);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(tmpQ);
    const headUp = UP.clone().applyQuaternion(tmpQ2);
    const r = new THREE.Quaternion().setFromAxisAngle(headUp, this.eyeYaw).multiply(new THREE.Quaternion().setFromAxisAngle(right.set(1, 0, 0).applyQuaternion(tmpQ2), this.eyePitch));
    this.eyes.forEach((e, i) => {
      if (!e.parent) return;
      e.quaternion.copy(this.eyeRest[i]);
      e.parent.getWorldQuaternion(tmpQ);
      const pInv = tmpQ.clone().invert();
      e.quaternion.premultiply(tmpQ).premultiply(r).premultiply(pInv);
      e.updateMatrixWorld(true);
    });
  }

  private updateAttachments(): void {
    if (!this.attachments.length) return;
    this.root.updateMatrixWorld(true);
    const rootInv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    for (const a of this.attachments) {
      a.bone.getWorldPosition(tmpV);
      tmpV.applyMatrix4(rootInv);
      const modelQ = this.model.quaternion;
      const off = a.offset.clone().applyQuaternion(modelQ);
      a.prop.position.copy(tmpV).add(off);
      if (a.followBone) {
        a.bone.getWorldQuaternion(tmpQ);
        this.root.getWorldQuaternion(tmpQ2);
        a.prop.quaternion.copy(tmpQ2.invert().multiply(tmpQ)).multiply(new THREE.Quaternion().setFromEuler(a.rot));
      } else {
        a.prop.quaternion.copy(modelQ).multiply(new THREE.Quaternion().setFromEuler(a.rot));
      }
    }
  }
}
