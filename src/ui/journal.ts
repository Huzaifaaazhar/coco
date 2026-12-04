import { ITEMS, PEOPLE, type ItemKind } from "../data/items";
import { LINKS, PLACES } from "../data/world";
import { MELODIES } from "../data/melodies";
import { QUESTS } from "../data/quests";
import { STORIES } from "../data/stories";
import { check } from "../systems/conditions";
import { memoryTally } from "../systems/endings";
import { questStatus } from "../systems/quests";
import type { GameState } from "../systems/state";
import { NOTE_COLOURS } from "./hud";
import { clear, h } from "./dom";

type Tab = "quests" | "stories" | "memories" | "songs" | "keepsakes" | "people" | "map";

/** Journal: quest log, memories, songs, keepsakes, relationships and the city map. */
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
      ["quests", "Objectives"],
      ["stories", "Stories"],
      ["memories", "Memories"],
      ["songs", "Songs"],
      ["keepsakes", "Keepsakes"],
      ["people", "People"],
      ["map", "Map"],
    ];
    for (const [id, label] of names) {
      this.tabs.append(h("button", { role: "tab", "aria-selected": String(this.tab === id), onclick: () => ((this.tab = id), this.render()) }, label));
    }
    clear(this.body);
    if (this.tab === "quests") {
      // main story first (newest chapter on top), then everything optional in one place
      const optional = h("ul", { class: "objective-list" });
      const main: HTMLElement[] = [];
      for (const q of QUESTS) {
        const s = questStatus(q, this.state);
        if (!s.active) continue;
        const list = h("ul", { class: "objective-list" });
        for (const o of q.objectives) {
          const done = s.doneIds.includes(o.id);
          const text = o.text.replace(/^Optional: /, "");
          if (o.optional) {
            // the Quiet Quarter's optional tasks close once the final choice is made
            if (!done && s.complete && q.id === "quiet") continue;
            optional.append(h("li", { class: `optional ${done ? "done" : ""}` }, `${done ? "✓" : "◇"} ${text} `, h("small", {}, `— ${q.title}`)));
            continue;
          }
          if (!done && s.current?.id !== o.id) continue;
          list.append(h("li", { class: `${done ? "done" : ""} ${s.current?.id === o.id ? "current" : ""}` }, (done ? "✓ " : "✿ ") + text));
        }
        if (q.objectives.every((o) => o.optional)) continue;
        main.unshift(h("div", { class: `entry${s.complete ? " complete" : ""}` }, h("div", { class: "glyph" }, s.complete ? "✓" : "✿"), h("div", {}, h("h3", {}, `${q.chapter} — ${q.title}`), list)));
      }
      this.body.append(h("h3", { class: "sub" }, "Main story"), ...main);
      this.body.append(h("h3", { class: "sub" }, "Optional"));
      if (optional.children.length) this.body.append(optional);
      else this.body.append(h("p", {}, "No optional tasks yet. Talk to people — they often need a hand."));
    } else if (this.tab === "stories") {
      let any = false;
      for (const story of STORIES) {
        if (!check(story.start, this.state)) continue;
        any = true;
        const done = check(story.resolved, this.state);
        const beats = story.beats.filter((b) => check(b.cond, this.state));
        this.body.append(
          h(
            "div",
            { class: `entry${done ? " complete" : ""}` },
            h("div", { class: "glyph" }, done ? "❦" : "❧"),
            h("div", {}, h("h3", {}, `${story.name}${done ? "" : " — unfinished"}`), ...beats.map((b) => h("p", {}, b.text))),
          ),
        );
      }
      if (!any) this.body.append(h("p", {}, "Everyone you meet has a story. Yours is just beginning."));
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
      this.items(["song"]);
    } else if (this.tab === "memories") {
      const { found, total } = memoryTally(this.state);
      this.body.append(h("p", { class: "tally" }, `Memories recovered: ${found} of ${total}`));
      this.items(["memory"]);
      this.body.append(h("h3", { class: "sub" }, "Memories you helped others recover"));
      this.items(["echo"], true);
    } else if (this.tab === "keepsakes") {
      this.items(["seal", "instrument", "key", "letter"]);
    } else if (this.tab === "people") {
      this.people();
    } else {
      this.map();
    }
  }

  /** Who trusts Nico, how much, and — most importantly — why. */
  private people(): void {
    const log = this.state.trustLog;
    let any = false;
    for (const [id, p] of Object.entries(PEOPLE)) {
      const reasons = log.filter((e) => e.who === id);
      if (!reasons.length && !this.state.has(`met_${id}`)) continue;
      any = true;
      const v = this.state.trust(id);
      const meter = h("div", { class: "rel-meter", "aria-label": `Trust ${v} of 3` });
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const on = (i < 0 && v <= i) || (i > 0 && v >= i);
        meter.append(h("span", { class: `${on ? "on" : ""} ${i < 0 ? "neg" : "pos"}` }));
      }
      const mood = v >= 2 ? "Trusts you" : v === 1 ? "Warming to you" : v === 0 ? "Undecided" : v === -1 ? "Wary of you" : "Hurt by you";
      const list = h("ul", { class: "rel-why" }, ...reasons.slice(-4).map((e) => h("li", {}, `${e.delta > 0 ? "▲" : "▼"} ${e.why}`)));
      this.body.append(h("div", { class: "entry" }, h("div", { class: "glyph" }, v > 0 ? "♥" : v < 0 ? "✕" : "·"), h("div", {}, h("h3", {}, `${p.name} — ${mood}`), h("p", {}, `${p.where}. ${p.about}`), meter, reasons.length ? list : null)));
    }
    if (!any) this.body.append(h("p", {}, "You haven't met anyone in the City yet."));
  }

  private map(): void {
    const wrap = h("div", { class: "city-map" });
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 100 100");
    svg.setAttribute("preserveAspectRatio", "none");
    for (const [a, b] of LINKS) {
      const pa = PLACES[a];
      const pb = PLACES[b];
      const known = this.state.has(pa.visited) && this.state.has(pb.visited);
      const line = document.createElementNS(ns, "line");
      line.setAttribute("x1", String(pa.x));
      line.setAttribute("y1", String(pa.y));
      line.setAttribute("x2", String(pb.x));
      line.setAttribute("y2", String(pb.y));
      line.setAttribute("stroke", known ? "#ffc75a" : "rgba(255,255,255,0.25)");
      line.setAttribute("stroke-width", "0.6");
      line.setAttribute("stroke-dasharray", known ? "" : "1.5 1.5");
      svg.append(line);
    }
    wrap.append(svg);
    for (const p of Object.values(PLACES)) {
      const visited = this.state.has(p.visited) || this.state.scene === p.id;
      wrap.append(
        h(
          "div",
          { class: `node${this.state.scene === p.id ? " here" : ""}${visited ? "" : " unknown"}`, style: `left:${p.x}%;top:${p.y}%;--c:${p.colour}` },
          h("div", { class: "dot" }),
          visited ? p.name : "???",
          h("small", {}, this.state.scene === p.id ? "You are here" : visited ? p.blurb : "Not yet visited"),
        ),
      );
    }
    this.body.append(wrap);
    const seals = ["seal_market", "seal_plaza", "seal_garden"].filter((s) => this.state.hasItem(s)).length;
    if (this.state.has("visited_market")) this.body.append(h("p", {}, `Seals of Remembrance: ${seals} / 3 — Archivist Severo opens the Archive to anyone carrying all three.`));
  }

  private items(kinds: ItemKind[], quiet = false): void {
    const kind = kinds[0];
    const all = Object.values(ITEMS).filter((i) => kinds.includes(i.kind));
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
    if (!any && !quiet) this.body.append(h("p", {}, "Nothing here yet."));
  }
}
