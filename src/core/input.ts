/**
 * Remappable keyboard + mouse input, plus a fixed standard-layout gamepad
 * mapping. Actions are bound to KeyboardEvent.code values (layout
 * independent); every action may have up to two keys.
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
  | "note6"
  | "note7"
  | "hint"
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
  note6: "Note 6 (high string VI)",
  note7: "Note 7 (high string VII)",
  hint: "Ask for a hint",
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
  note6: ["Digit6", "BracketLeft"],
  note7: ["Digit7", "BracketRight"],
  hint: ["KeyH"],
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
    BracketLeft: "[",
    BracketRight: "]",
    PageUp: "PgUp",
    PageDown: "PgDn",
    ControlLeft: "Ctrl",
    AltLeft: "Alt",
  };
  return map[code] ?? code;
}

/**
 * Standard gamepad layout (Xbox naming): buttons are "Pad<index>", stick
 * directions are "PadLX-", "PadLX+", "PadLY-", "PadLY+". The d-pad both moves
 * and plays strings 1–4, so the instrument and dialogue choices work without
 * a keyboard.
 */
export const PAD_MAP: Partial<Record<Action, string[]>> = {
  forward: ["PadLY-", "Pad12"],
  back: ["PadLY+", "Pad13"],
  left: ["PadLX-", "Pad14"],
  right: ["PadLX+", "Pad15"],
  run: ["Pad5", "Pad10"],
  jump: ["Pad0"],
  interact: ["Pad2"],
  instrument: ["Pad4"],
  note1: ["Pad14"],
  note2: ["Pad12"],
  note3: ["Pad15"],
  note4: ["Pad13"],
  note5: ["Pad3"],
  note6: ["Pad6"],
  note7: ["Pad7"],
  hint: ["Pad3"],
  journal: ["Pad8"],
  pause: ["Pad9"],
};

export const PAD_LABELS: Record<string, string> = {
  Pad0: "A",
  Pad1: "B",
  Pad2: "X",
  Pad3: "Y",
  Pad4: "LB",
  Pad5: "RB",
  Pad6: "LT",
  Pad7: "RT",
  Pad8: "View",
  Pad9: "Menu",
  Pad10: "LS",
  Pad12: "D↑",
  Pad13: "D↓",
  Pad14: "D←",
  Pad15: "D→",
};

const DEADZONE = 0.35;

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
  /** Pad "codes" currently held / newly pressed this frame. */
  private padDown = new Set<string>();
  private padPressed = new Set<string>();
  /** True once any gamepad input has been seen; the HUD then shows pad glyphs. */
  padActive = false;
  /** Right stick, already scaled to look like mouse movement. */
  padLook = { x: 0, y: 0 };
  /** Left stick magnitude 0..1 (full tilt runs). */
  padMove = 0;
  /** Injected in tests; defaults to navigator.getGamepads. */
  getPads: () => (Gamepad | null)[] = () => (typeof navigator !== "undefined" && navigator.getGamepads ? [...navigator.getGamepads()] : []);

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

  /** Read the first connected gamepad. Call once per frame, before reading actions. */
  pollGamepad(): void {
    let pad: Gamepad | null = null;
    try {
      pad = this.getPads().find((p) => p && p.connected) ?? null;
    } catch {
      pad = null;
    }
    const now = new Set<string>();
    this.padLook.x = this.padLook.y = 0;
    this.padMove = 0;
    if (pad) {
      pad.buttons.forEach((b, i) => {
        if (b && (b.pressed || b.value > 0.5)) now.add(`Pad${i}`);
      });
      const [lx = 0, ly = 0, rx = 0, ry = 0] = pad.axes;
      if (lx < -DEADZONE) now.add("PadLX-");
      if (lx > DEADZONE) now.add("PadLX+");
      if (ly < -DEADZONE) now.add("PadLY-");
      if (ly > DEADZONE) now.add("PadLY+");
      this.padMove = Math.min(1, Math.hypot(lx, ly));
      const dz = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
      this.padLook.x = dz(rx);
      this.padLook.y = dz(ry);
      if (now.size || this.padLook.x || this.padLook.y) this.padActive = true;
    }
    for (const c of now) if (!this.padDown.has(c)) this.padPressed.add(c);
    this.padDown = now;
  }

  /** True on the frame a raw pad code (e.g. "Pad0") went down — used for menu navigation. */
  padTapped(code: string): boolean {
    return this.padPressed.has(code);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    this.padActive = false;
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
    if (action === "run" && this.padMove > 0.92) return true;
    return this.bindings[action].some((c) => this.down.has(c)) || (PAD_MAP[action]?.some((c) => this.padDown.has(c)) ?? false);
  }

  pressed(action: Action): boolean {
    if (!this.enabled) return false;
    return this.bindings[action].some((c) => this.pressedThisFrame.has(c)) || (PAD_MAP[action]?.some((c) => this.padPressed.has(c)) ?? false);
  }

  /** Keyboard-only press (pad buttons ignored): for places where the pad uses those buttons for something else. */
  keyPressed(action: Action): boolean {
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
    this.padPressed.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheel = 0;
  }

  releaseAll(): void {
    this.down.clear();
    this.pressedThisFrame.clear();
    this.padPressed.clear();
  }
}
