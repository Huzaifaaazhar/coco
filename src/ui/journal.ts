import { ITEMS, type ItemKind } from "../data/items";
import { MELODIES } from "../data/melodies";
import { QUESTS } from "../data/quests";
import { questStatus } from "../systems/quests";
import type { GameState } from "../systems/state";
import { NOTE_COLOURS } from "./hud";
import { clear, h } from "./dom";

type Tab = "quests" | "memories" | "songs" | "keepsakes";

/** Journal: quest log, family memories, song fragments + known melodies, keepsakes. */
export class Journal {
  readonly el: HTMLElement;
  private body: HTMLElement;
  private tabs: HTMLElement;
  private tab: Tab = "quests";
  onClose?: () => void;

  constructor(
    parent: HTMLElement,
    private state: GameState,
  ) {
    this.tabs = h("div", { class: "tabs", role: "tablist" });
    this.body = h("div", { class: "entries" });
    const panel = h("div", { class: "panel papel-edge" }, h("h2", {}, "Nico's Journal"), this.tabs, this.body, h("div", { class: "row-actions" }, h("button", { onclick: () => this.onClose?.() }, "Close")));
    this.el = h("div", { id: "journal", class: "overlay", hidden: true, role: "dialog", "aria-label": "Journal" }, panel);
    parent.append(this.el);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(): void {
    this.el.hidden = false;
    this.render();
    (this.tabs.querySelector("button") as HTMLButtonElement | null)?.focus();
  }

  hide(): void {
    this.el.hidden = true;
  }

  private render(): void {
    clear(this.tabs);
    const names: [Tab, string][] = [
      ["quests", "Story"],
      ["memories", "Family Memories"],
      ["songs", "Songs"],
      ["keepsakes", "Keepsakes"],
    ];
    for (const [id, label] of names) {
      this.tabs.append(h("button", { role: "tab", "aria-selected": String(this.tab === id), onclick: () => ((this.tab = id), this.render()) }, label));
    }
    clear(this.body);
    if (this.tab === "quests") {
      for (const q of QUESTS) {
        const s = questStatus(q, this.state);
        if (!s.active) continue;
        const list = h("ul", { class: "objective-list" });
        for (const o of q.objectives) {
          const done = s.doneIds.includes(o.id);
          if (!done && s.current?.id !== o.id && !o.optional) continue;
          list.append(h("li", { class: `${done ? "done" : ""} ${s.current?.id === o.id ? "current" : ""} ${o.optional ? "optional" : ""}` }, (done ? "✓ " : "✿ ") + o.text));
        }
        this.body.append(h("div", { class: "entry" }, h("div", { class: "glyph" }, s.complete ? "✓" : "✿"), h("div", {}, h("h3", {}, `${q.chapter} — ${q.title}`), list)));
      }
    } else if (this.tab === "songs") {
      const known = this.state.knownMelodies;
      for (const m of Object.values(MELODIES)) {
        const k = known.includes(m.id);
        this.body.append(
          h(
            "div",
            { class: `entry${k ? "" : " locked"}` },
            h("div", { class: "glyph" }, "♫"),
            h(
              "div",
              {},
              h("h3", {}, k ? m.name : "Unknown melody"),
              h("p", {}, k ? m.description : "Some songs are still waiting to be remembered."),
              k ? h("div", { class: "notes", html: m.notes.map((n) => `<span style="color:${NOTE_COLOURS[n]}">${n}</span>`).join(" ") }) : null,
            ),
          ),
        );
      }
      this.items("song");
    } else {
      this.items(this.tab === "memories" ? "memory" : "key", this.tab === "keepsakes" ? "instrument" : undefined);
    }
  }

  private items(kind: ItemKind, also?: ItemKind): void {
    const all = Object.values(ITEMS).filter((i) => i.kind === kind || i.kind === also);
    let any = false;
    for (const item of all) {
      const has = this.state.hasItem(item.id);
      // memories stay listed (as blank silhouettes) so the player sees what's left to find
      if (!has && kind !== "memory") continue;
      any = true;
      this.body.append(
        h("div", { class: `entry${has ? "" : " locked"}` }, h("div", { class: "glyph" }, item.glyph), h("div", {}, h("h3", {}, has ? item.name : "A memory not yet found"), h("p", {}, has ? item.description : "…"))),
      );
    }
    if (!any) this.body.append(h("p", {}, "Nothing here yet."));
  }
}
