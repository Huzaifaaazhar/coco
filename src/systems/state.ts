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
  /** Relationship values per character id (0 = neutral). */
  trust: Record<string, number>;
  /** Why each relationship changed, oldest first — shown in the journal. */
  trustLog: TrustEntry[];
}

export interface TrustEntry {
  who: string;
  delta: number;
  why: string;
}

export type StateEvents = {
  flag: { flag: string; value: boolean };
  itemAdded: { id: string };
  itemRemoved: { id: string };
  melodyLearned: { id: string };
  trust: TrustEntry & { value: number };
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
    trust: {},
    trustLog: [],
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
  private trustValues = new Map<string, number>();
  private trustEntries: TrustEntry[] = [];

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

  // -- relationships --------------------------------------------------------
  trust(who: string): number {
    return this.trustValues.get(who) ?? 0;
  }

  /** Change a relationship. Values are clamped to -3..3; every change keeps its reason. */
  changeTrust(who: string, delta: number, why: string): void {
    const value = Math.max(-3, Math.min(3, this.trust(who) + delta));
    this.trustValues.set(who, value);
    const entry = { who, delta, why };
    this.trustEntries.push(entry);
    if (this.trustEntries.length > 60) this.trustEntries.shift();
    this.events.emit("trust", { ...entry, value });
    this.events.emit("changed", {});
  }

  get trustLog(): readonly TrustEntry[] {
    return this.trustEntries;
  }

  get relationships(): Record<string, number> {
    return Object.fromEntries(this.trustValues);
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
      trust: Object.fromEntries(this.trustValues),
      trustLog: this.trustEntries.map((e) => ({ ...e })),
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
    this.trustValues = new Map(Object.entries(data.trust ?? {}));
    this.trustEntries = (data.trustLog ?? []).map((e) => ({ ...e }));
    this.events.emit("changed", {});
  }
}
