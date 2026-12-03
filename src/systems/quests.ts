import { check, type Condition } from "./conditions";
import type { GameState } from "./state";

export interface Objective {
  id: string;
  text: string;
  /** Objective is complete when this condition holds. */
  done: Condition;
  /** Optional objectives never block the quest's progress. */
  optional?: boolean;
  /** Where to go: drives the HUD compass (and, in another district, the exit to take). */
  where?: { scene: string; pos?: [number, number, number]; label: string };
}

export interface Quest {
  id: string;
  title: string;
  chapter: string;
  /** Quest becomes active when this holds. */
  start: Condition;
  objectives: Objective[];
  /** The district this quest belongs to: shown first while the player is there. */
  scene?: string;
}

export interface QuestStatus {
  quest: Quest;
  active: boolean;
  complete: boolean;
  current: Objective | null;
  doneIds: string[];
}

export function questStatus(quest: Quest, state: GameState): QuestStatus {
  const active = check(quest.start, state);
  const doneIds = quest.objectives.filter((o) => check(o.done, state)).map((o) => o.id);
  const required = quest.objectives.filter((o) => !o.optional);
  const current = required.find((o) => !doneIds.includes(o.id)) ?? null;
  return { quest, active, complete: active && current === null, current, doneIds };
}

/**
 * The quest whose objective the HUD should show: the first active, incomplete
 * one — preferring a quest that belongs to the district the player is in, so
 * the objective always matches what is around them.
 */
export function currentQuest(quests: Quest[], state: GameState, scene?: string): QuestStatus | null {
  if (scene) {
    const live = quests.map((q) => questStatus(q, state)).filter((s) => s.active && !s.complete);
    const here = live.find((s) => s.current?.where?.scene === scene) ?? live.find((s) => s.quest.scene === scene);
    if (here) return here;
  }
  for (const q of quests) {
    const s = questStatus(q, state);
    if (s.active && !s.complete) return s;
  }
  return null;
}
