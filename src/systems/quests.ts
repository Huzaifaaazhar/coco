import { check, type Condition } from "./conditions";
import type { GameState } from "./state";

export interface Objective {
  id: string;
  text: string;
  /** Objective is complete when this condition holds. */
  done: Condition;
  /** Optional objectives never block the quest's progress. */
  optional?: boolean;
}

export interface Quest {
  id: string;
  title: string;
  chapter: string;
  /** Quest becomes active when this holds. */
  start: Condition;
  objectives: Objective[];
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

/** The quest whose objective the HUD should show: the first active, incomplete one. */
export function currentQuest(quests: Quest[], state: GameState): QuestStatus | null {
  for (const q of quests) {
    const s = questStatus(q, state);
    if (s.active && !s.complete) return s;
  }
  return null;
}
