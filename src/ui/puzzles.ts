import { keyLabel, type Bindings } from "../core/input";
import type { Arrangement } from "../systems/arrangement";
import type { RhythmChallenge } from "../systems/rhythm";
import { NOTE_COLOURS } from "./hud";
import { clear, h } from "./dom";

const LOOKAHEAD = 2.2; // seconds of chart visible above the hit line

/** Lanes of falling cues for the plaza band's play-along. */
export class RhythmView {
  readonly el: HTMLElement;
  private titleEl: HTMLElement;
  private status: HTMLElement;
  private lanes: HTMLElement;
  private meterFill: HTMLElement;
  private pass: HTMLElement;
  private cueEls: HTMLElement[] = [];
  private laneEls = new Map<number, HTMLElement>();

  constructor(parent: HTMLElement) {
    this.titleEl = h("div", { class: "title" });
    this.status = h("div", { class: "status" });
    this.lanes = h("div", { class: "lanes" });
    this.meterFill = h("div");
    this.pass = h("div", { class: "pass" });
    this.el = h("div", { id: "rhythm", class: "panel papel-edge", hidden: true }, this.titleEl, this.status, this.lanes, h("div", { class: "meter" }, this.meterFill, this.pass));
    parent.append(this.el);
  }

  show(title: string, ch: RhythmChallenge, b: Bindings, pad: boolean): void {
    this.el.hidden = false;
    this.titleEl.textContent = title;
    clear(this.lanes);
    this.laneEls.clear();
    const notes = [...new Set(ch.cues.map((c) => c.note))].sort();
    const padKeys: Record<number, string> = { 1: "D←", 2: "D↑", 3: "D→", 4: "D↓", 5: "Y", 6: "LT", 7: "RT" };
    for (const n of notes) {
      const key = pad ? padKeys[n] : keyLabel(b[`note${n}` as keyof Bindings][0]);
      const lane = h("div", { class: "lane", style: `--c:${NOTE_COLOURS[n]}` }, h("div", { class: "hitline" }), h("div", { class: "key" }, key));
      this.lanes.append(lane);
      this.laneEls.set(n, lane);
    }
    this.cueEls = ch.cues.map((c) => {
      const e = h("div", { class: "cue", style: `--c:${NOTE_COLOURS[c.note]}` });
      e.hidden = true;
      this.laneEls.get(c.note)?.append(e);
      return e;
    });
    this.pass.style.left = `${ch.passMark * 100}%`;
    this.setStatus("Get ready…");
  }

  setStatus(html: string): void {
    this.status.innerHTML = html;
  }

  update(ch: RhythmChallenge): void {
    const laneH = this.lanes.clientHeight || 208;
    const hitY = 30; // px from the lane bottom
    ch.cues.forEach((c, i) => {
      const e = this.cueEls[i];
      const dt = c.t - ch.time;
      const j = ch.judgement(i);
      const visible = dt < LOOKAHEAD && dt > -0.5;
      e.hidden = !visible;
      if (!visible) return;
      e.style.bottom = `${hitY - 10 + (dt / LOOKAHEAD) * (laneH - hitY)}px`;
      const cls = j ? `cue ${j}` : "cue";
      if (e.className !== cls) e.className = cls;
    });
    const r = ch.result();
    this.meterFill.style.width = `${Math.min(100, r.score * 100)}%`;
  }

  hide(): void {
    this.el.hidden = true;
  }
}

/** The memory loom: cards of a remembered event, put back in order. */
export class ArrangementView {
  readonly el: HTMLElement;
  private panel: HTMLElement;
  private titleEl: HTMLElement;
  private intro: HTMLElement;
  private cards: HTMLElement;
  private feedback: HTMLElement;
  private keys: HTMLElement;
  cursor = 0;
  held: number | null = null;
  private arr: Arrangement | null = null;
  onCheck?: () => void;
  onHint?: () => void;
  onLeave?: () => void;
  onChange?: () => void;

  constructor(parent: HTMLElement) {
    this.titleEl = h("h2", {});
    this.intro = h("p", { class: "intro" });
    this.cards = h("div", { class: "cards", role: "listbox" });
    this.feedback = h("div", { class: "feedback", "aria-live": "polite" });
    this.keys = h("div", { class: "keys" });
    this.panel = h(
      "div",
      { class: "panel papel-edge" },
      this.titleEl,
      this.intro,
      this.cards,
      this.feedback,
      h("div", { class: "row-actions" }, h("button", { onclick: () => this.onLeave?.() }, "Step away"), h("button", { onclick: () => this.onHint?.() }, "Hint"), h("button", { onclick: () => this.onCheck?.() }, "Check the order")),
      this.keys,
    );
    this.el = h("div", { id: "arrange", class: "overlay", hidden: true, role: "dialog", "aria-label": "Memory arrangement" }, this.panel);
    parent.append(this.el);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  show(title: string, intro: string, arr: Arrangement, keysHtml: string): void {
    this.arr = arr;
    this.cursor = arr.locked.findIndex((l) => !l);
    if (this.cursor < 0) this.cursor = 0;
    this.held = null;
    this.titleEl.textContent = title;
    this.intro.textContent = intro;
    this.keys.innerHTML = keysHtml;
    this.feedback.textContent = "";
    this.el.hidden = false;
    this.render();
  }

  hide(): void {
    this.el.hidden = true;
    this.arr = null;
  }

  say(text: string): void {
    this.feedback.textContent = text;
  }

  move(d: number): void {
    if (!this.arr) return;
    this.cursor = (this.cursor + d + this.arr.size) % this.arr.size;
    this.render();
  }

  /** Pick up the card under the cursor, or drop the held card there (swapping). */
  pick(slot = this.cursor): void {
    const a = this.arr;
    if (!a) return;
    this.cursor = slot;
    if (a.locked[slot]) {
      this.say("That memory is already in its place.");
      this.render();
      return;
    }
    if (this.held === null) this.held = slot;
    else {
      if (this.held !== slot) {
        a.swap(this.held, slot);
        this.onChange?.();
      }
      this.held = null;
    }
    this.render();
  }

  render(): void {
    const a = this.arr;
    if (!a) return;
    clear(this.cards);
    this.cards.style.setProperty("--n", String(a.size));
    for (let s = 0; s < a.size; s++) {
      const f = a.fragmentAt(s);
      const cls = ["card", s === this.cursor ? "cursor" : "", s === this.held ? "held" : "", a.locked[s] ? "locked" : ""].join(" ");
      this.cards.append(
        h(
          "button",
          { class: cls, role: "option", "aria-selected": String(s === this.cursor), onclick: () => this.pick(s) },
          h("div", { class: "slot" }, `${ordinal(s)}`),
          h("div", { class: "glyph" }, f.glyph),
          h("div", { class: "t" }, f.title),
          h("div", {}, f.text),
          h("div", { class: "clue" }, f.clue),
        ),
      );
    }
  }
}

function ordinal(i: number): string {
  return ["First", "Second", "Third", "Fourth", "Fifth", "Sixth"][i] ?? `#${i + 1}`;
}
