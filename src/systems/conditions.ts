import type { GameState } from "./state";

/**
 * Declarative conditions and effects shared by dialogue, interactions,
 * quests and music targets, so story logic lives in data files.
 */
export interface Condition {
  flag?: string | string[];
  notFlag?: string | string[];
  item?: string | string[];
  notItem?: string | string[];
  melody?: string;
  notMelody?: string;
  any?: Condition[];
  /** Relationship thresholds: every listed character's trust must be at least the value. */
  trustAtLeast?: Record<string, number>;
  /** …and strictly below this value. */
  trustBelow?: Record<string, number>;
}

/** A change in how a character feels about Nico, with the reason shown to the player. */
export interface TrustChange {
  who: string;
  delta: number;
  why: string;
}

export interface Effect {
  setFlag?: string;
  clearFlag?: string;
  give?: string;
  take?: string;
  teach?: string;
  trust?: TrustChange;
  /** Named hook handled by the game layer (e.g. "teo:lesson"). */
  event?: string;
}

const list = (v: string | string[] | undefined): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function check(cond: Condition | undefined, state: GameState): boolean {
  if (!cond) return true;
  if (!list(cond.flag).every((f) => state.has(f))) return false;
  if (list(cond.notFlag).some((f) => state.has(f))) return false;
  if (!list(cond.item).every((i) => state.hasItem(i))) return false;
  if (list(cond.notItem).some((i) => state.hasItem(i))) return false;
  if (cond.melody && !state.knows(cond.melody)) return false;
  if (cond.notMelody && state.knows(cond.notMelody)) return false;
  if (cond.any && !cond.any.some((c) => check(c, state))) return false;
  if (cond.trustAtLeast && !Object.entries(cond.trustAtLeast).every(([who, v]) => state.trust(who) >= v)) return false;
  if (cond.trustBelow && !Object.entries(cond.trustBelow).every(([who, v]) => state.trust(who) < v)) return false;
  return true;
}

export type EffectHook = (event: string) => void;

export function apply(effects: Effect[] | undefined, state: GameState, hook?: EffectHook): void {
  if (!effects) return;
  for (const e of effects) {
    if (e.setFlag) state.set(e.setFlag, true);
    if (e.clearFlag) state.set(e.clearFlag, false);
    if (e.give) state.addItem(e.give);
    if (e.take) state.removeItem(e.take);
    if (e.teach) state.learn(e.teach);
    if (e.trust) state.changeTrust(e.trust.who, e.trust.delta, e.trust.why);
    if (e.event && hook) hook(e.event);
  }
}
