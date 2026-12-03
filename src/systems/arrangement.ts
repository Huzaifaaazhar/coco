/**
 * Memory-fragment arrangement: put the pieces of a remembered event in the
 * order it happened. The player swaps cards, then asks to check: correctly
 * placed cards lock (so progress is never lost), and a hint can place one
 * more card for them. Every arrangement can therefore always be finished.
 */
export interface Fragment {
  id: string;
  title: string;
  text: string;
  /** Short clue printed on the card (time of day, a sound, a detail). */
  clue: string;
  glyph: string;
}

export class Arrangement {
  /** Current order, as indices into `fragments`. */
  order: number[];
  locked: boolean[];
  checks = 0;
  hintsUsed = 0;

  constructor(
    readonly fragments: Fragment[],
    /** Scrambled starting order (indices); the solution is 0..n-1. */
    start?: number[],
  ) {
    const n = fragments.length;
    this.order = start && start.length === n ? [...start] : scramble(n);
    this.locked = new Array(n).fill(false);
  }

  get size(): number {
    return this.fragments.length;
  }

  fragmentAt(slot: number): Fragment {
    return this.fragments[this.order[slot]];
  }

  /** Swap two slots. Locked slots never move. */
  swap(a: number, b: number): boolean {
    if (a === b || this.locked[a] || this.locked[b]) return false;
    if (a < 0 || b < 0 || a >= this.size || b >= this.size) return false;
    [this.order[a], this.order[b]] = [this.order[b], this.order[a]];
    return true;
  }

  /** Lock every correctly placed slot; returns how many are correct. */
  check(): number {
    this.checks++;
    let correct = 0;
    this.order.forEach((f, slot) => {
      if (f === slot) {
        this.locked[slot] = true;
        correct++;
      }
    });
    return correct;
  }

  get solved(): boolean {
    return this.order.every((f, slot) => f === slot);
  }

  /** Move the first misplaced fragment into its slot and lock it. Returns the slot, or -1 when solved. */
  hint(): number {
    const slot = this.order.findIndex((f, s) => f !== s);
    if (slot < 0) return -1;
    const from = this.order.indexOf(slot);
    [this.order[slot], this.order[from]] = [this.order[from], this.order[slot]];
    this.locked[slot] = true;
    this.hintsUsed++;
    return slot;
  }
}

/** Deterministic derangement-ish shuffle so no card starts in its own slot. */
export function scramble(n: number): number[] {
  if (n < 2) return [...Array(n).keys()];
  const out = [...Array(n).keys()];
  // rotate by one, then swap a middle pair: never the identity, never trivial
  out.push(out.shift()!);
  if (n > 3) [out[1], out[n - 2]] = [out[n - 2], out[1]];
  for (let i = 0; i < n; i++) if (out[i] === i) [out[i], out[(i + 1) % n]] = [out[(i + 1) % n], out[i]];
  return out;
}
