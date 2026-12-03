import { SPEAKERS } from "../data/dialogues";
import type { DialogueChoice, DialogueLine } from "../systems/dialogue";
import { h } from "./dom";

/** Bottom-of-screen dialogue panel with a typewriter effect and clickable choices. */
export class DialogueBox {
  readonly el: HTMLElement;
  private name: HTMLElement;
  private text: HTMLElement;
  private choices: HTMLElement;
  private cont: HTMLElement;
  private full = "";
  private shown = 0;
  private typing = false;
  speed = 55;
  onAdvance?: () => void;
  onChoose?: (i: number) => void;
  onBlip?: () => void;

  constructor(parent: HTMLElement) {
    this.name = h("div", { class: "nameplate" });
    this.text = h("div", { class: "text", "aria-live": "polite" });
    this.choices = h("div", { class: "choices" });
    this.cont = h("div", { class: "continue" }, "continue");
    this.el = h("div", { id: "dialogue", class: "panel papel-edge", hidden: true, role: "dialog", "aria-label": "Conversation" }, this.name, this.text, this.choices, this.cont);
    this.el.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      this.onAdvance?.();
    });
    parent.append(this.el);
  }

  get open(): boolean {
    return !this.el.hidden;
  }

  showLine(line: DialogueLine, continueKey: string): void {
    this.el.hidden = false;
    const sp = SPEAKERS[line.speaker] ?? SPEAKERS[""];
    this.name.hidden = !line.speaker;
    this.name.innerHTML = `${line.speaker}<small>${sp.title}</small>`;
    this.el.style.setProperty("--speaker", sp.colour);
    this.text.classList.toggle("narration", !line.speaker);
    this.choices.innerHTML = "";
    this.cont.hidden = false;
    this.cont.innerHTML = `<kbd>${continueKey}</kbd> / click to continue`;
    this.full = line.text;
    this.shown = 0;
    this.typing = this.speed > 0;
    this.text.textContent = this.typing ? "" : this.full;
  }

  showChoices(choices: DialogueChoice[]): void {
    this.el.hidden = false;
    this.cont.hidden = true;
    this.choices.innerHTML = "";
    choices.forEach((c, i) => {
      const b = h("button", { onclick: () => this.onChoose?.(i) }, h("kbd", {}, String(i + 1)), c.text);
      this.choices.append(b);
    });
    (this.choices.querySelector("button") as HTMLButtonElement | null)?.focus();
  }

  /** Returns true if the text was still typing (and is now complete). */
  skipTyping(): boolean {
    if (!this.typing) return false;
    this.typing = false;
    this.shown = this.full.length;
    this.text.textContent = this.full;
    return true;
  }

  update(dt: number): void {
    if (!this.typing) return;
    const before = Math.floor(this.shown);
    this.shown += dt * this.speed;
    const now = Math.min(this.full.length, Math.floor(this.shown));
    if (now !== before) {
      this.text.textContent = this.full.slice(0, now);
      if (now % 4 === 0 && this.full[now - 1] !== " ") this.onBlip?.();
    }
    if (now >= this.full.length) this.typing = false;
  }

  close(): void {
    this.el.hidden = true;
    this.typing = false;
  }
}
