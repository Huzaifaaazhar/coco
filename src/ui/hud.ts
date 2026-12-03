import { ITEM_KIND_LABEL, ITEMS } from "../data/items";
import { NOTE_NAMES } from "../data/melodies";
import { keyLabel, type Bindings } from "../core/input";
import type { QuestStatus } from "../systems/quests";
import { h } from "./dom";

export const NOTE_COLOURS = ["", "#FF9A1F", "#F06292", "#3FB7B0", "#A070FF", "#F2B134"];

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
  private hintTimer = 0;
  private lastObjective = "";
  onNoteClick?: (n: number) => void;

  constructor(parent: HTMLElement) {
    this.objective = h("div", { id: "objective", role: "status", "aria-live": "polite" }, h("div", { class: "chapter" }), h("div", { class: "quest" }), h("div", { class: "text" }));
    this.keys = h("div", { id: "hud-keys" });
    this.prompt = h("div", { id: "prompt", hidden: true, role: "status" });
    this.hintEl = h("div", { id: "hint", role: "status", "aria-live": "polite" });
    this.toasts = h("div", { id: "toasts", "aria-live": "polite" });
    const strings = h("div", { class: "strings" });
    for (let n = 1; n <= 5; n++) {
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
    this.notebar = h("div", { id: "notebar", hidden: true }, this.trail, strings, this.noteTip);
    this.lesson = h("div", { id: "lesson", class: "panel papel-edge", hidden: true });
    this.chapter = h("div", { id: "chapter-card" });
    this.fade = h("div", { id: "fade" });
    this.root = h("div", { id: "hud" }, this.objective, this.keys, this.prompt, this.hintEl, this.toasts, this.notebar, this.lesson, this.chapter);
    parent.append(this.root, this.fade);
  }

  setVisible(v: boolean): void {
    this.root.hidden = !v;
  }

  setObjective(status: QuestStatus | null, fallback: string): void {
    const chapter = this.objective.querySelector(".chapter")!;
    const quest = this.objective.querySelector(".quest")!;
    const text = this.objective.querySelector(".text")!;
    const t = status?.current?.text ?? fallback;
    chapter.textContent = status?.quest.chapter ?? "Chapter I complete";
    quest.textContent = status?.quest.title ?? "The City of the Remembered awaits";
    text.textContent = t;
    if (t !== this.lastObjective) {
      if (this.lastObjective) {
        this.objective.classList.remove("flash");
        void this.objective.offsetWidth;
        this.objective.classList.add("flash");
      }
      this.lastObjective = t;
    }
  }

  setKeys(b: Bindings, hasGuitar: boolean): void {
    const k = (a: keyof Bindings) => `<kbd>${keyLabel(b[a][0])}</kbd>`;
    this.keys.innerHTML =
      `${k("forward")}${k("left")}${k("back")}${k("right")} move · ${k("run")} run · ${k("jump")} jump<br>` +
      `${k("interact")} interact · ${hasGuitar ? `${k("instrument")} guitarrita · ` : ""}${k("journal")} journal · ${k("pause")} menu<br>` +
      `drag mouse / ${k("camLeft")}${k("camRight")} camera`;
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
    this.toast(item.glyph, item.kind === "memory" ? "Family Memory recovered" : `${ITEM_KIND_LABEL[item.kind]} acquired`, item.name);
  }

  toast(glyph: string, kind: string, name: string): void {
    const t = h("div", { class: "toast" }, h("div", { class: "glyph" }, glyph), h("div", {}, h("div", { class: "kind" }, kind), h("div", { class: "name" }, name)));
    this.toasts.append(t);
    window.setTimeout(() => t.remove(), 4800);
  }

  // ---------------------------------------------------------- note bar
  showNotebar(show: boolean, b?: Bindings): void {
    this.notebar.hidden = !show;
    if (show && b) {
      this.noteButtons.forEach((btn, i) => {
        const key = keyLabel(b[`note${i + 1}` as keyof Bindings][0]);
        btn.querySelector(".num")!.textContent = key;
      });
      this.noteTip.innerHTML = `Pluck strings with <kbd>${keyLabel(b.note1[0])}</kbd>–<kbd>${keyLabel(b.note5[0])}</kbd> or click · <kbd>${keyLabel(b.instrument[0])}</kbd> lower the guitarrita`;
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
