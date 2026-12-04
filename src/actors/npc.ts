import * as THREE from "three";
import { Character } from "./character";
import type { CharacterAsset } from "../engine/assets";

export interface NpcOptions {
  id: string;
  name: string;
  position: THREE.Vector3;
  yaw: number;
  /** Default looping animation. */
  base?: string;
  /** Turn the whole body toward the player when they come near. */
  facePlayer?: boolean;
  /** Optional wander loop (ambient spirits). */
  path?: THREE.Vector3[];
  speed?: number;
}

/**
 * A non-player character: idles in its base animation, notices the player
 * (head-look, optional body turn), talks with jaw/gesture clips, and can
 * stroll along a loop.
 */
export class Npc {
  /** Beyond this distance from Nico the decimated body is drawn (set from the quality preset). */
  static lodDistance = 12;
  readonly char: Character;
  readonly id: string;
  readonly name: string;
  base: string;
  private homeYaw: number;
  private yaw: number;
  private facePlayer: boolean;
  private talking = false;
  private path: THREE.Vector3[] | null;
  private pathIndex = 0;
  private speed: number;
  private pause = 0;

  constructor(asset: CharacterAsset, o: NpcOptions) {
    this.char = new Character(asset);
    this.id = o.id;
    this.name = o.name;
    this.base = o.base ?? "Idle";
    this.homeYaw = this.yaw = o.yaw;
    this.facePlayer = o.facePlayer ?? true;
    this.path = o.path ?? null;
    this.speed = o.speed ?? 1.1;
    this.char.root.position.copy(o.position);
    this.char.model.rotation.y = o.yaw;
    this.char.play(this.base, 0);
    // de-synchronise crowds
    this.char.mixer.update(Math.random() * 3);
  }

  get root(): THREE.Group {
    return this.char.root;
  }

  get position(): THREE.Vector3 {
    return this.char.root.position;
  }

  /** World position at head height — for dialogue cameras and markers. */
  get headPosition(): THREE.Vector3 {
    const h = this.char.bone("head");
    const p = new THREE.Vector3();
    if (h) h.getWorldPosition(p);
    else p.copy(this.position).add(new THREE.Vector3(0, 1.6, 0));
    return p;
  }

  setBase(anim: string): void {
    this.base = anim;
    if (!this.talking) this.char.play(anim, 0.4);
  }

  startTalking(): void {
    this.talking = true;
  }

  /** Play the clip requested by the current dialogue line. */
  emote(anim: string | undefined): void {
    if (!anim || !this.char.has(anim)) {
      this.char.play(this.talking ? "Talk" : this.base, 0.3);
      return;
    }
    this.char.play(anim, 0.3);
  }

  stopTalking(): void {
    this.talking = false;
    this.char.talking = false;
    this.char.speak("");
    this.char.play(this.base, 0.4);
  }

  update(dt: number, player: THREE.Vector3): void {
    const toPlayer = player.clone().sub(this.position);
    const dist = Math.hypot(toPlayer.x, toPlayer.z);
    const near = dist < 4.5;
    // distance LOD with a little hysteresis so nobody flickers on the boundary
    if (this.talking) this.char.setLod(false);
    else if (dist > Npc.lodDistance + 0.5) this.char.setLod(true);
    else if (dist < Npc.lodDistance - 0.5) this.char.setLod(false);
    if (this.path && !this.talking && !near) {
      this.walkPath(dt);
    } else if (this.path && this.char.current === "Walk") {
      this.char.play(this.base, 0.3);
    }
    let targetYaw = this.yaw;
    if ((near && this.facePlayer) || this.talking) targetYaw = Math.atan2(toPlayer.x, toPlayer.z);
    else if (!this.path) targetYaw = this.homeYaw;
    let d = targetYaw - this.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * 3);
    this.char.model.rotation.y = this.yaw;
    this.char.lookTarget = near || this.talking ? player.clone().add(new THREE.Vector3(0, 1.2, 0)) : null;
    this.char.update(dt);
  }

  private walkPath(dt: number): void {
    const path = this.path!;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.char.current !== this.base) this.char.play(this.base, 0.4);
      return;
    }
    const target = path[this.pathIndex];
    const to = target.clone().sub(this.position);
    to.y = 0;
    const d = to.length();
    if (d < 0.2) {
      this.pathIndex = (this.pathIndex + 1) % path.length;
      this.pause = 1.5 + Math.random() * 3;
      return;
    }
    to.normalize();
    this.position.addScaledVector(to, Math.min(d, this.speed * dt));
    this.yaw = Math.atan2(to.x, to.z);
    this.homeYaw = this.yaw;
    this.char.play("Walk", 0.3, this.speed / 2.2);
  }
}
