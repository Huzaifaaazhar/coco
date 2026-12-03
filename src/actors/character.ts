import * as THREE from "three";
import type { CharacterAsset } from "../engine/assets";

const tmpQ = new THREE.Quaternion();
const tmpQ2 = new THREE.Quaternion();
const tmpV = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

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

  constructor(asset: CharacterAsset) {
    this.model = asset.scene;
    this.root.add(this.model);
    this.mixer = new THREE.AnimationMixer(this.model);
    for (const clip of asset.animations) {
      const a = this.mixer.clipAction(clip);
      this.actions.set(clip.name, a);
    }
    this.head = this.bone("head");
    this.mixer.addEventListener("finished", (e) => {
      if (this.oneShot && (e.action as THREE.AnimationAction).getClip().name === this.oneShot.name) {
        const next = this.oneShot.then;
        this.oneShot = null;
        this.play(next, 0.3);
      }
    });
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
