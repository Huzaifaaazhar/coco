import type { Note } from "./melody";

/** One cue in a rhythm chart: play `note` at `t` seconds after the count-in. */
export interface Cue {
  t: number;
  note: Note;
}

export type Judgement = "perfect" | "good" | "miss" | "wrong";

export interface RhythmResult {
  hits: number;
  perfect: number;
  misses: number;
  total: number;
  /** 0..1, with perfect hits worth a little more than good ones. */
  score: number;
  passed: boolean;
}

/**
 * Play-along challenge: cues scroll toward a hit line and the player plucks
 * the matching string in time. Timing windows are generous (it is a story
 * game, not a rhythm game), and `tempo` can be lowered after a failure so
 * every player can get through.
 */
export class RhythmChallenge {
  readonly cues: Cue[];
  private judged: (Judgement | null)[];
  time = 0;
  finished = false;

  constructor(
    chart: Cue[],
    /** 1 = normal speed; 0.75 = the band slows down for you. */
    readonly tempo = 1,
    readonly passMark = 0.7,
    readonly perfectWindow = 0.12,
    readonly goodWindow = 0.28,
  ) {
    this.cues = chart.map((c) => ({ t: c.t / tempo, note: c.note }));
    this.judged = this.cues.map(() => null);
  }

  get duration(): number {
    return (this.cues[this.cues.length - 1]?.t ?? 0) + this.goodWindow + 0.6;
  }

  judgement(i: number): Judgement | null {
    return this.judged[i];
  }

  /** Advance the clock; cues that slip past the window become misses. Returns newly missed indices. */
  update(dt: number): number[] {
    if (this.finished) return [];
    this.time += dt;
    const missed: number[] = [];
    this.cues.forEach((c, i) => {
      if (this.judged[i] === null && this.time > c.t + this.goodWindow) {
        this.judged[i] = "miss";
        missed.push(i);
      }
    });
    if (this.time >= this.duration) this.finished = true;
    return missed;
  }

  /**
   * The player plucked `note` now. Judges the nearest unjudged cue inside the
   * good window: the right string is a hit, the wrong one counts against
   * that cue. Plucks with no cue nearby are ignored (no penalty for noodling).
   */
  input(note: Note): { index: number; judgement: Judgement } | null {
    if (this.finished) return null;
    let best = -1;
    let bestD = Infinity;
    this.cues.forEach((c, i) => {
      if (this.judged[i] !== null) return;
      const d = Math.abs(c.t - this.time);
      if (d <= this.goodWindow && d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (best < 0) return null;
    const j: Judgement = this.cues[best].note !== note ? "wrong" : bestD <= this.perfectWindow ? "perfect" : "good";
    this.judged[best] = j;
    return { index: best, judgement: j };
  }

  result(): RhythmResult {
    const total = this.cues.length;
    const perfect = this.judged.filter((j) => j === "perfect").length;
    const good = this.judged.filter((j) => j === "good").length;
    const hits = perfect + good;
    const score = total ? (perfect + good * 0.85) / total : 0;
    return { hits, perfect, misses: total - hits, total, score, passed: score >= this.passMark };
  }
}

/** Build a chart from a phrase of [beat, note] pairs at a given tempo (beats per minute). */
export function chartFromBeats(beats: [number, Note][], bpm: number, countIn = 4): Cue[] {
  const spb = 60 / bpm;
  return beats.map(([b, note]) => ({ t: (b + countIn) * spb, note }));
}
