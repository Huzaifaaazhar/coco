import * as THREE from "three";
import type { Input } from "../core/input";
import type { AudioEngine } from "../engine/audio";
import type { CameraRig } from "../engine/cameraRig";
import type { CollisionWorld } from "../engine/physics";
import { Character } from "./character";
import { guitarrita } from "./props";
import type { CharacterAsset } from "../engine/assets";

export type PlayerMode = "free" | "music" | "locked";

const WALK = 2.7;
const RUN = 5.4;
const GRAVITY = 22;
const JUMP_V = 7.4; // ~1.25 m apex
const COYOTE = 0.12;
const JUMP_BUFFER = 0.14;
export const PLAYER_RADIUS = 0.32;
export const PLAYER_HEIGHT = 1.4;
export const STEP_HEIGHT = 0.42;

/**
 * Nico: camera-relative third-person movement with acceleration, coyote time,
 * jump buffering, step-up/step-down, landing squash, lean into turns, and the
 * guitarrita that moves from his back to his hands in music mode.
 */
export class Player {
  readonly char: Character;
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  grounded = true;
  mode: PlayerMode = "free";
  private coyote = 0;
  private jumpBuffer = 0;
  private squash = 0;
  private lean = 0;
  private stepPhase = 0;
  private lastSafe = new THREE.Vector3();
  private airTime = 0;
  readonly guitar: THREE.Group;
  private guitarOnBack = true;
  private celebrating = 0;
  hasGuitar = false;
  /** Fired when the player falls into the void and is put back on solid ground. */
  onRespawn?: () => void;

  constructor(
    asset: CharacterAsset,
    private audio: AudioEngine,
  ) {
    this.char = new Character(asset);
    this.char.play("Idle", 0);
    this.guitar = guitarrita();
    this.guitar.visible = false;
    // Sculpted rigs carry their own guitar (back + playing poses, switched by the clip)
    this.embeddedGuitar = this.char.hasProp("Guitar");
    if (this.embeddedGuitar) this.char.setPropEnabled("Guitar", false);
    else this.mountGuitar(true);
  }

  private readonly embeddedGuitar: boolean;

  get root(): THREE.Group {
    return this.char.root;
  }

  setGuitarVisible(v: boolean): void {
    this.hasGuitar = v;
    if (this.embeddedGuitar) this.char.setPropEnabled("Guitar", v);
    else this.guitar.visible = v;
  }

  private mountGuitar(onBack: boolean): void {
    if (this.embeddedGuitar) {
      this.guitarOnBack = onBack;
      return;
    }
    this.char.detach(this.guitar);
    this.guitarOnBack = onBack;
    if (onBack) this.char.attach(this.guitar, "chest", [0.02, -0.12, -0.17], [0, Math.PI, 0.5]);
    else this.char.attach(this.guitar, "chest", [0.02, -0.2, 0.2], [0.15, 0.1, 1.15]);
  }

  teleport(p: THREE.Vector3, yaw: number): void {
    this.position.copy(p);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.lastSafe.copy(p);
    this.grounded = true;
    this.syncTransform();
  }

  setMode(m: PlayerMode): void {
    if (m === this.mode) return;
    this.mode = m;
    if (m === "music") {
      this.velocity.x = this.velocity.z = 0;
      this.mountGuitar(false);
      this.char.play("Play", 0.25);
      this.audio.duck(true);
    } else {
      if (!this.guitarOnBack) this.mountGuitar(true);
      this.audio.duck(false);
    }
  }

  celebrate(): void {
    this.celebrating = 1.6;
    this.char.playOnce("Cheer", "Idle", 2);
  }

  /** Face a world point (used when talking to someone). */
  face(p: THREE.Vector3): void {
    this.yaw = Math.atan2(p.x - this.position.x, p.z - this.position.z);
  }

  update(dt: number, input: Input, cam: CameraRig, world: CollisionWorld, killY: number): void {
    const free = this.mode === "free";
    // ---- input → desired horizontal velocity (camera relative)
    const wish = new THREE.Vector3();
    if (free) {
      const f = cam.forward();
      const r = cam.right();
      if (input.held("forward")) wish.add(f);
      if (input.held("back")) wish.sub(f);
      if (input.held("right")) wish.add(r);
      if (input.held("left")) wish.sub(r);
    }
    const moving = wish.lengthSq() > 0.01;
    const speed = input.held("run") ? RUN : WALK;
    if (moving) wish.normalize().multiplyScalar(speed);
    const accel = this.grounded ? (moving ? 14 : 18) : 5;
    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, wish.x, accel, dt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, wish.z, accel, dt);

    // ---- facing: turn toward travel direction, bank into the turn
    if (moving) {
      const target = Math.atan2(wish.x, wish.z);
      let d = target - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 12);
      this.lean = THREE.MathUtils.damp(this.lean, THREE.MathUtils.clamp(-d * 0.5, -0.18, 0.18), 6, dt);
    } else {
      this.lean = THREE.MathUtils.damp(this.lean, 0, 6, dt);
    }

    // ---- jump with coyote time + buffering
    this.coyote = this.grounded ? COYOTE : this.coyote - dt;
    this.jumpBuffer = free && input.pressed("jump") ? JUMP_BUFFER : this.jumpBuffer - dt;
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.velocity.y = JUMP_V;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.audio.sfxPlay("jump");
    }

    // ---- integrate
    this.velocity.y -= GRAVITY * dt;
    if (!this.grounded && this.velocity.y < 0 && !input.held("jump")) this.velocity.y -= GRAVITY * 0.35 * dt; // snappier fall
    const p = this.position;
    p.x += this.velocity.x * dt;
    p.z += this.velocity.z * dt;
    world.resolve(p, PLAYER_RADIUS, PLAYER_HEIGHT, STEP_HEIGHT);
    p.y += this.velocity.y * dt;

    const wasGrounded = this.grounded;
    const ground = world.groundHeight(p.x, p.z, PLAYER_RADIUS, p.y + STEP_HEIGHT);
    if (this.velocity.y <= 0 && p.y <= ground + 0.02) {
      if (!wasGrounded && this.airTime > 0.25) {
        this.squash = Math.min(1, this.airTime);
        this.audio.sfxPlay("land");
      }
      p.y = ground;
      this.velocity.y = 0;
      this.grounded = true;
      this.airTime = 0;
    } else if (wasGrounded && this.velocity.y <= 0 && p.y - ground < STEP_HEIGHT * 1.2 && ground > -Infinity) {
      // stick to stairs and ramps when walking down
      p.y = ground;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.grounded = false;
      this.airTime += dt;
    }
    if (this.grounded && ground > -Infinity) this.lastSafe.lerp(p, 1);
    if (p.y < killY) {
      p.copy(this.lastSafe).add(new THREE.Vector3(0, 0.5, 0));
      this.velocity.set(0, 0, 0);
      this.onRespawn?.();
    }

    // ---- animation
    const hspeed = Math.hypot(this.velocity.x, this.velocity.z);
    if (this.celebrating > 0) this.celebrating -= dt;
    if (this.mode === "music") {
      this.char.play("Play", 0.2);
    } else if (this.celebrating > 0) {
      // Cheer one-shot running
    } else if (!this.grounded && this.airTime > 0.08) {
      this.char.play("Jump", 0.12);
    } else if (hspeed > 3.6) {
      this.char.play("Run", 0.2, hspeed / 4.6);
    } else if (hspeed > 0.3) {
      this.char.play("Walk", 0.2, Math.max(0.6, hspeed / 2.3));
    } else if (this.mode !== "locked" || this.char.current === "Walk" || this.char.current === "Run" || this.char.current === "Jump") {
      this.char.play("Idle", 0.35);
    }

    // footsteps synced to the gait
    if (this.grounded && hspeed > 0.3) {
      const before = this.stepPhase;
      this.stepPhase += dt * (hspeed > 3.6 ? 2.9 : 1.9) * Math.max(0.7, hspeed / (hspeed > 3.6 ? 5 : 2.6));
      if (Math.floor(before * 2) !== Math.floor(this.stepPhase * 2)) this.audio.sfxPlay("step");
    }

    this.squash = Math.max(0, this.squash - dt * 6);
    this.syncTransform();
    this.char.update(dt);
  }

  private syncTransform(): void {
    this.root.position.copy(this.position);
    this.char.model.rotation.set(0, this.yaw, 0);
    this.char.model.rotateZ(this.lean);
    const s = this.squash;
    this.char.model.scale.set(1 + s * 0.12, 1 - s * 0.16, 1 + s * 0.12);
  }

  get isMoving(): boolean {
    return Math.hypot(this.velocity.x, this.velocity.z) > 0.4;
  }
}
