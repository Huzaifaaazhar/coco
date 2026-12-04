import type { Fragment } from "../systems/arrangement";
import type { Note } from "../systems/melody";
import { chartFromBeats, type Cue } from "../systems/rhythm";

/** Play-along charts. All original: built on the plaza band's two-step and Celestina's motif. */
export interface ChartDef {
  id: string;
  title: string;
  bpm: number;
  cues: Cue[];
  /** Flag set on a pass, and the dialogue that follows (win or lose). */
  passFlag: string;
  after: string;
  npc: string;
}

const bandBeats: [number, Note][] = [
  // bar 1-2: the band's call (the motif, upside down)
  [0, 1], [1, 3], [2, 5], [3, 3],
  [4, 1], [5, 3], [6, 4], [7, 5],
  // bar 3-4: the turn
  [8, 4], [9, 3], [10, 2], [10.5, 3], [11, 4],
  [12, 5], [13, 3], [14, 1], [15, 1],
  // bar 5: the tag everyone in the plaza shouts along to
  [16, 3], [16.5, 3], [17, 5], [18, 4], [19, 1],
];

export const CHARTS: Record<string, ChartDef> = {
  band: {
    id: "band",
    title: "Ruperto's Band · El Paso del Compás",
    bpm: 104,
    cues: chartFromBeats(bandBeats, 104, 4),
    passFlag: "band_played",
    after: "ruperto",
    npc: "ruperto",
  },
};

/** Memory-loom puzzles: fragments listed in the true order; the loom scrambles them. */
export interface ArrangementDef {
  id: string;
  title: string;
  intro: string;
  fragments: Fragment[];
  /** Optional extra fragment, included only if the player holds `item`. Spliced in at `at`. */
  bonus?: { item: string; at: number; fragment: Fragment };
  /** Event fired (as a dialogue hook) when it is solved. */
  solvedEvent: string;
}

export const ARRANGEMENTS: Record<string, ArrangementDef> = {
  rosalba: {
    id: "rosalba",
    title: "Rosalba's Wedding Day",
    intro: "Each offering holds a moment from the same day. Put them back in the order the day was lived — the clues at the bottom of each card will help.",
    fragments: [
      { id: "comb", glyph: "❀", title: "The comb", text: "Her sister braids marigolds into Rosalba's hair. Nobody else is awake yet.", clue: "Before dawn — the roosters haven't started." },
      { id: "candle", glyph: "🕯", title: "The candle", text: "The procession walks to the chapel, everyone carrying a candle against the wind.", clue: "The noon bells ring as they arrive." },
      { id: "ring", glyph: "◯", title: "The ring", text: "Joaquín forgot the ring. He weaves one from a marigold stem on the chapel steps.", clue: "Afternoon. The priest is very patient." },
      { id: "shoes", glyph: "❦", title: "The shoes", text: "In the courtyard the band starts the waltz, and a young guitarist leads it, laughing.", clue: "Evening: the lanterns are being lit." },
    ],
    bonus: {
      item: "offering_veil",
      at: 1,
      fragment: { id: "veil", glyph: "✧", title: "The veil", text: "Her mother pins the lace veil and tucks one petal under it 'for luck, and for me'.", clue: "Morning, after the braiding." },
    },
    solvedEvent: "rosalba:restored",
  },
  celestina: {
    id: "celestina",
    title: "The Night Celestina Wrote Her Song",
    intro: "Severo's drawer held five pieces of one night in 1911. Put Celestina's night back together, from the first note to the last.",
    fragments: [
      { id: "arch", glyph: "⌒", title: "The raising", text: "The whole street raises the Old Arch. Celestina sits on a crate and hums five notes: a question.", clue: "Sunset. The mortar is still wet." },
      { id: "lucho", glyph: "♫", title: "Seven strings", text: "She runs to the luthier's for her new guitarrita: five strings for the question, two for an answer she hasn't found.", clue: "Dusk. The workshop lamps are lit." },
      { id: "plaza", glyph: "♪", title: "The answer", text: "In the plaza, a girl with a trumpet plays something back at her. Celestina writes it down — and writes the girl's name next to it.", clue: "Night. The band is tuning up." },
      { id: "garden", glyph: "❀", title: "The waltz", text: "She plays the question upside down at a wedding, and the bride and groom dance to it.", clue: "Late night. Lanterns everywhere." },
      { id: "archive", glyph: "✉", title: "Safekeeping", text: "Before the night ends she gives her songbook to a young clerk named Severo: 'Keep it until someone from my family comes asking.'", clue: "Almost dawn. The last candle." },
    ],
    solvedEvent: "celestina:restored",
  },
  amalia: {
    id: "amalia",
    title: "What the Quiet Quarter Remembers",
    intro: "Amalia's sewing table. Three stopped things woke for you, and a torn strip of paper was already lying here. Lay them out in the order they happened, and you'll know why the last page is in this street.",
    fragments: [
      { id: "window", glyph: "▢", title: "The window seat", text: "Celestina teaches her little daughter the five notes. Amalia sings them back wrong, and they laugh until the cat leaves the room.", clue: "1929. Amalia's feet don't reach the floor." },
      { id: "clock", glyph: "◷", title: "Ten past four", text: "Celestina, ill, sings her daughter the words on the last page: a goodbye. Amalia says 'stop it' and runs out into the rain.", clue: "A winter morning. Amalia is twenty." },
      { id: "cradle", glyph: "☾", title: "The cradle", text: "Amalia rocks a baby in a yard full of washing and hums her mother's answer, slowly, with no words at all.", clue: "Inés is three weeks old." },
      { id: "tear", glyph: "✂", title: "The torn page", text: "Newly arrived in the City, an old woman finds her mother's songbook in the Archive and tears out the last page, very carefully.", clue: "Amalia is seventy-six — and a spirit." },
    ],
    bonus: {
      item: "memory_skylight_letter",
      at: 2,
      fragment: { id: "letter", glyph: "✉", title: "The roof letter", text: "From the other side of the bridge, Celestina writes to her daughter: 'If they forget my name, let them keep the tune.' The letter waits under a roof tile.", clue: "The first night after the rain." },
    },
    solvedEvent: "amalia:understood",
  },
};
