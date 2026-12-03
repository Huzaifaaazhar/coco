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
}

export interface Effect {
  setFlag?: string;
  clearFlag?: string;
  give?: string;
  take?: string;
  teach?: string;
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
    if (e.event && hook) hook(e.event);
  }
}
