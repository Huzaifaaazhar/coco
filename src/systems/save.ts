import { DEFAULT_BINDINGS, cloneBindings, type Bindings } from "../core/input";
import { emptyState, type GameStateData } from "./state";

/** Minimal storage interface so saves can be tested without a browser. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_VERSION = 2;
export const SAVE_KEY = "sbmb.save";
export const SETTINGS_KEY = "sbmb.settings";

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
  reduceMotion: boolean;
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
    reduceMotion: false,
    bindings: cloneBindings(DEFAULT_BINDINGS),
  };
}

const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Validate untrusted JSON; returns null if it is not a usable save state. */
export function validateState(raw: unknown): GameStateData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isStrArr(r.flags) || !isStrArr(r.inventory) || !isStrArr(r.melodies)) return null;
  if (typeof r.scene !== "string" || typeof r.spawn !== "string") return null;
  let position: [number, number, number] | null = null;
  if (Array.isArray(r.position) && r.position.length === 3 && r.position.every(isNum)) {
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
      if (o && typeof o.who === "string" && isNum(o.delta) && typeof o.why === "string") trustLog.push({ who: o.who, delta: o.delta, why: o.why });
    }
  }
  return {
    flags: [...new Set(r.flags)],
    inventory: [...new Set(r.inventory)],
    melodies: [...new Set(r.melodies)],
    scene: r.scene,
    spawn: r.spawn,
    position,
    yaw: isNum(r.yaw) ? r.yaw : emptyState().yaw,
    playtime: isNum(r.playtime) ? Math.max(0, r.playtime) : 0,
    trust,
    trustLog,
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
  if (r.version === 1 || r.version === SAVE_VERSION) {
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
  constructor(private store: KeyValueStore) {}

  hasSave(): boolean {
    return this.load() !== null;
  }

  save(state: GameStateData): SaveFile {
    const file: SaveFile = { version: SAVE_VERSION, savedAt: new Date().toISOString(), state };
    const json = JSON.stringify(file);
    this.store.setItem(SAVE_KEY + ".tmp", json);
    const prev = this.store.getItem(SAVE_KEY);
    if (prev && this.parse(prev)) this.store.setItem(SAVE_KEY + ".bak", prev);
    this.store.setItem(SAVE_KEY, json);
    this.store.removeItem(SAVE_KEY + ".tmp");
    return file;
  }

  load(): SaveFile | null {
    for (const key of [SAVE_KEY, SAVE_KEY + ".tmp", SAVE_KEY + ".bak"]) {
      const raw = this.store.getItem(key);
      const file = raw ? this.parse(raw) : null;
      if (file) return file;
    }
    return null;
  }

  clear(): void {
    for (const k of [SAVE_KEY, SAVE_KEY + ".tmp", SAVE_KEY + ".bak"]) this.store.removeItem(k);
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
    const raw = this.store.getItem(SETTINGS_KEY);
    if (!raw) return def;
    try {
      const s = JSON.parse(raw) as Partial<Settings>;
      const out: Settings = { ...def };
      for (const k of ["masterVolume", "musicVolume", "sfxVolume", "mouseSensitivity", "textSpeed", "uiScale"] as const) {
        if (isNum(s[k])) out[k] = s[k] as number;
      }
      if (typeof s.invertY === "boolean") out.invertY = s.invertY;
      if (typeof s.reduceMotion === "boolean") out.reduceMotion = s.reduceMotion;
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
    this.store.setItem(SETTINGS_KEY, JSON.stringify(s));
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
