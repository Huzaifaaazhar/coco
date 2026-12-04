import { ITEMS } from "../data/items";
import type { GameState } from "./state";
import type { KeyValueStore } from "./save";

/**
 * The five endings. Which one you reach depends on whether Amalia made peace
 * with her mother (her trust, earned through the optional letter, the
 * lullaby and Severo) and on what Nico decides to do with the last page.
 * None of them is a "bad" ending: they are different ways a family keeps a song.
 */
export type EndingId = "whole" | "street" | "keep" | "take" | "leave";

export interface Ending {
  id: EndingId;
  title: string;
  /** One line under the title. */
  tagline: string;
  /** Storybook pages shown over the ending scene. */
  beats: string[];
  closing: string;
  /** Shown in the endings gallery while this ending is still locked. */
  hint: string;
  /** Accent colour for the storybook. */
  colour: string;
  /** Does Amalia's portrait go on the ofrenda? */
  amaliaFrame: boolean;
}

export const ENDINGS: Record<EndingId, Ending> = {
  whole: {
    id: "whole",
    title: "Sing It Whole",
    tagline: "The question, the answer and the lullaby — and, at last, the words.",
    beats: [
      "Nico played it at the ofrenda as the sun came up: the question, the answer, the lullaby. Then, slowly, the words.",
      "Abuela Inés listened with her eyes shut. At 'and I'll be the answer' she began to hum along, low and slow, the shape she had always known — and for the first time she knew whose it was.",
      "She cried, because it was allowed. Then she put far too much cinnamon in the chocolate, because some things should never change.",
      "In the top frame of the ofrenda, Celestina was laughing again. Beside her, in a frame nobody remembered buying, Amalia was pretending not to.",
    ],
    closing: "Some songs are goodbyes. Sung whole, they turn out to be answers.",
    hint: "Help mother and daughter make peace, then bring every word home to Abuela.",
    colour: "#F2B134",
    amaliaFrame: true,
  },
  street: {
    id: "street",
    title: "A Song for the Whole Street",
    tagline: "A family song, given away at dawn.",
    beats: [
      "By sunrise half the Calle de las Velas was around the fountain in its slippers, holding candles nobody needed any more.",
      "Nico played the whole song, and Don Teo read the words off the page, too loud and too fast, and the street sang them back — wrong, then right.",
      "Paloma's daughter copied them onto the back of a flyer. By the next year they were painted inside the Old Arch.",
      "Abuela Inés stood at the back in her shawl and sang the low part, the lullaby, which nobody else knew. That part stayed hers.",
    ],
    closing: "A family song, given away, comes back larger.",
    hint: "Help mother and daughter make peace, then share the page with everyone.",
    colour: "#FF9A1F",
    amaliaFrame: true,
  },
  keep: {
    id: "keep",
    title: "New Words",
    tagline: "The old words stay with the ones who wrote them.",
    beats: [
      "Nico played Abuela the whole song without its old words. Then he played it again and sang new ones he'd made on the bridge home — clumsy, true, and rhyming corazón with corazón.",
      "Abuela laughed until she had to sit down. Then she made him teach her, line by line.",
      "Far away, in a street that wasn't quiet any more, Celestina finally heard Amalia sing the page aloud, start to finish, a little flat.",
      "On the ofrenda: two frames side by side, and between them a folded page in Nico's handwriting.",
    ],
    closing: "Every generation gets to answer the question in its own words.",
    hint: "Help mother and daughter make peace, then leave the page with them.",
    colour: "#8BE0B0",
    amaliaFrame: true,
  },
  take: {
    id: "take",
    title: "Sung Without Her",
    tagline: "The song came home. Not everyone came with it.",
    beats: [
      "Nico played the whole song at the ofrenda and read the words off a page that still smelled of a sewing box.",
      "Abuela held it as if it might break. 'Mamá never sang this,' she said. 'Why did she never sing this?' Nico didn't know how to tell her.",
      "The song was whole. In the City, at the bottom of a pale street, one window stayed grey.",
      "Every year after, on this night, Nico played the lullaby once more — slower, lower — in case it carried.",
    ],
    closing: "A song can be saved and still be waiting for someone.",
    hint: "If Amalia won't come to the gate, take the page home without her blessing.",
    colour: "#7FA7FF",
    amaliaFrame: false,
  },
  leave: {
    id: "leave",
    title: "The Unfinished Song",
    tagline: "Twelve notes, and a silence where the words will go.",
    beats: [
      "Nico played the notes at the ofrenda, all twelve, and stopped where the words should have begun.",
      "'There were words?' Abuela asked. 'Somewhere safe,' Nico said. 'Somebody's still getting ready to sing them.'",
      "Abuela nodded as though that made perfect sense. In this family, it did.",
      "In the Quiet Quarter, Amalia smoothed a page flat on her sewing table and read the first line aloud, to nobody, to practise.",
    ],
    closing: "Some songs finish later. That is allowed too.",
    hint: "If Amalia won't come to the gate, leave the page with her until she's ready.",
    colour: "#C3B2EE",
    amaliaFrame: false,
  },
};

export const ENDING_ORDER: EndingId[] = ["whole", "street", "keep", "take", "leave"];

const CHOICE_TO_ENDING: [string, EndingId][] = [
  ["choice_home", "whole"],
  ["choice_street", "street"],
  ["choice_keep", "keep"],
  ["choice_take", "take"],
  ["choice_leave", "leave"],
];

/** The ending the current state leads to, or null before the final choice. */
export function resolveEnding(state: Pick<GameState, "has">): EndingId | null {
  for (const [flag, id] of CHOICE_TO_ENDING) if (state.has(flag)) return id;
  return null;
}

/** Family memories and recovered memories found, out of all of them. */
export function memoryTally(state: Pick<GameState, "hasItem">): { found: number; total: number } {
  const all = Object.values(ITEMS).filter((i) => i.kind === "memory" || i.kind === "echo");
  return { found: all.filter((i) => state.hasItem(i.id)).length, total: all.length };
}

/**
 * Epilogue cards: what became of everyone Nico met, shaped by what he did for
 * them. Each card is [heading, text].
 */
export function epilogue(state: Pick<GameState, "has" | "hasItem" | "trust" | "knows">): [string, string][] {
  const cards: [string, string][] = [];
  const reconciled = state.has("reconciled");
  cards.push(
    reconciled
      ? ["Celestina & Amalia", "They sit on the gate steps of a street that is not quiet any more, arguing about tempo. Neither of them minds losing."]
      : ["Celestina & Amalia", "Celestina still waits at the gate, a little less grey each year. Amalia has started leaving her front door open."],
  );
  if (state.has("severo_joins"))
    cards.push(["Archivist Severo", state.has("severo_vouched") ? "He opened a new shelf in the Archive: 'Songs Returned'. The first jar on it is labelled in very careful handwriting: 'Ten past four — resolved.'" : "He opened a new shelf in the Archive: 'Songs Returned'. It is not empty for long."]);
  else cards.push(["Archivist Severo", "He still minds the door at the end of the Archive. These days he leaves it open."]);
  if (state.has("lucho_restored"))
    cards.push(["Lucho", state.trust("lucho") >= 2 ? "He started a new guitarrita the morning after: seven strings, for the next Altamar who comes asking." : "Amparo's guitar hangs finished in his window. He tunes it every morning whether anyone plays it or not."]);
  if (state.has("chela_returned") || state.has("ruperto_secret"))
    cards.push(
      state.has("chela_returned")
        ? ["Chela & Ruperto", "The Plaza band's programme now reads 'The Trumpet's Answer — by Chela'. Ruperto insists on announcing it himself, every night, very loudly."]
        : ["Chela & Ruperto", "Ruperto keeps the secret, and plays the tune more carefully than ever. Up on the rooftops, a lone trumpet answers him every night at nine."],
    );
  if (state.has("rosalba_restored")) cards.push(["Rosalba", "She dances the garden waltz every Sunday among the offerings, and steps on nobody's feet but her own."]);
  if (state.has("letters_delivered")) cards.push(["Pita", "Every letter arrived. Three families on the living side dreamed of someone they'd been missing, all on the same night."]);
  else cards.push(["Pita", "Somewhere among the bridges, a few letters are still waiting to be delivered. Pita hasn't given up."]);
  if (state.has("met_quica"))
    cards.push(["Doña Quica", state.trust("quica") >= 1 ? "She tells everyone the boy with the seven-string guitar owes her a pastry. She's saving one for him." : "She still counts her pegs twice a day, just in case."]);
  if (state.has("shrine_awake")) cards.push(["The Shrine of Echoes", "The shrine on the Petal Landing still hums the music-box phrase to every newcomer who looks lost."]);
  const { found, total } = memoryTally(state as Pick<GameState, "hasItem">);
  cards.push(["The Altamar family", `Memories recovered: ${found} of ${total}. ${found === total ? "Every one of them, kept." : "Some are still out there, waiting to be remembered."}`]);
  return cards;
}

// ---------------------------------------------------------------- the profile: survives "New Game"
export const PROFILE_KEY = "sbmb.profile";

export interface Profile {
  endings: EndingId[];
  completions: number;
  /** The opening storybook has been seen at least once (it can still be replayed). */
  seenOpening: boolean;
}

export function emptyProfile(): Profile {
  return { endings: [], completions: 0, seenOpening: false };
}

/** Load the cross-save profile, ignoring anything malformed. */
export function loadProfile(store: KeyValueStore): Profile {
  try {
    const raw = store.getItem(PROFILE_KEY);
    if (!raw) return emptyProfile();
    const p = JSON.parse(raw) as Partial<Profile>;
    const endings = Array.isArray(p.endings) ? p.endings.filter((e): e is EndingId => typeof e === "string" && e in ENDINGS) : [];
    return {
      endings: [...new Set(endings)],
      completions: typeof p.completions === "number" && Number.isFinite(p.completions) && p.completions >= 0 ? Math.floor(p.completions) : 0,
      seenOpening: p.seenOpening === true,
    };
  } catch {
    return emptyProfile();
  }
}

export function saveProfile(store: KeyValueStore, p: Profile): void {
  try {
    store.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* storage full or blocked: the gallery just won't remember */
  }
}

/** Record a finished ending. Returns true if it is new. */
export function recordEnding(store: KeyValueStore, id: EndingId): boolean {
  const p = loadProfile(store);
  const isNew = !p.endings.includes(id);
  if (isNew) p.endings.push(id);
  p.completions++;
  saveProfile(store, p);
  return isNew;
}
