import { ITEM_KIND_LABEL, ITEMS } from "../data/items";
import { NOTE_NAMES } from "../data/melodies";
import { keyLabel, type Bindings } from "../core/input";
import type { QuestStatus } from "../systems/quests";
import { h } from "./dom";

export const NOTE_COLOURS = ["", "#FF9A1F", "#F06292", "#3FB7B0", "#A070FF", "#F2B134", "#7EF0E0", "#FF6F61"];

/** Objective panel, interaction prompt, hints, toasts, note bar, lesson panel, chapter cards, fades. */
export class Hud {
  readonly root: HTMLElement;
  private objective: HTMLElement;
  private keys: HTMLElement;
  private prompt: HTMLElement;
  private hintEl: HTMLElement;
  private toasts: HTMLElement;
  readonly notebar: HTMLElement;
  private noteButtons: HTMLButtonElement[] = [];
  private trail: HTMLElement;
  private noteTip: HTMLElement;
  readonly lesson: HTMLElement;
  private chapter: HTMLElement;
  readonly fade: HTMLElement;
  private waypoint: HTMLElement;
  private progress: HTMLElement;
  private strings = 5;
  private hintTimer = 0;
  private lastObjective = "";
  private captions: HTMLElement;
  onNoteClick?: (n: number) => void;

  constructor(parent: HTMLElement) {
    this.objective = h("div", { id: "objective", role: "status", "aria-live": "polite" }, h("div", { class: "chapter" }), h("div", { class: "quest" }), h("div", { class: "text" }), h("div", { class: "optional", hidden: true }));
    this.captions = h("div", { id: "captions", "aria-live": "polite" });
    this.keys = h("div", { id: "hud-keys" });
    this.prompt = h("div", { id: "prompt", hidden: true, role: "status" });
    this.hintEl = h("div", { id: "hint", role: "status", "aria-live": "polite" });
    this.toasts = h("div", { id: "toasts", "aria-live": "polite" });
    const strings = h("div", { class: "strings" });
    for (let n = 1; n <= 7; n++) {
      const b = h("button", { class: "note-btn", style: `--c:${NOTE_COLOURS[n]}`, "aria-label": `Play note ${n} (${NOTE_NAMES[n]})` }, h("span", { class: "num" }, String(n)), h("span", { class: "name" }, NOTE_NAMES[n]));
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        this.onNoteClick?.(n);
      });
      this.noteButtons.push(b);
      strings.append(b);
    }
    this.trail = h("div", { class: "trail" });
    this.noteTip = h("div", { class: "tip" });
    this.progress = h("div", { class: "progress", hidden: true });
    this.notebar = h("div", { id: "notebar", hidden: true }, this.progress, this.trail, strings, this.noteTip);
    this.waypoint = h("div", { id: "waypoint", hidden: true, "aria-live": "off" });
    this.lesson = h("div", { id: "lesson", class: "panel papel-edge", hidden: true });
    this.chapter = h("div", { id: "chapter-card" });
    this.fade = h("div", { id: "fade" });
    this.root = h("div", { id: "hud" }, h("div", { id: "hud-left" }, this.objective, this.waypoint), h("div", { id: "hud-right" }, this.keys, this.toasts), this.prompt, this.hintEl, this.notebar, this.lesson, this.chapter, this.captions);
    parent.append(this.root, this.fade);
  }

  setVisible(v: boolean): void {
    this.root.hidden = !v;
  }

  setObjective(status: QuestStatus | null, fallback: string, optionalLeft = 0, fallbackTitle = "The City of the Remembered awaits"): void {
    const chapter = this.objective.querySelector(".chapter")!;
    const quest = this.objective.querySelector(".quest")!;
    const text = this.objective.querySelector(".text")!;
    const opt = this.objective.querySelector(".optional") as HTMLElement;
    const t = status?.current?.text ?? fallback;
    chapter.textContent = status?.quest.chapter ?? "Free roam";
    quest.textContent = status?.quest.title ?? fallbackTitle;
    text.textContent = t;
    opt.hidden = optionalLeft === 0;
    opt.textContent = `+ ${optionalLeft} optional ${optionalLeft === 1 ? "task" : "tasks"} (journal)`;
    if (t !== this.lastObjective) {
      if (this.lastObjective) {
        this.objective.classList.remove("flash");
        void this.objective.offsetWidth;
        this.objective.classList.add("flash");
      }
      this.lastObjective = t;
    }
  }

  setKeys(b: Bindings, hasGuitar: boolean, pad = false): void {
    if (pad) {
      this.keys.innerHTML =
        `<kbd>L-stick</kbd> move (push fully to run) · <kbd>A</kbd> jump · <kbd>X</kbd> interact<br>` +
        `${hasGuitar ? "<kbd>LB</kbd> guitarrita (strings: D-pad, Y, LT, RT) · " : ""}<kbd>Y</kbd> hint · <kbd>View</kbd> journal · <kbd>Menu</kbd> pause<br>` +
        `<kbd>R-stick</kbd> camera`;
      return;
    }
    const k = (a: keyof Bindings) => `<kbd>${keyLabel(b[a][0])}</kbd>`;
    this.keys.innerHTML =
      `${k("forward")}${k("left")}${k("back")}${k("right")} move · ${k("run")} run · ${k("jump")} jump<br>` +
      `${k("interact")} interact · ${hasGuitar ? `${k("instrument")} guitarrita · ` : ""}${k("hint")} hint · ${k("journal")} journal · ${k("pause")} menu<br>` +
      `drag mouse / ${k("camLeft")}${k("camRight")} camera`;
  }

  /**
   * Objective compass: an arrow relative to where the camera looks, the
   * place's name and the distance; or the exit to take when it is in another
   * district. Pass null to hide.
   */
  setWaypoint(w: { label: string; angle?: number; dist?: number; via?: string } | null): void {
    if (!w) {
      this.waypoint.hidden = true;
      return;
    }
    this.waypoint.hidden = false;
    const arrow = w.angle === undefined ? "⇢" : `<span class="arrow" style="transform:rotate(${w.angle.toFixed(2)}rad)">➤</span>`;
    const html = w.via ? `${arrow}<span>${w.label} <small>via ${w.via}</small></span>` : `${arrow}<span>${w.label}${w.dist !== undefined ? ` <small>${Math.round(w.dist)} m</small>` : ""}</span>`;
    if (this.waypoint.innerHTML !== html) this.waypoint.innerHTML = html;
  }

  /** Show only the strings the guitarrita has (5, or 7 after Lucho's repair). */
  setStrings(n: number): void {
    this.strings = n;
    this.noteButtons.forEach((b, i) => (b.hidden = i >= n));
  }

  /** Dots for the melody a nearby place is listening for: filled as the player gets it right. */
  setProgress(notes: number[] | null, done = 0, known = true): void {
    if (!notes) {
      this.progress.hidden = true;
      return;
    }
    this.progress.hidden = false;
    const html = notes
      .map((n, i) => `<span class="pdot${i < done ? " done" : ""}" style="--c:${NOTE_COLOURS[n]}">${known || i < done ? n : "?"}</span>`)
      .join("");
    if (this.progress.innerHTML !== html) this.progress.innerHTML = html;
  }

  shakeProgress(): void {
    this.progress.classList.remove("shake");
    void this.progress.offsetWidth;
    this.progress.classList.add("shake");
  }

  showPrompt(key: string | null, label = ""): void {
    if (!key) {
      this.prompt.hidden = true;
      return;
    }
    const html = `<kbd>${key}</kbd><span>${label}</span>`;
    if (this.prompt.hidden || this.prompt.innerHTML !== html) {
      this.prompt.innerHTML = html;
      this.prompt.hidden = false;
    }
  }

  hint(text: string, seconds = 5): void {
    this.hintEl.innerHTML = text;
    this.hintEl.classList.add("show");
    window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => this.hintEl.classList.remove("show"), seconds * 1000);
  }

  toastItem(id: string): void {
    const item = ITEMS[id];
    if (!item) return;
    const kind = item.kind === "memory" ? "Family Memory recovered" : item.kind === "echo" ? "Memory reconstructed" : item.kind === "letter" ? "Lost letter found" : `${ITEM_KIND_LABEL[item.kind]} acquired`;
    this.toast(item.glyph, kind, item.name);
  }

  toast(glyph: string, kind: string, name: string, cls = ""): void {
    const t = h("div", { class: `toast ${cls}` }, h("div", { class: "glyph" }, glyph), h("div", {}, h("div", { class: "kind" }, kind), h("div", { class: "name" }, name)));
    this.toasts.append(t);
    window.setTimeout(() => t.remove(), 4800);
  }

  // ---------------------------------------------------------- note bar
  showNotebar(show: boolean, b?: Bindings): void {
    this.notebar.hidden = !show;
    if (show && b) {
      this.noteButtons.forEach((btn, i) => {
        btn.hidden = i >= this.strings;
        const key = keyLabel(b[`note${i + 1}` as keyof Bindings][0]);
        btn.querySelector(".num")!.textContent = key;
      });
      const last = this.strings >= 7 ? b.note7 : b.note5;
      this.noteTip.innerHTML = `Pluck strings with <kbd>${keyLabel(b.note1[0])}</kbd>–<kbd>${keyLabel(last[0])}</kbd> or click · <kbd>${keyLabel(b.instrument[0])}</kbd> lower the guitarrita`;
    }
  }

  setNoteTip(html: string): void {
    this.noteTip.innerHTML = html;
  }

  flashNote(n: number): void {
    const b = this.noteButtons[n - 1];
    if (!b) return;
    b.classList.remove("hit");
    void b.offsetWidth;
    b.classList.add("hit");
  }

  demoNote(n: number | null): void {
    this.noteButtons.forEach((b, i) => b.classList.toggle("demo", n === i + 1));
  }

  expectNote(n: number | null): void {
    this.noteButtons.forEach((b, i) => b.classList.toggle("expect", n === i + 1));
  }

  setTrail(notes: number[]): void {
    this.trail.innerHTML = notes
      .slice(-8)
      .map((n) => `<span style="color:${NOTE_COLOURS[n]}">${n}</span>`)
      .join("");
  }

  // ---------------------------------------------------------- lesson
  showLesson(title: string, status: string, notes: number[], done: number, current: number | null): void {
    this.lesson.hidden = false;
    this.lesson.innerHTML = "";
    this.lesson.append(
      h("div", { class: "title" }, title),
      h("div", { class: "status" }, status),
      h(
        "div",
        { class: "dots" },
        ...notes.map((n, i) => h("div", { class: `dot${i < done ? " done" : ""}${i === current ? " now" : ""}`, style: `--c:${NOTE_COLOURS[n]}` }, i < done ? String(n) : "·")),
      ),
    );
  }

  hideLesson(): void {
    this.lesson.hidden = true;
  }

  /** A short caption for a sound or a change of music (accessibility option). */
  caption(text: string): void {
    const line = h("div", { class: "caption" }, text);
    this.captions.append(line);
    while (this.captions.children.length > 3) this.captions.firstElementChild?.remove();
    window.setTimeout(() => line.remove(), 3200);
  }

  // ---------------------------------------------------------- cards & fades
  chapterCard(num: string, name: string, line: string, seconds = 4): void {
    this.chapter.innerHTML = `<div class="num">${num}</div><div class="name">${name}</div><div class="line">${line}</div>`;
    this.chapter.classList.add("show");
    window.setTimeout(() => this.chapter.classList.remove("show"), seconds * 1000);
  }

  async fadeOut(): Promise<void> {
    this.fade.classList.add("on");
    await new Promise((r) => window.setTimeout(r, 480));
  }

  async fadeIn(): Promise<void> {
    this.fade.classList.remove("on");
    await new Promise((r) => window.setTimeout(r, 480));
  }
}
