export type ItemKind = "memory" | "song" | "instrument" | "key";

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  description: string;
  /** Glyph shown in the journal and toasts (rendered with CSS). */
  glyph: string;
}

export const ITEMS: Record<string, ItemDef> = {
  guitarrita: {
    id: "guitarrita",
    name: "Nico's Guitarrita",
    kind: "instrument",
    glyph: "♫",
    description:
      "Five strings, a cracked rosette and stickers from every fair in the state. Abuelo carved it for your tenth birthday. Raise it with F and pluck the strings with 1–5.",
  },
  memory_portrait: {
    id: "memory_portrait",
    name: "The Faded Portrait",
    kind: "memory",
    glyph: "◈",
    description:
      "Celestina Altamar, a guitar on her knee, laughing at someone just outside the frame. The photograph has faded so far this year that only her smile is still clear.",
  },
  song_music_box: {
    id: "song_music_box",
    name: "Song Fragment: The Music Box Phrase",
    kind: "song",
    glyph: "♪",
    description:
      "Five notes from Celestina's tin music box — 3·2·1·2·3. Too short to be a whole song. It sounds like the beginning of a question.",
  },
  marigold_garland: {
    id: "marigold_garland",
    name: "Marigold Garland",
    kind: "key",
    glyph: "✿",
    description: "Paloma's best garland, every petal hand-picked. Doorways like to be welcomed.",
  },
  song_lost_verse: {
    id: "song_lost_verse",
    name: "Song Fragment: Marisol's Lost Verse",
    kind: "song",
    glyph: "♪",
    description: "A warm little light that hums three notes when you hold it close: 1·2·3. It wants to go home to its singer.",
  },
  memory_ribbon: {
    id: "memory_ribbon",
    name: "Celestina's Ribbon",
    kind: "memory",
    glyph: "◈",
    description:
      "A teal hair ribbon embroidered with tiny marigolds. Celestina left it on the Petal Landing long ago — 'so whoever comes looking can find their way to me.'",
  },
  memory_waltz: {
    id: "memory_waltz",
    name: "The Wedding Waltz Programme",
    kind: "memory",
    glyph: "◈",
    description:
      "A dance card from a wedding in 1911. Third dance: 'The Marigold Waltz — music by C. Altamar.' Someone has pencilled a tiny heart next to her name.",
  },
};

export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
  memory: "Family Memory",
  song: "Song Fragment",
  instrument: "Instrument",
  key: "Keepsake",
};
