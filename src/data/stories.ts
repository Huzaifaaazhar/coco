import type { Condition } from "../systems/conditions";

/**
 * Character stories for the journal: what each person was carrying, and what
 * changed because of Nico. Each beat appears once its condition holds.
 */
export interface CharacterStory {
  id: string;
  name: string;
  /** When the story first appears in the journal. */
  start: Condition;
  beats: { cond?: Condition; text: string }[];
  /** When this holds, the story is marked as resolved. */
  resolved: Condition;
}

export const STORIES: CharacterStory[] = [
  {
    id: "ines",
    name: "Abuela Inés",
    start: { flag: "talked_abuela" },
    beats: [
      { text: "She remembers the shape of the family song but not its notes. Celestina's portrait has been fading from the top of the ofrenda all year." },
      { cond: { flag: "final_choice_made" }, text: "She sat up all night by the ofrenda, waiting for you to come home." },
      { cond: { flag: "game_complete" }, text: "She has heard the whole song — and learned that the lullaby she half-remembers was her own mother's answer." },
    ],
    resolved: { flag: "game_complete" },
  },
  {
    id: "marisol",
    name: "Marisol",
    start: { flag: "met_marisol" },
    beats: [
      { text: "A spirit singer who lost a verse of her own song on the rooftops of the Petal Landing." },
      { cond: { flag: "marisol_restored" }, text: "You brought the verse back. Together with Warden Ofelio's half, it became the Welcome Chime." },
    ],
    resolved: { flag: "marisol_restored" },
  },
  {
    id: "lucho",
    name: "Lucho the luthier",
    start: { flag: "met_lucho" },
    beats: [
      { text: "He promised his daughter Amparo a guitar and never finished it. He can't remember the tuning he made for her." },
      { cond: { flag: "lucho_pegs_given" }, text: "You found the three tuning pegs, and he gave your guitarrita two new strings." },
      { cond: { flag: "lucho_restored" }, text: "You played the Luthier's Tuning on Amparo's guitar. It is finished at last." },
    ],
    resolved: { flag: "lucho_restored" },
  },
  {
    id: "quica",
    name: "Doña Quica",
    start: { flag: "met_quica" },
    beats: [
      { text: "A pastry seller who trades in favours and knows every rooftop in the City." },
      { cond: { flag: "quica_sneaked", notFlag: "quica_forgiven" }, text: "You took her ebony peg behind her back. She noticed." },
      { cond: { flag: "quica_forgiven" }, text: "You came back and apologised for taking the peg. She forgave you — loudly." },
      { cond: { flag: "quica_told_skylight" }, text: "She told you about the letter hidden on the Archive roof." },
    ],
    resolved: { any: [{ flag: "quica_forgiven" }, { flag: "quica_sung" }, { flag: "quica_asked_song" }] },
  },
  {
    id: "ruperto",
    name: "Maestro Ruperto & Chela",
    start: { flag: "met_ruperto" },
    beats: [
      { text: "The Plaza band's most famous tune has Ruperto's name on it. Chela, the trumpeter who quit, says it was never his." },
      { cond: { flag: "ruperto_confronted" }, text: "You brought him Chela's trumpet mute, and he had to face what he'd done." },
      { cond: { flag: "chela_returned" }, text: "He told the truth. Chela came back down from the rooftops to play her answer in the plaza." },
      { cond: { flag: "ruperto_secret", notFlag: "chela_returned" }, text: "You agreed to keep his secret. The tune is played carefully now — but Chela is still alone up on the roofs." },
    ],
    resolved: { any: [{ flag: "chela_returned" }, { flag: "ruperto_secret" }] },
  },
  {
    id: "rosalba",
    name: "Rosalba",
    start: { flag: "met_rosalba" },
    beats: [
      { text: "A gardener fading away because she can no longer remember her own wedding day." },
      { cond: { flag: "rosalba_restored" }, text: "You wove her offerings back into the day, and she remembered the waltz — and the guitarist who played it: Celestina." },
    ],
    resolved: { flag: "rosalba_restored" },
  },
  {
    id: "pita",
    name: "Pita the courier",
    start: { flag: "met_pita" },
    beats: [
      { text: "Pita dropped three letters for the living among the bridges." },
      { cond: { flag: "letters_delivered" }, text: "You found every letter. They will arrive as dreams on the other side." },
    ],
    resolved: { flag: "letters_delivered" },
  },
  {
    id: "severo",
    name: "Archivist Severo",
    start: { flag: "met_severo" },
    beats: [
      { text: "Keeper of the Archive of the Forgotten. Lets no one in without three Seals of Remembrance." },
      { cond: { flag: "severo_drawer" }, text: "He locked Celestina's memory away ninety years ago, at her own request, and forgot why." },
      { cond: { flag: "severo_joins" }, text: "He came with you through the last door. 'I owe her a page.'" },
      { cond: { flag: "severo_vouched" }, text: "He told Amalia what he'd never said: that he filed her torn page without once asking why." },
    ],
    resolved: { flag: "part2_complete" },
  },
  {
    id: "celestina",
    name: "Celestina Altamar",
    start: { flag: "met_celestina" },
    beats: [
      { text: "Your great-great-grandmother, who wrote the family song. She waits at the gate of the Quiet Quarter, going grey from the edges in, because the family kept her tune and lost her words." },
      { cond: { flag: "duet_done" }, text: "She taught you how the song ends: the question, the answer and the lullaby, twelve notes for three generations." },
      { cond: { flag: "reconciled" }, text: "Her daughter came up the hill. After fifty years, they talked." },
      { cond: { flag: "final_choice_made", notFlag: "reconciled" }, text: "Her daughter didn't come. She played you to the edge of the Quarter anyway." },
    ],
    resolved: { flag: "final_choice_made" },
  },
  {
    id: "amalia",
    name: "Amalia Altamar",
    start: { flag: "met_amalia" },
    beats: [
      { text: "Your great-grandmother, Abuela Inés's mother. She tore the last page out of her mother's songbook and asked the City to keep it quiet." },
      { cond: { flag: "amalia_woven" }, text: "In 1945 her mother sang her a goodbye. Amalia ran out into the rain, and came back too late to answer." },
      { cond: { flag: "nana_played" }, text: "You played her own lullaby back to her. She hummed along." },
      { cond: { flag: "amalia_letter" }, text: "You gave her the letter from the Archive roof: 'A tune finds its way home on its own.'" },
      { cond: { flag: "reconciled" }, text: "She walked up to the gate and made peace with her mother." },
      { cond: { flag: "amalia_talked", notFlag: "amalia_walks" }, text: "She wasn't ready to go up to the gate." },
    ],
    resolved: { any: [{ flag: "reconciled" }, { flag: "final_choice_made" }] },
  },
];
