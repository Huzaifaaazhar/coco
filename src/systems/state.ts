import { EventBus } from "../core/events";

/** Serializable story progress. Everything the save file needs lives here. */
export interface GameStateData {
  flags: string[];
  inventory: string[];
  melodies: string[];
  scene: string;
  spawn: string;
  position: [number, number, number] | null;
  yaw: number;
  playtime: number;
}

export type StateEvents = {
  flag: { flag: string; value: boolean };
  itemAdded: { id: string };
  itemRemoved: { id: string };
  melodyLearned: { id: string };
  changed: Record<string, never>;
};

export function emptyState(): GameStateData {
  return {
    flags: [],
    inventory: [],
    melodies: [],
    scene: "home",
    spawn: "start",
    position: null,
    yaw: Math.PI,
    playtime: 0,
  };
}

/**
 * Live game state: story flags, inventory and learned melodies.
 * Emits events on every change so the HUD, quests and autosave can react.
 */
export class GameState {
  readonly events = new EventBus<StateEvents>();
  private flags = new Set<string>();
  private items: string[] = [];
  private melodies = new Set<string>();
  scene = "home";
  spawn = "start";
  position: [number, number, number] | null = null;
  yaw = Math.PI;
  playtime = 0;

  constructor(data?: GameStateData) {
    if (data) this.load(data);
  }

  // -- flags ----------------------------------------------------------------
  has(flag: string): boolean {
    return this.flags.has(flag);
  }

  set(flag: string, value = true): void {
    const had = this.flags.has(flag);
    if (value === had) return;
    if (value) this.flags.add(flag);
    else this.flags.delete(flag);
    this.events.emit("flag", { flag, value });
    this.events.emit("changed", {});
  }

  // -- inventory ------------------------------------------------------------
  hasItem(id: string): boolean {
    return this.items.includes(id);
  }

  addItem(id: string): boolean {
    if (this.items.includes(id)) return false;
    this.items.push(id);
    this.events.emit("itemAdded", { id });
    this.events.emit("changed", {});
    return true;
  }

  removeItem(id: string): boolean {
    const i = this.items.indexOf(id);
    if (i < 0) return false;
    this.items.splice(i, 1);
    this.events.emit("itemRemoved", { id });
    this.events.emit("changed", {});
    return true;
  }

  get inventory(): readonly string[] {
    return this.items;
  }

  // -- melodies -------------------------------------------------------------
  knows(id: string): boolean {
    return this.melodies.has(id);
  }

  learn(id: string): boolean {
    if (this.melodies.has(id)) return false;
    this.melodies.add(id);
    this.events.emit("melodyLearned", { id });
    this.events.emit("changed", {});
    return true;
  }

  get knownMelodies(): string[] {
    return [...this.melodies];
  }

  // -- persistence ----------------------------------------------------------
  toJSON(): GameStateData {
    return {
      flags: [...this.flags].sort(),
      inventory: [...this.items],
      melodies: [...this.melodies].sort(),
      scene: this.scene,
      spawn: this.spawn,
      position: this.position ? [...this.position] : null,
      yaw: this.yaw,
      playtime: Math.round(this.playtime),
    };
  }

  load(data: GameStateData): void {
    this.flags = new Set(data.flags);
    this.items = [...data.inventory];
    this.melodies = new Set(data.melodies);
    this.scene = data.scene;
    this.spawn = data.spawn;
    this.position = data.position ? [...data.position] : null;
    this.yaw = data.yaw;
    this.playtime = data.playtime;
    this.events.emit("changed", {});
  }
}
