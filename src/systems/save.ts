import { DEFAULT_BINDINGS, cloneBindings, type Bindings } from "../core/input";
import { emptyState, type GameStateData } from "./state";

/** Minimal storage interface so saves can be tested without a browser. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_VERSION = 3;
export const SAVE_KEY = "sbmb.save";
export const SETTINGS_KEY = "sbmb.settings";
/** A second slot, written just before the final choice, so every ending can be reached from one playthrough. */
export const CHECKPOINT_KEY = "sbmb.save.finale";
/** Unreadable save data is moved here rather than deleted, in case it can be rescued by hand. */
export const CORRUPT_KEY = "sbmb.save.corrupt";

export interface SaveFile {
  version: number;
  savedAt: string;
  state: GameStateData;
}

export type Quality = "low" | "medium" | "high";

export interface Settings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  mouseSensitivity: number;
  invertY: boolean;
  quality: Quality;
  textSpeed: number; // characters per second, 0 = instant
  uiScale: number;
  /** Size of dialogue, hints and journal text, independent of the rest of the interface. */
  textScale: number;
  reduceMotion: boolean;
  highContrast: boolean;
  /** A plainer, wider typeface for reading. */
  readableFont: boolean;
  /** Short text captions for important sounds and music changes. */
  captions: boolean;
  bindings: Bindings;
}

export function defaultSettings(): Settings {
  return {
    masterVolume: 0.8,
    musicVolume: 0.7,
    sfxVolume: 0.8,
    mouseSensitivity: 1,
    invertY: false,
    quality: "high",
    textSpeed: 55,
    uiScale: 1,
    textScale: 1,
    reduceMotion: false,
    highContrast: false,
    readableFont: false,
    captions: false,
    bindings: cloneBindings(DEFAULT_BINDINGS),
  };
}

const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isId = (v: unknown): v is string => typeof v === "string" && /^[a-z][a-z0-9_]{0,47}$/.test(v);
/** Keep only well-formed ids, without duplicates, and never an absurd number of them. */
const ids = (v: string[]) => [...new Set(v.filter(isId))].slice(0, 600);
/** The world is never more than a few hundred metres across. */
const WORLD_LIMIT = 500;

export const SETTING_RANGES = {
  masterVolume: [0, 1],
  musicVolume: [0, 1],
  sfxVolume: [0, 1],
  mouseSensitivity: [0.2, 3],
  textSpeed: [0, 200],
  uiScale: [0.8, 1.5],
  textScale: [0.85, 1.6],
} as const;

/** Validate untrusted JSON; returns null if it is not a usable save state. */
export function validateState(raw: unknown): GameStateData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isStrArr(r.flags) || !isStrArr(r.inventory) || !isStrArr(r.melodies)) return null;
  if (!isId(r.scene) || typeof r.spawn !== "string") return null;
  let position: [number, number, number] | null = null;
  if (Array.isArray(r.position) && r.position.length === 3 && r.position.every(isNum) && r.position.every((v) => Math.abs(v as number) < WORLD_LIMIT)) {
    position = r.position as [number, number, number];
  }
  const trust: Record<string, number> = {};
  if (r.trust && typeof r.trust === "object" && !Array.isArray(r.trust)) {
    for (const [k, v] of Object.entries(r.trust as Record<string, unknown>)) if (isNum(v)) trust[k] = Math.max(-3, Math.min(3, Math.round(v)));
  }
  const trustLog: GameStateData["trustLog"] = [];
  if (Array.isArray(r.trustLog)) {
    for (const e of r.trustLog) {
      const o = e as Record<string, unknown>;
      if (o && isId(o.who) && isNum(o.delta) && typeof o.why === "string") trustLog.push({ who: o.who, delta: Math.max(-3, Math.min(3, Math.round(o.delta))), why: o.why.slice(0, 200) });
    }
  }
  return {
    flags: ids(r.flags),
    inventory: ids(r.inventory),
    melodies: ids(r.melodies),
    scene: r.scene,
    spawn: isId(r.spawn) ? r.spawn : "start",
    position,
    yaw: isNum(r.yaw) ? r.yaw : emptyState().yaw,
    playtime: isNum(r.playtime) ? Math.max(0, r.playtime) : 0,
    trust,
    trustLog: trustLog.slice(-60),
  };
}

/**
 * Upgrade older save layouts. Version 0 (prototype) stored state at the top
 * level; version 1 (Part One) had no relationships, which start neutral.
 */
export function migrate(raw: unknown): SaveFile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.version === undefined && "flags" in r) {
    const state = validateState(r);
    return state ? { version: SAVE_VERSION, savedAt: new Date(0).toISOString(), state } : null;
  }
  if (r.version === 1 || r.version === 2 || r.version === SAVE_VERSION) {
    const state = validateState(r.state);
    return state ? { version: SAVE_VERSION, savedAt: String(r.savedAt ?? ""), state } : null;
  }
  return null;
}

/**
 * Persists story progress and settings. Writes go to a temp key first and are
 * then promoted, and the previous good save is kept as a backup, so an
 * interrupted write or corrupt entry never loses the player's progress.
 */
export class SaveSystem {
  /** What the last load() had to do: read the save normally, fall back to the backup, or give up on unreadable data. */
  lastLoad: "ok" | "none" | "recovered" | "discarded" = "none";

  constructor(private store: KeyValueStore) {}

  hasSave(): boolean {
    for (const key of [SAVE_KEY, SAVE_KEY + ".tmp", SAVE_KEY + ".bak"]) {
      const raw = this.safeGet(key);
      if (raw && this.parse(raw)) return true;
    }
    return false;
  }

  private safeGet(key: string): string | null {
    try {
      return this.store.getItem(key);
    } catch {
      return null;
    }
  }

  private safeSet(key: string, value: string): boolean {
    try {
      this.store.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  save(state: GameStateData): SaveFile {
    const file: SaveFile = { version: SAVE_VERSION, savedAt: new Date().toISOString(), state };
    const json = JSON.stringify(file);
    if (!this.safeSet(SAVE_KEY + ".tmp", json)) return file;
    const prev = this.safeGet(SAVE_KEY);
    if (prev && this.parse(prev)) this.safeSet(SAVE_KEY + ".bak", prev);
    this.safeSet(SAVE_KEY, json);
    try {
      this.store.removeItem(SAVE_KEY + ".tmp");
    } catch {
      /* harmless: the tmp copy is identical */
    }
    return file;
  }

  /**
   * Load the newest readable save: the main slot, then an interrupted write,
   * then the backup. Unreadable main data is set aside (never thrown away
   * silently) and `lastLoad` says what happened, so the game can tell the player.
   */
  load(): SaveFile | null {
    const main = this.safeGet(SAVE_KEY);
    let first = true;
    for (const key of [SAVE_KEY, SAVE_KEY + ".tmp", SAVE_KEY + ".bak"]) {
      const raw = this.safeGet(key);
      const file = raw ? this.parse(raw) : null;
      if (file) {
        this.lastLoad = first ? "ok" : main ? "recovered" : "ok";
        if (this.lastLoad === "recovered" && main) this.safeSet(CORRUPT_KEY, main);
        return file;
      }
      if (key === SAVE_KEY) first = false;
    }
    if (main) {
      this.safeSet(CORRUPT_KEY, main);
      this.lastLoad = "discarded";
    } else this.lastLoad = "none";
    return null;
  }

  clear(): void {
    for (const k of [SAVE_KEY, SAVE_KEY + ".tmp", SAVE_KEY + ".bak", CHECKPOINT_KEY])
      try {
        this.store.removeItem(k);
      } catch {
        /* storage blocked */
      }
  }

  saveCheckpoint(state: GameStateData): void {
    this.safeSet(CHECKPOINT_KEY, JSON.stringify({ version: SAVE_VERSION, savedAt: new Date().toISOString(), state } satisfies SaveFile));
  }

  loadCheckpoint(): SaveFile | null {
    const raw = this.safeGet(CHECKPOINT_KEY);
    return raw ? this.parse(raw) : null;
  }

  private parse(raw: string): SaveFile | null {
    try {
      return migrate(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  loadSettings(): Settings {
    const def = defaultSettings();
    const raw = this.safeGet(SETTINGS_KEY);
    if (!raw) return def;
    try {
      const s = JSON.parse(raw) as Partial<Settings>;
      const out: Settings = { ...def };
      for (const k of Object.keys(SETTING_RANGES) as (keyof typeof SETTING_RANGES)[]) {
        const [lo, hi] = SETTING_RANGES[k];
        if (isNum(s[k])) out[k] = Math.max(lo, Math.min(hi, s[k] as number));
      }
      for (const k of ["invertY", "reduceMotion", "highContrast", "readableFont", "captions"] as const) if (typeof s[k] === "boolean") out[k] = s[k] as boolean;
      if (s.quality === "low" || s.quality === "medium" || s.quality === "high") out.quality = s.quality;
      if (s.bindings && typeof s.bindings === "object") {
        const b = cloneBindings(DEFAULT_BINDINGS);
        for (const k of Object.keys(b) as (keyof Bindings)[]) {
          const v = (s.bindings as Record<string, unknown>)[k];
          if (isStrArr(v) && v.length) b[k] = v.slice(0, 2);
        }
        out.bindings = b;
      }
      return out;
    } catch {
      return def;
    }
  }

  saveSettings(s: Settings): void {
    this.safeSet(SETTINGS_KEY, JSON.stringify(s));
  }
}

/** localStorage, falling back to memory when storage is blocked (private mode, sandboxed iframes). */
export function browserStore(): KeyValueStore {
  try {
    const k = "sbmb.__probe";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    return window.localStorage;
  } catch {
    const mem = new Map<string, string>();
    return {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => void mem.set(k, v),
      removeItem: (k) => void mem.delete(k),
    };
  }
}
