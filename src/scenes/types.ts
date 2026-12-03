import type * as THREE from "three";
import type { Npc } from "../actors/npc";
import type { Player } from "../actors/player";
import type { Action } from "../core/input";
import type { Assets } from "../engine/assets";
import type { AudioEngine, MusicTrack } from "../engine/audio";
import type { CameraRig } from "../engine/cameraRig";
import type { Updatable } from "../engine/decor";
import type { CollisionWorld } from "../engine/physics";
import type { Condition } from "../systems/conditions";
import type { GameState } from "../systems/state";

export interface Interactable {
  id: string;
  position: THREE.Vector3;
  radius: number;
  /** Prompt verb + object, e.g. "Talk to Abuela Inés". */
  label: string | (() => string);
  enabled?: () => boolean;
  action: () => void;
  /** Height of the floating marigold marker above `position` (0 hides it). */
  marker?: number;
  npc?: Npc;
}

export interface MusicTarget {
  id: string;
  position: THREE.Vector3;
  radius: number;
  melody: string;
  /** Must hold for the melody to work here. */
  cond?: Condition;
  solved: () => boolean;
  onSolved: () => void;
  /** Played the right tune but the condition fails. */
  onNotReady?: () => void;
  /** How far above or below the target the player may stand (default 4 m). */
  heightRange?: number;
  /** Targets that can be triggered again and again (lifts). */
  repeatable?: boolean;
}

export interface Trigger {
  id: string;
  min: THREE.Vector3;
  max: THREE.Vector3;
  enabled?: () => boolean;
  onEnter: () => void;
  inside?: boolean;
}

export interface SceneEnv {
  track: MusicTrack;
  camera: "interior" | "exterior";
  killY: number;
  bloom: number;
  exposure: number;
}

export interface Spawn {
  pos: THREE.Vector3;
  yaw: number;
}

/** What scenes may ask of the game. */
export interface GameContext {
  state: GameState;
  audio: AudioEngine;
  assets: Assets;
  player: Player;
  camera: CameraRig;
  talk(scriptId: string, npc?: Npc): void;
  hint(html: string, seconds?: number): void;
  goTo(sceneId: string, spawn: string): void;
  celebrate(): void;
  chapterCard(num: string, name: string, line: string): void;
  key(action: Action): string;
  /** Fire a game-level event (lessons, rhythm challenges, memory looms…). */
  event(name: string): void;
  /** Run a short scripted beat: input locked, camera focused, then released. */
  cinematic(focus: THREE.Vector3, seconds: number, onDone?: () => void): void;
}

export interface GameScene {
  id: string;
  scene: THREE.Scene;
  world: CollisionWorld;
  interactables: Interactable[];
  musicTargets: MusicTarget[];
  triggers: Trigger[];
  npcs: Npc[];
  spawns: Record<string, Spawn>;
  env: SceneEnv;
  updatables: Updatable[];
  /** Scene-specific effect hooks fired from dialogue (`event` effects). */
  hooks: Record<string, () => void>;
  /** Proximity to the scene's music source, 0..1 (optional). */
  musicProximity?: (p: THREE.Vector3) => number;
  onEnter?: () => void;
  /** Escalating hints for whatever the player is stuck on here (H / pad Y). */
  hints?: () => string[];
  dispose(): void;
}

export function disposeScene(scene: THREE.Scene): void {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
}
