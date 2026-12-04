import { clear, h } from "./dom";

export interface Page {
  kicker?: string;
  title?: string;
  text?: string;
  /** Trusted, game-authored markup (epilogue cards, credits). */
  html?: string;
  /** Extra class on the page: "title-page", "epilogue", "credits". */
  cls?: string;
  /** Accent colour for this page. */
  accent?: string;
}

/**
 * The storybook overlay for the opening and the ending: one page at a time
 * over the 3D scene, advanced with interact / click, skippable with Esc.
 * Pages fade in unless reduced motion is on (handled by the global CSS rule).
 */
export class Storybook {
  readonly el: HTMLElement;
  private card: HTMLElement;
  private footer: HTMLElement;
  private pages: Page[] = [];
  private index = 0;
  private done: ((r: "done" | "skipped") => void) | null = null;
  private chooser: ((id: string) => void) | null = null;
  private skippable = true;
  onSound?: () => void;

  constructor(parent: HTMLElement) {
    this.card = h("div", { class: "story-card", role: "document", "aria-live": "polite" });
    this.footer = h("div", { class: "story-foot" });
    this.el = h("div", { id: "storybook", hidden: true, role: "dialog", "aria-label": "Story" }, h("div", { class: "story-frame" }, this.card, this.footer));
    this.el.addEventListener("click", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      if (!this.chooser) this.next();
    });
    parent.append(this.el);
  }

  get active(): boolean {
    return !this.el.hidden;
  }

  get choosing(): boolean {
    return this.chooser !== null;
  }

  get page(): number {
    return this.index;
  }

  play(pages: Page[], opts: { skippable?: boolean } = {}): Promise<"done" | "skipped"> {
    this.pages = pages;
    this.index = 0;
    this.skippable = opts.skippable ?? true;
    this.chooser = null;
    this.el.hidden = false;
    this.render();
    return new Promise((r) => (this.done = r));
  }

  next(): void {
    if (!this.done || this.chooser) return;
    this.onSound?.();
    if (this.index < this.pages.length - 1) {
      this.index++;
      this.render();
    } else this.finish("done");
  }

  skip(): void {
    if (!this.done || this.chooser || !this.skippable) return;
    this.finish("skipped");
  }

  private finish(r: "done" | "skipped"): void {
    const d = this.done;
    this.done = null;
    d?.(r);
  }

  /** A closing page with buttons; resolves with the chosen id. */
  choose(page: Page, buttons: { id: string; label: string }[]): Promise<string> {
    this.el.hidden = false;
    this.done = null;
    this.paint(page);
    clear(this.footer);
    const row = h("div", { class: "menu-list story-choices" });
    for (const b of buttons) row.append(h("button", { "data-test": `story-${b.id}`, onclick: () => this.pick(b.id) }, b.label));
    this.footer.append(row);
    (row.querySelector("button") as HTMLButtonElement | null)?.focus();
    return new Promise((r) => (this.chooser = r));
  }

  private pick(id: string): void {
    const c = this.chooser;
    this.chooser = null;
    this.onSound?.();
    c?.(id);
  }

  hide(): void {
    this.el.hidden = true;
    this.done = null;
    this.chooser = null;
  }

  private paint(p: Page): void {
    clear(this.card);
    this.card.className = `story-card ${p.cls ?? ""}`;
    this.card.style.setProperty("--accent", p.accent ?? "#F2B134");
    // restart the fade-in animation
    void this.card.offsetWidth;
    this.card.classList.add("enter");
    if (p.kicker) this.card.append(h("div", { class: "kicker" }, p.kicker));
    if (p.title) this.card.append(h("h2", {}, p.title));
    if (p.text) this.card.append(h("p", {}, p.text));
    if (p.html) this.card.append(h("div", { class: "story-html", html: p.html }));
  }

  private render(): void {
    const p = this.pages[this.index];
    this.paint(p);
    clear(this.footer);
    const dots = h("div", { class: "story-dots", "aria-label": `Page ${this.index + 1} of ${this.pages.length}` });
    this.pages.forEach((_, i) => dots.append(h("span", { class: i === this.index ? "on" : "" })));
    const last = this.index === this.pages.length - 1;
    this.footer.append(
      this.skippable ? h("button", { class: "ghost", "data-test": "story-skip", onclick: () => this.skip() }, "Skip ⏭") : h("span"),
      dots,
      h("button", { "data-test": "story-next", onclick: () => this.next() }, last ? "Continue ▸" : "Next ▸"),
    );
    (this.footer.querySelector('[data-test="story-next"]') as HTMLButtonElement | null)?.focus();
  }
}
