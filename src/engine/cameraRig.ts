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
      let best = toPlayer + 0.65;
      const alt = toPlayer - 0.65;
      const dA = Math.abs(Math.atan2(Math.sin(best - this.yaw), Math.cos(best - this.yaw)));
      const dB = Math.abs(Math.atan2(Math.sin(alt - this.yaw), Math.cos(alt - this.yaw)));
      if (dB < dA) best = alt;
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
    const pivot = this.focus.clone().addScaledVector(right, p.shoulder * (1 - this.dialogBlend * 0.5));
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

  /** Forward vector on the ground plane (for camera-relative movement). */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }

  right(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
  }
}
