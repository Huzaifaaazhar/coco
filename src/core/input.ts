/**
 * Remappable keyboard + mouse input. Actions are bound to KeyboardEvent.code
 * values (layout independent); every action may have up to two keys.
 */
export type Action =
  | "forward"
  | "back"
  | "left"
  | "right"
  | "run"
  | "jump"
  | "interact"
  | "instrument"
  | "note1"
  | "note2"
  | "note3"
  | "note4"
  | "note5"
  | "journal"
  | "pause"
  | "camLeft"
  | "camRight"
  | "camUp"
  | "camDown";

export type Bindings = Record<Action, string[]>;

export const ACTION_LABELS: Record<Action, string> = {
  forward: "Move forward",
  back: "Move back",
  left: "Move left",
  right: "Move right",
  run: "Run (hold)",
  jump: "Jump",
  interact: "Interact / continue",
  instrument: "Raise / lower guitarrita",
  note1: "Note 1 (string I)",
  note2: "Note 2 (string II)",
  note3: "Note 3 (string III)",
  note4: "Note 4 (string IV)",
  note5: "Note 5 (string V)",
  journal: "Journal",
  pause: "Pause menu",
  camLeft: "Turn camera left",
  camRight: "Turn camera right",
  camUp: "Tilt camera up",
  camDown: "Tilt camera down",
};

export const DEFAULT_BINDINGS: Bindings = {
  forward: ["KeyW", "ArrowUp"],
  back: ["KeyS", "ArrowDown"],
  left: ["KeyA"],
  right: ["KeyD"],
  run: ["ShiftLeft", "ShiftRight"],
  jump: ["Space"],
  interact: ["KeyE", "Enter"],
  instrument: ["KeyF"],
  note1: ["Digit1", "KeyJ"],
  note2: ["Digit2", "KeyK"],
  note3: ["Digit3", "KeyL"],
  note4: ["Digit4", "Semicolon"],
  note5: ["Digit5", "Quote"],
  journal: ["Tab", "KeyI"],
  pause: ["Escape", "KeyP"],
  camLeft: ["ArrowLeft", "KeyQ"],
  camRight: ["ArrowRight", "KeyR"],
  camUp: ["PageUp"],
  camDown: ["PageDown"],
};

export function cloneBindings(b: Bindings): Bindings {
  const out = {} as Bindings;
  for (const k of Object.keys(DEFAULT_BINDINGS) as Action[]) out[k] = [...(b[k] ?? DEFAULT_BINDINGS[k])];
  return out;
}

/**
 * Bind `code` to `action` in `slot` (0 = primary, 1 = secondary). A key can
 * only drive one action, so it is removed from any other action first.
 */
export function rebind(b: Bindings, action: Action, slot: number, code: string): Bindings {
  const out = cloneBindings(b);
  for (const k of Object.keys(out) as Action[]) out[k] = out[k].filter((c) => c !== code);
  const keys = out[action];
  if (slot >= keys.length) keys.push(code);
  else keys[slot] = code;
  out[action] = keys.slice(0, 2);
  return out;
}

export function keyLabel(code: string | undefined): string {
  if (!code) return "—";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  const map: Record<string, string> = {
    Space: "Space",
    ShiftLeft: "Shift",
    ShiftRight: "R-Shift",
    ArrowUp: "↑",
    ArrowDown: "↓",
    ArrowLeft: "←",
    ArrowRight: "→",
    Escape: "Esc",
    Enter: "Enter",
    Tab: "Tab",
    Semicolon: ";",
    Quote: "'",
    PageUp: "PgUp",
    PageDown: "PgDn",
    ControlLeft: "Ctrl",
    AltLeft: "Alt",
  };
  return map[code] ?? code;
}

/** Live input state. Attach once to the window; read per frame. */
export class Input {
  bindings: Bindings;
  private down = new Set<string>();
  private pressedThisFrame = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  wheel = 0;
  private dragging = false;
  pointerLocked = false;
  /** When set, the next key press is captured (used by the rebinding UI). */
  captureNext: ((code: string) => void) | null = null;
  enabled = true;

  constructor(
    bindings: Bindings,
    private canvas: HTMLElement,
  ) {
    this.bindings = cloneBindings(bindings);
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", () => this.down.clear());
    canvas.addEventListener("mousedown", this.onMouseDown);
    window.addEventListener("mouseup", () => (this.dragging = false));
    window.addEventListener("mousemove", this.onMouseMove);
    canvas.addEventListener("wheel", (e) => (this.wheel += Math.sign(e.deltaY)), { passive: true });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener("pointerlockchange", () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    });
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.captureNext) {
      e.preventDefault();
      const cb = this.captureNext;
      this.captureNext = null;
      cb(e.code);
      return;
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    // keep Tab / Space / arrows from moving browser focus or scrolling
    if (this.isBound(e.code)) e.preventDefault();
    if (!this.down.has(e.code)) this.pressedThisFrame.add(e.code);
    this.down.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.down.delete(e.code);
  };

  private onMouseDown = (e: MouseEvent) => {
    if (e.button === 2 || e.button === 0) this.dragging = true;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.pointerLocked || this.dragging) {
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    }
  };

  requestPointerLock(): void {
    this.canvas.requestPointerLock?.()?.catch?.(() => undefined);
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  private isBound(code: string): boolean {
    for (const keys of Object.values(this.bindings)) if (keys.includes(code)) return true;
    return false;
  }

  held(action: Action): boolean {
    if (!this.enabled) return false;
    return this.bindings[action].some((c) => this.down.has(c));
  }

  pressed(action: Action): boolean {
    if (!this.enabled) return false;
    return this.bindings[action].some((c) => this.pressedThisFrame.has(c));
  }

  /** Simulate a key tap (used by on-screen buttons such as the note bar). */
  tap(action: Action): void {
    const code = this.bindings[action][0];
    if (code) this.pressedThisFrame.add(code);
  }

  /** Call at the end of every frame. */
  endFrame(): void {
    this.pressedThisFrame.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
  }

  releaseAll(): void {
    this.down.clear();
    this.pressedThisFrame.clear();
  }
}
