import * as THREE from "three";
import type { CollisionWorld } from "./physics";

export interface CameraProfile {
  distance: number;
  height: number;
  shoulder: number;
  fov: number;
  minPitch: number;
  maxPitch: number;
}

export const CAMERA_PROFILES: Record<"interior" | "exterior", CameraProfile> = {
  // Framed for a 1.38 m lead: pivot near shoulder height, a longer lens and a
  // low, slightly rising angle so the character fills the lower third and the
  // festival depth reads behind them.
  interior: { distance: 3.2, height: 1.22, shoulder: 0.34, fov: 50, minPitch: -0.2, maxPitch: 0.95 },
  exterior: { distance: 4.5, height: 1.3, shoulder: 0.5, fov: 48, minPitch: -0.35, maxPitch: 1.05 },
};

/**
 * Third-person orbit camera: mouse/keys orbit, a damped spring arm that
 * shortens against walls (never through them), a shoulder offset so the
 * player sits off-centre, gentle recentering behind the player while moving,
 * and an optional focus target for conversations.
 */
export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  yaw = 0;
  pitch = 0.24;
  private profile: CameraProfile = CAMERA_PROFILES.exterior;
  private armLength = 5;
  private focus = new THREE.Vector3();
  private focusTarget: THREE.Vector3 | null = null;
  private dialogSide = 1;
  /** Swing chosen for the current conversation (radians off the speaker→player line). */
  private dialogSwing: number | null = null;
  /** Where other characters stand, so a conversation shot can avoid looking through them. */
  blockers: () => THREE.Vector3[] = () => [];
  /** For tests: the conversation swing in use, if any. */
  get conversationSwing(): number | null {
    return this.dialogSwing;
  }
  /** 0..1 while the camera is in (or easing into) a conversation shot. */
  get conversationBlend(): number {
    return this.dialogBlend;
  }
  /** The face the conversation shot is framed on. */
  get conversationTarget(): THREE.Vector3 | null {
    return this.focusTarget;
  }
  private dialogBlend = 0;
  private shake = 0;
  zoom = 1;
  private lastManual = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(55, aspect, 0.1, 900);
  }

  setProfile(p: CameraProfile): void {
    this.profile = p;
    this.camera.fov = p.fov;
    this.camera.updateProjectionMatrix();
    this.armLength = p.distance;
  }

  snap(target: THREE.Vector3, yaw: number): void {
    this.yaw = yaw;
    this.focus.copy(target);
    this.armLength = this.profile.distance;
  }

  /** Point the conversation camera between the player and someone else (null to release). */
  setFocus(p: THREE.Vector3 | null): void {
    this.focusTarget = p ? p.clone() : null;
    this.dialogSwing = null;
  }

  addShake(amount: number): void {
    this.shake = Math.max(this.shake, amount);
  }

  orbit(dx: number, dy: number, now: number): void {
    if (dx !== 0 || dy !== 0) this.lastManual = now;
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy, this.profile.minPitch, this.profile.maxPitch);
  }

  update(dt: number, target: THREE.Vector3, playerYaw: number, moving: boolean, now: number, world: CollisionWorld, reduceMotion: boolean): void {
    const p = this.profile;
    // gentle auto-follow behind the player when walking and not orbiting manually
    if (moving && now - this.lastManual > 1.6 && !this.focusTarget) {
      const behind = playerYaw + Math.PI;
      let d = behind - this.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 0.9);
    }
    this.dialogBlend = THREE.MathUtils.damp(this.dialogBlend, this.focusTarget ? 1 : 0, 4, dt);
    if (this.focusTarget) {
      // conversation framing: swing to an over-the-shoulder angle so both faces read
      const toPlayer = Math.atan2(target.x - this.focusTarget.x, target.z - this.focusTarget.z);
      if (this.dialogSwing === null) this.dialogSwing = this.chooseSwing(target, this.focusTarget, toPlayer, world);
      const best = toPlayer + this.dialogSwing;
      const d = Math.atan2(Math.sin(best - this.yaw), Math.cos(best - this.yaw));
      this.yaw += d * Math.min(1, dt * 2.5);
    }

    const desiredFocus = target.clone().add(new THREE.Vector3(0, p.height, 0));
    if (this.focusTarget) desiredFocus.lerp(this.focusTarget.clone().setY(Math.max(desiredFocus.y, this.focusTarget.y - 0.1)), 0.5 * this.dialogBlend);
    // damped focus: the camera settles instead of snapping
    this.focus.x = THREE.MathUtils.damp(this.focus.x, desiredFocus.x, 10, dt);
    this.focus.y = THREE.MathUtils.damp(this.focus.y, desiredFocus.y, 7, dt);
    this.focus.z = THREE.MathUtils.damp(this.focus.z, desiredFocus.z, 10, dt);

    // conversations pull in to a two-shot where faces and expressions read
    const dist = p.distance * this.zoom * (1 - 0.42 * this.dialogBlend);
    const dir = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    // in a conversation the shoulder offset moves to whichever side the camera swung
    // to, so the lead is framed at the edge and never stands in front of the speaker
    let side = 1;
    if (this.focusTarget) {
      const lateral = (target.x - this.focusTarget.x) * right.x + (target.z - this.focusTarget.z) * right.z;
      side = lateral > 0 ? -1 : 1;
    }
    this.dialogSide = THREE.MathUtils.damp(this.dialogSide, side, 4, dt);
    const shoulder = THREE.MathUtils.lerp(p.shoulder, p.shoulder * 0.9 * this.dialogSide, this.dialogBlend);
    const pivot = this.focus.clone().addScaledVector(right, shoulder);
    // spring arm: shorten instantly when blocked, extend smoothly when clear
    const hit = world.raycast(pivot, dir, dist + 0.3) - 0.3;
    const allowed = Math.max(0.6, Math.min(dist, hit));
    this.armLength = allowed < this.armLength ? allowed : THREE.MathUtils.damp(this.armLength, allowed, 3, dt);

    const pos = pivot.clone().addScaledVector(dir, this.armLength);
    if (this.shake > 0 && !reduceMotion) {
      pos.x += (Math.random() - 0.5) * this.shake;
      pos.y += (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 0.6);
    }
    this.camera.position.copy(pos);
    this.camera.lookAt(pivot.x, pivot.y - 0.15, pivot.z);
  }

  /**
   * Pick the conversation angle once: the swing nearest the current view whose
   * sight lines to both faces are not blocked by another character.
   */
  private chooseSwing(player: THREE.Vector3, speaker: THREE.Vector3, toPlayer: number, world: CollisionWorld): number {
    const dist = this.profile.distance * this.zoom * 0.58;
    const mid = new THREE.Vector3((player.x + speaker.x) / 2, 0, (player.z + speaker.z) / 2);
    const others = this.blockers().filter((b) => Math.hypot(b.x - speaker.x, b.z - speaker.z) > 0.35 && Math.hypot(b.x - player.x, b.z - player.z) > 0.35);
    const segDist = (ax: number, az: number, bx: number, bz: number, px: number, pz: number): number => {
      const vx = bx - ax, vz = bz - az;
      const t = THREE.MathUtils.clamp(((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz || 1), 0, 1);
      return Math.hypot(ax + vx * t - px, az + vz * t - pz);
    };
    let best = 0.8, bestScore = Infinity;
    for (const swing of [0.8, -0.8, 1.15, -1.15, 0.5, -0.5, 1.5, -1.5]) {
      const yaw = toPlayer + swing;
      const cx = mid.x + Math.sin(yaw) * dist, cz = mid.z + Math.cos(yaw) * dist;
      let blocked = 0;
      for (const o of others) {
        if (Math.hypot(cx - o.x, cz - o.z) < 1.35) blocked++; // the camera would sit inside someone
        if (segDist(cx, cz, speaker.x, speaker.z, o.x, o.z) < 0.5) blocked++;
        if (segDist(cx, cz, player.x, player.z, o.x, o.z) < 0.4) blocked++;
      }
      // walls: a swing whose arm would be cut short puts the lens against someone's head
      const eye = new THREE.Vector3(mid.x, player.y + this.profile.height, mid.z);
      const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(yaw) * Math.cos(this.pitch));
      const room = world.raycast(eye, dir, dist + 0.3) - 0.3;
      if (room < dist * 0.75) blocked += room < dist * 0.4 ? 2 : 1;
      const turn = Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)));
      const score = blocked * 10 + turn + Math.abs(Math.abs(swing) - 0.8);
      if (score < bestScore) { bestScore = score; best = swing; }
    }
    return best;
  }

  /** Forward vector on the ground plane (for camera-relative movement). */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  right(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }
}
