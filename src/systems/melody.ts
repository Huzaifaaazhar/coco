/** Notes are 1..7 — the strings of the guitarrita (five at first; Lucho adds two high strings in the City). */
export type Note = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Melody {
  id: string;
  name: string;
  notes: Note[];
  description: string;
}

/** Remembers the most recent notes and recognises melodies at the end of the stream. */
export class NoteBuffer {
  private notes: { note: Note; time: number }[] = [];

  constructor(
    private capacity = 16,
    /** Max gap between consecutive notes (s) for them to count as one phrase. */
    private maxGap = 3,
  ) {}

  push(note: Note, time: number): void {
    const last = this.notes[this.notes.length - 1];
    if (last && time - last.time > this.maxGap) this.notes = [];
    this.notes.push({ note, time });
    if (this.notes.length > this.capacity) this.notes.shift();
  }

  clear(): void {
    this.notes = [];
  }

  get recent(): Note[] {
    return this.notes.map((n) => n.note);
  }

  /** True when the buffer ends with exactly the melody's notes. */
  endsWith(melody: readonly Note[]): boolean {
    if (melody.length === 0 || this.notes.length < melody.length) return false;
    const tail = this.notes.slice(-melody.length);
    return tail.every((n, i) => n.note === melody[i]);
  }

  /** How many of the melody's leading notes the end of the buffer currently matches. */
  progress(melody: readonly Note[]): number {
    const rec = this.recent;
    for (let k = Math.min(melody.length, rec.length); k > 0; k--) {
      const tail = rec.slice(-k);
      if (tail.every((n, i) => n === melody[i])) return k;
    }
    return 0;
  }
}

export type LessonPhase = "demo" | "listen" | "success" | "retry";

export interface LessonEvents {
  onDemoNote?: (note: Note, index: number) => void;
  onPhase?: (phase: LessonPhase) => void;
  onCorrect?: (index: number) => void;
  onMistake?: (expected: Note, got: Note) => void;
}

/**
 * Call-and-response teaching: the teacher plays the phrase, then the player
 * repeats it note by note. A wrong note replays the demonstration.
 */
export class MelodyLesson {
  phase: LessonPhase = "demo";
  private timer = 0;
  private demoIndex = 0;
  private inputIndex = 0;
  attempts = 0;

  constructor(
    readonly melody: Melody,
    private events: LessonEvents = {},
    private noteInterval = 0.55,
    private lead = 0.9,
  ) {
    this.timer = -this.lead;
    this.events.onPhase?.("demo");
  }

  get expectedIndex(): number {
    return this.inputIndex;
  }

  get demoPosition(): number {
    return this.demoIndex;
  }

  update(dt: number): void {
    if (this.phase === "demo") {
      this.timer += dt;
      const n = this.melody.notes.length;
      while (this.demoIndex < n && this.timer >= this.demoIndex * this.noteInterval) {
        this.events.onDemoNote?.(this.melody.notes[this.demoIndex], this.demoIndex);
        this.demoIndex++;
      }
      // hand over to the player once the last demo note has had time to ring
      if (this.demoIndex >= n && this.timer >= (n - 0.4) * this.noteInterval) this.setPhase("listen");
    } else if (this.phase === "retry") {
      this.timer += dt;
      if (this.timer > 1.0) this.restartDemo();
    }
  }

  /** Force the end of the demo (used when the update loop is not ticking timers). */
  finishDemo(): void {
    if (this.phase === "demo") this.setPhase("listen");
  }

  input(note: Note): boolean {
    if (this.phase !== "listen") return false;
    const expected = this.melody.notes[this.inputIndex];
    if (note === expected) {
      this.events.onCorrect?.(this.inputIndex);
      this.inputIndex++;
      if (this.inputIndex >= this.melody.notes.length) this.setPhase("success");
      return true;
    }
    this.attempts++;
    this.events.onMistake?.(expected, note);
    this.timer = 0;
    this.setPhase("retry");
    return false;
  }

  replay(): void {
    if (this.phase === "listen" || this.phase === "retry") this.restartDemo();
  }

  private restartDemo(): void {
    this.demoIndex = 0;
    this.inputIndex = 0;
    this.timer = -this.lead;
    this.setPhase("demo");
  }

  private setPhase(p: LessonPhase): void {
    this.phase = p;
    this.events.onPhase?.(p);
  }
}
