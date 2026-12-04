import { ACTION_LABELS, DEFAULT_BINDINGS, cloneBindings, keyLabel, rebind, type Action, type Input } from "../core/input";
import { ENDINGS, ENDING_ORDER, type EndingId } from "../systems/endings";
import { defaultSettings, type Settings } from "../systems/save";
import { clear, h } from "./dom";

/** What the title screen shows about saved progress. */
export interface TitleInfo {
  /** One-line summary of the save ("Chapter VIII · Barrio Silencioso — 2h 14m"), or null for none. */
  save: string | null;
  /** A checkpoint before the final choice exists. */
  checkpoint: boolean;
  endings: EndingId[];
}

export interface PauseInfo {
  chapter: string;
  objective: string;
  optional: number;
  playtime: string;
}

export interface MenuHandlers {
  newGame(): void;
  continueGame(): void;
  finalChoice(): void;
  playOpening(): void;
  titleInfo(): TitleInfo;
  pauseInfo(): PauseInfo;
  resume(): void;
  save(): void;
  loadLast(): void;
  quitToTitle(): void;
  settingsChanged(s: Settings): void;
  click(): void;
}

/** Title screen, pause menu, settings, control remapping, credits and the loading screen. */
export class Menus {
  readonly title: HTMLElement;
  readonly overlay: HTMLElement;
  private panel: HTMLElement;
  readonly loading: HTMLElement;
  private loadBar: HTMLElement;
  private loadMsg: HTMLElement;
  private back: (() => void) | null = null;
  private continueBtn!: HTMLButtonElement;
  private finaleBtn!: HTMLButtonElement;
  private saveLine!: HTMLElement;
  private info: TitleInfo = { save: null, checkpoint: false, endings: [] };

  constructor(
    parent: HTMLElement,
    private settings: Settings,
    private input: Input,
    private handlers: MenuHandlers,
  ) {
    this.loadBar = h("div");
    this.loadMsg = h("div", { class: "msg" }, "Lighting the candles…");
    this.loading = h("div", { id: "loading" }, h("div", {}, this.loadMsg, h("div", { class: "bar" }, this.loadBar)));
    this.title = h("div", { id: "title", hidden: true });
    this.panel = h("div", { class: "panel papel-edge" });
    this.overlay = h("div", { class: "overlay", id: "menu", hidden: true, role: "dialog" }, this.panel);
    parent.append(this.title, this.overlay, this.loading);
    this.buildTitle();
  }

  setLoading(fraction: number, msg?: string): void {
    this.loadBar.style.width = `${Math.round(fraction * 100)}%`;
    if (msg) this.loadMsg.textContent = msg;
  }

  hideLoading(): void {
    this.loading.hidden = true;
  }

  private btn(label: string, fn: () => void, attrs: Record<string, string> = {}): HTMLButtonElement {
    return h("button", { ...attrs, onclick: () => (this.handlers.click(), fn()) }, label);
  }

  private buildTitle(): void {
    this.continueBtn = this.btn("Continue", () => this.handlers.continueGame(), { "data-test": "continue" });
    this.finaleBtn = this.btn("Return to the Final Choice", () => this.handlers.finalChoice(), { "data-test": "final-choice" });
    this.saveLine = h("div", { class: "save-line", "data-test": "save-line" });
    this.title.append(
      h(
        "div",
        { class: "logo" },
        h("div", { class: "pre" }, "A story of family & music"),
        h("h1", { html: "Songs Beyond the<br><em>Marigold Bridge</em>" }),
        h("div", { class: "sub" }, "Some songs are only lost until somebody sings them again."),
      ),
      h(
        "div",
        { class: "menu-list" },
        this.continueBtn,
        this.saveLine,
        this.finaleBtn,
        this.btn("New Game", () => this.confirmNewGame(), { "data-test": "new-game" }),
        this.btn("Endings", () => this.openEndings(), { "data-test": "endings" }),
        this.btn("Settings", () => this.openSettings(() => this.closeOverlay())),
        this.btn("Controls", () => this.openControls(() => this.closeOverlay())),
        this.btn("Credits", () => this.openCredits()),
      ),
      h("div", { class: "press" }, "The complete story — from Casa Altamar to the Quiet Quarter and home again"),
      h("div", { class: "foot" }, "All characters, music and art are original. Built with Blender and three.js."),
    );
  }

  showTitle(): void {
    this.info = this.handlers.titleInfo();
    const hasSave = this.info.save !== null;
    this.title.hidden = false;
    this.continueBtn.disabled = !hasSave;
    this.saveLine.textContent = this.info.save ?? "";
    this.saveLine.hidden = !hasSave;
    this.finaleBtn.hidden = !this.info.checkpoint;
    const endings = this.title.querySelector('[data-test="endings"]') as HTMLButtonElement;
    endings.textContent = `Endings · ${this.info.endings.length}/${ENDING_ORDER.length}`;
    (hasSave ? this.continueBtn : (this.title.querySelector('[data-test="new-game"]') as HTMLButtonElement)).focus();
  }

  /** A yes/no question in the overlay. */
  confirm(title: string, text: string, yes: string, onYes: () => void, back: () => void): void {
    this.show(
      title,
      [h("p", {}, text), h("div", { class: "row-actions" }, this.btn(yes, onYes, { "data-test": "confirm-yes" }), this.btn("Cancel", back, { "data-test": "confirm-no" }))],
      back,
    );
    (this.panel.querySelector('[data-test="confirm-no"]') as HTMLButtonElement | null)?.focus();
  }

  private confirmNewGame(): void {
    if (this.info.save === null) return this.handlers.newGame();
    this.confirm(
      "Start a new game?",
      "Your current journey will be replaced. Endings you have already found stay in the Endings gallery.",
      "Start again",
      () => {
        this.closeOverlay();
        this.handlers.newGame();
      },
      () => this.closeOverlay(),
    );
  }

  private openEndings(): void {
    const found = this.info.endings;
    const list = h("div", { class: "endings-grid" });
    for (const id of ENDING_ORDER) {
      const e = ENDINGS[id];
      const has = found.includes(id);
      list.append(
        h(
          "div",
          { class: `ending-card${has ? "" : " locked"}`, style: `--accent:${e.colour}`, "data-test": `ending-${id}` },
          h("h3", {}, has ? e.title : "? ? ?"),
          h("p", {}, has ? e.tagline : e.hint),
          has ? h("p", { class: "closing" }, `“${e.closing}”`) : null,
        ),
      );
    }
    this.show(
      "Endings",
      [
        h("p", {}, `Found ${found.length} of ${ENDING_ORDER.length}. Each ending is earned differently: who you helped, what you remembered, and what you decide to do with the last page.`),
        list,
        h("div", { class: "row-actions" }, this.btn("Watch the opening again", () => (this.closeOverlay(), this.handlers.playOpening())), this.btn("Back", () => this.closeOverlay())),
      ],
      null,
    );
  }

  hideTitle(): void {
    this.title.hidden = true;
  }

  get overlayOpen(): boolean {
    return !this.overlay.hidden;
  }

  closeOverlay(): void {
    this.overlay.hidden = true;
    this.input.captureNext = null;
  }

  /** Esc inside a menu: go back one level. Returns false when at the top. */
  goBack(): boolean {
    if (this.overlay.hidden) return false;
    const b = this.back;
    if (b) b();
    else this.closeOverlay();
    return true;
  }

  private show(title: string, content: HTMLElement[], back: (() => void) | null): void {
    clear(this.panel);
    this.panel.append(h("h2", {}, title), ...content);
    this.overlay.hidden = false;
    this.back = back;
    (this.panel.querySelector("button, input, select") as HTMLElement | null)?.focus();
  }

  openPause(): void {
    const info = this.handlers.pauseInfo();
    this.show(
      "Paused",
      [
        h(
          "div",
          { class: "pause-info", "data-test": "pause-info" },
          h("div", { class: "chapter" }, info.chapter),
          h("div", {}, h("b", {}, "Now: "), info.objective),
          info.optional ? h("div", { class: "optional" }, `${info.optional} optional ${info.optional === 1 ? "task" : "tasks"} still open — see the journal`) : null,
          h("div", { class: "time" }, `Time played: ${info.playtime}`),
        ),
        h(
          "div",
          { class: "menu-list" },
          this.btn("Resume", () => this.handlers.resume(), { "data-test": "resume" }),
          this.btn("Save Game", () => this.handlers.save()),
          this.btn("Load Last Save", () => this.handlers.loadLast()),
          this.btn("Settings", () => this.openSettings(() => this.openPause())),
          this.btn("Controls", () => this.openControls(() => this.openPause())),
          this.btn("Quit to Title", () =>
            this.confirm("Quit to the title screen?", "Your progress is saved automatically, and Continue will bring you back here.", "Quit to title", () => this.handlers.quitToTitle(), () => this.openPause()),
          ),
        ),
      ],
      () => this.handlers.resume(),
    );
  }

  openSettings(back: () => void): void {
    const s = this.settings;
    const changed = () => this.handlers.settingsChanged(s);
    const slider = (label: string, key: "masterVolume" | "musicVolume" | "sfxVolume" | "mouseSensitivity" | "uiScale" | "textScale", min: number, max: number, step: number, pct = false) => {
      const id = "set-" + key;
      const input = h("input", { id, type: "range", min, max, step, value: s[key] });
      const out = h("output", { for: id, class: "val" });
      const show = () => (out.textContent = pct ? `${Math.round(s[key] * 100)}%` : `${s[key].toFixed(2).replace(/0$/, "")}×`);
      show();
      input.addEventListener("input", () => {
        s[key] = Number(input.value);
        show();
        changed();
      });
      return [h("label", { for: id }, label), h("div", { class: "slider" }, input, out)];
    };
    const check = (label: string, key: "invertY" | "reduceMotion" | "highContrast" | "readableFont" | "captions") => {
      const id = "set-" + key;
      const input = h("input", { id, type: "checkbox", checked: s[key] });
      input.addEventListener("change", () => {
        s[key] = input.checked;
        changed();
      });
      return [h("label", { for: id }, label), input];
    };
    const quality = h("select", { id: "set-quality" }, ...(["high", "medium", "low"] as const).map((q) => h("option", { value: q, selected: s.quality === q }, q[0].toUpperCase() + q.slice(1))));
    quality.addEventListener("change", () => {
      s.quality = quality.value as Settings["quality"];
      changed();
    });
    const speed = h("select", { id: "set-text" }, ...[
      ["30", "Relaxed"],
      ["55", "Normal"],
      ["110", "Fast"],
      ["0", "Instant"],
    ].map(([v, l]) => h("option", { value: v, selected: String(s.textSpeed) === v }, l)));
    speed.addEventListener("change", () => {
      s.textSpeed = Number(speed.value);
      changed();
    });
    this.show(
      "Settings",
      [
        h(
          "div",
          { class: "settings-grid" },
          h("h3", { class: "group" }, "Sound"),
          ...slider("Master volume", "masterVolume", 0, 1, 0.05, true),
          ...slider("Music volume", "musicVolume", 0, 1, 0.05, true),
          ...slider("Effects volume", "sfxVolume", 0, 1, 0.05, true),
          ...check("Captions for sounds and music", "captions"),
          h("h3", { class: "group" }, "Reading"),
          h("label", { for: "set-text" }, "Text speed"),
          speed,
          ...slider("Text size", "textScale", 0.85, 1.6, 0.05),
          ...slider("Interface size", "uiScale", 0.8, 1.5, 0.05),
          ...check("Readable font", "readableFont"),
          ...check("High contrast text and panels", "highContrast"),
          h("h3", { class: "group" }, "Camera & motion"),
          ...slider("Mouse / camera sensitivity", "mouseSensitivity", 0.2, 3, 0.1),
          ...check("Invert camera Y", "invertY"),
          ...check("Reduce motion (camera bob and shake, falling petals, UI animation)", "reduceMotion"),
          h("h3", { class: "group" }, "Graphics"),
          h("label", { for: "set-quality" }, "Graphics quality"),
          quality,
        ),
        h(
          "div",
          { class: "row-actions" },
          this.btn("Reset to defaults", () => {
            const d = defaultSettings();
            Object.assign(s, { ...d, bindings: s.bindings, quality: s.quality });
            changed();
            this.openSettings(back);
          }),
          this.btn("Back", back),
        ),
      ],
      back,
    );
  }

  openControls(back: () => void): void {
    const table = h("table", { class: "bind-table" });
    const render = () => {
      clear(table);
      for (const action of Object.keys(ACTION_LABELS) as Action[]) {
        const row = h("tr", {}, h("td", {}, ACTION_LABELS[action]));
        for (let slot = 0; slot < 2; slot++) {
          const code = this.settings.bindings[action][slot];
          const b = h("button", { "aria-label": `${ACTION_LABELS[action]} key ${slot + 1}: ${keyLabel(code)}` }, keyLabel(code));
          b.addEventListener("click", () => {
            b.textContent = "Press a key…";
            b.classList.add("listening");
            this.input.captureNext = (c) => {
              if (c !== "Escape") {
                this.settings.bindings = rebind(this.settings.bindings, action, slot, c);
                this.handlers.settingsChanged(this.settings);
              }
              render();
            };
          });
          row.append(h("td", {}, b));
        }
        table.append(row);
      }
    };
    render();
    this.show(
      "Controls",
      [
        h("p", {}, "Click a key to rebind it, then press the new key (Esc cancels). Each action can have two keys. The mouse orbits the camera — click the game to capture it, or drag."),
        table,
        h(
          "div",
          { class: "row-actions" },
          this.btn("Reset to defaults", () => {
            this.settings.bindings = cloneBindings(DEFAULT_BINDINGS);
            this.handlers.settingsChanged(this.settings);
            render();
          }),
          this.btn("Back", back),
        ),
      ],
      back,
    );
  }

  private openCredits(): void {
    this.show(
      "Credits",
      [
        h(
          "div",
          { class: "credits" },
          h("p", {}, "Songs Beyond the Marigold Bridge — the complete story in three parts."),
          h("p", {}, "Story, characters, music and art are original to this project and inspired only by the broad traditions of honouring family and memory with music, marigolds and candlelight."),
          h("p", {}, "Characters were modelled, rigged and animated procedurally in Blender. The world is built in three.js; all music and sound is synthesised live with the Web Audio API."),
          h("p", {}, "The Altamar family: Nico, Abuela Inés, Amalia and Celestina. With Don Teo, Paloma, Warden Ofelio, Marisol, Lucho, Doña Quica, Maestro Ruperto, Chela, Rosalba, Pita, Archivist Severo and the Quiet Ones."),
        ),
        h("div", { class: "row-actions" }, this.btn("Back", () => this.closeOverlay())),
      ],
      null,
    );
  }
}
