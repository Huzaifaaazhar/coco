import { apply, check, type Condition, type Effect, type EffectHook } from "./conditions";
import type { GameState } from "./state";

export interface DialogueLine {
  speaker: string;
  text: string;
  /** Animation the speaking NPC should play for this line. */
  anim?: string;
}

export interface DialogueChoice {
  text: string;
  next?: string;
  cond?: Condition;
  effects?: Effect[];
}

export interface DialogueNode {
  lines: DialogueLine[];
  choices?: DialogueChoice[];
  next?: string;
  effects?: Effect[];
}

export interface DialogueScript {
  id: string;
  /** First entry whose condition holds picks the starting node. */
  entries: { cond?: Condition; node: string }[];
  nodes: Record<string, DialogueNode>;
}

export type DialogueView =
  | { kind: "line"; line: DialogueLine; index: number; total: number }
  | { kind: "choices"; choices: DialogueChoice[] }
  | { kind: "end" };

/**
 * Steps through a dialogue script. Node effects apply once the node's last
 * line has been read, before its choices are shown or it moves on.
 */
export class DialogueRunner {
  private node: DialogueNode | null = null;
  private lineIndex = 0;
  private visibleChoices: DialogueChoice[] = [];
  private finished = false;

  constructor(
    private script: DialogueScript,
    private state: GameState,
    private hook?: EffectHook,
  ) {
    const entry = script.entries.find((e) => check(e.cond, state));
    if (!entry) {
      this.finished = true;
      return;
    }
    this.enter(entry.node);
  }

  get scriptId(): string {
    return this.script.id;
  }

  private enter(id: string | undefined): void {
    if (!id) {
      this.finish();
      return;
    }
    const node = this.script.nodes[id];
    if (!node) throw new Error(`Dialogue ${this.script.id}: missing node "${id}"`);
    this.node = node;
    this.lineIndex = 0;
    this.visibleChoices = [];
    if (node.lines.length === 0) this.completeNode();
  }

  private completeNode(): void {
    const node = this.node!;
    apply(node.effects, this.state, this.hook);
    const choices = (node.choices ?? []).filter((c) => check(c.cond, this.state));
    if (choices.length) {
      this.visibleChoices = choices;
      this.lineIndex = node.lines.length;
    } else {
      this.enter(node.next);
    }
  }

  private finish(): void {
    this.node = null;
    this.finished = true;
  }

  view(): DialogueView {
    if (this.finished || !this.node) return { kind: "end" };
    if (this.visibleChoices.length) return { kind: "choices", choices: this.visibleChoices };
    return {
      kind: "line",
      line: this.node.lines[this.lineIndex],
      index: this.lineIndex,
      total: this.node.lines.length,
    };
  }

  /** Advance past the current line. */
  advance(): DialogueView {
    if (this.finished || !this.node || this.visibleChoices.length) return this.view();
    this.lineIndex++;
    if (this.lineIndex >= this.node.lines.length) this.completeNode();
    return this.view();
  }

  choose(index: number): DialogueView {
    const choice = this.visibleChoices[index];
    if (!choice) return this.view();
    this.visibleChoices = [];
    apply(choice.effects, this.state, this.hook);
    this.enter(choice.next);
    return this.view();
  }

  get done(): boolean {
    return this.finished;
  }
}

/** Validate that every node reference resolves — used by unit tests on the data files. */
export function validateScript(script: DialogueScript): string[] {
  const errors: string[] = [];
  const has = (id?: string) => id === undefined || id in script.nodes;
  for (const e of script.entries) if (!has(e.node)) errors.push(`entry -> ${e.node}`);
  for (const [id, n] of Object.entries(script.nodes)) {
    if (!has(n.next)) errors.push(`${id}.next -> ${n.next}`);
    for (const c of n.choices ?? []) if (!has(c.next)) errors.push(`${id}.choice -> ${c.next}`);
  }
  return errors;
}
