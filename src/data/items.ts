export type ItemKind = "memory" | "echo" | "song" | "instrument" | "key" | "seal" | "letter";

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

  // ---------------------------------------------------------------- Part Two: the City of the Remembered
  tuning_peg_crates: {
    id: "tuning_peg_crates",
    name: "Tuning Peg (rosewood)",
    kind: "key",
    glyph: "⚲",
    description: "A dark rosewood tuning peg with a marigold inlay. Lucho's mark is burned into the base.",
  },
  tuning_peg_roof: {
    id: "tuning_peg_roof",
    name: "Tuning Peg (bone)",
    kind: "key",
    glyph: "⚲",
    description: "A pale bone tuning peg, a little chewed. Found in a gutter on the market rooftops.",
  },
  tuning_peg_quica: {
    id: "tuning_peg_quica",
    name: "Tuning Peg (ebony)",
    kind: "key",
    glyph: "⚲",
    description: "A polished ebony peg that Doña Quica had been using as a pastry stamp.",
  },
  seal_market: {
    id: "seal_market",
    name: "Seal of the Market",
    kind: "seal",
    glyph: "✺",
    description: "A wax seal pressed with a guitar rosette. Lucho's word that you helped the Mercado de los Ecos remember.",
  },
  seal_plaza: {
    id: "seal_plaza",
    name: "Seal of the Plaza",
    kind: "seal",
    glyph: "✺",
    description: "A brass seal stamped with a trumpet bell. The Plaza del Compás vouches for you.",
  },
  seal_garden: {
    id: "seal_garden",
    name: "Seal of the Garden",
    kind: "seal",
    glyph: "✺",
    description: "A seal of green wax with a pressed marigold in it. Rosalba made it the day she remembered.",
  },
  trumpet_mute: {
    id: "trumpet_mute",
    name: "Chela's Trumpet Mute",
    kind: "key",
    glyph: "◍",
    description: "A dented copper mute with 'CH' scratched inside. Chela asked you to give it to Ruperto — 'he'll know what it means.'",
  },
  offering_comb: {
    id: "offering_comb",
    name: "Offering: Tortoiseshell Comb",
    kind: "key",
    glyph: "❀",
    description: "A comb with three marigolds pinned to it, glowing faintly. It belongs to someone's memory.",
  },
  offering_ring: {
    id: "offering_ring",
    name: "Offering: Woven Ring",
    kind: "key",
    glyph: "❀",
    description: "A ring woven from a single marigold stem, still green.",
  },
  offering_candle: {
    id: "offering_candle",
    name: "Offering: Wedding Candle",
    kind: "key",
    glyph: "❀",
    description: "A tall white candle with a ribbon tied round its waist. It lit itself when you played to it.",
  },
  offering_shoes: {
    id: "offering_shoes",
    name: "Offering: Dancing Shoes",
    kind: "key",
    glyph: "❀",
    description: "A pair of worn dancing shoes, the left heel replaced twice.",
  },
  offering_veil: {
    id: "offering_veil",
    name: "Offering: Lace Veil (hidden)",
    kind: "key",
    glyph: "❀",
    description: "A lace veil folded around a single petal, found on the island in the middle of the pond.",
  },
  letter_1: {
    id: "letter_1",
    name: "Pita's Letter: 'To Mamá Toña'",
    kind: "letter",
    glyph: "✉",
    description: "An envelope addressed in careful child's handwriting. It smells of cinnamon.",
  },
  letter_2: {
    id: "letter_2",
    name: "Pita's Letter: 'To the Captain'",
    kind: "letter",
    glyph: "✉",
    description: "A letter sealed with a blob of blue candle wax and a drawing of a boat.",
  },
  letter_3: {
    id: "letter_3",
    name: "Pita's Letter: 'To Whoever Finds This'",
    kind: "letter",
    glyph: "✉",
    description: "Pita's own letter, never sent. The address just says 'home'.",
  },
  echo_lucho: {
    id: "echo_lucho",
    name: "Lucho's Memory: The Unfinished Guitar",
    kind: "echo",
    glyph: "❖",
    description: "Amparo at six, asleep under the workbench with sawdust in her hair, humming the tuning in her sleep. Lucho promised to finish her guitar 'when she's big enough'. He finished it tonight.",
  },
  echo_ruperto: {
    id: "echo_ruperto",
    name: "Ruperto's Memory: Opening Night",
    kind: "echo",
    glyph: "❖",
    description: "The first night of the Plaza band. A girl with a trumpet plays an answer to an old tune, and a young conductor writes it down — with his own name at the top.",
  },
  echo_rosalba: {
    id: "echo_rosalba",
    name: "Rosalba's Memory: The Wedding",
    kind: "echo",
    glyph: "❖",
    description: "A courtyard full of marigolds, Joaquín stepping on her feet in the waltz, and a young woman with a guitar laughing so hard she missed a chord. That guitarist was Celestina.",
  },
  echo_severo: {
    id: "echo_severo",
    name: "Severo's Memory: The Locked Drawer",
    kind: "echo",
    glyph: "❖",
    description: "Severo was the one who locked Celestina's memory away — at her own request, 'until someone from my family comes asking'. He kept the key ninety years and forgot why.",
  },
  memory_order_slip: {
    id: "memory_order_slip",
    name: "Celestina's Order Slip",
    kind: "memory",
    glyph: "◈",
    description: "A luthier's order slip from 1908: 'One guitarrita, seven strings, for C. Altamar. She says five are for the song and two are for the answer.'",
  },
  memory_wedding_song: {
    id: "memory_wedding_song",
    name: "The Wedding Photograph",
    kind: "memory",
    glyph: "◈",
    description: "Rosalba and Joaquín outside the chapel, and at the edge of the frame Celestina, guitar on her back, already walking away to the next party.",
  },
  memory_last_page: {
    id: "memory_last_page",
    name: "Celestina's Songbook (one page missing)",
    kind: "memory",
    glyph: "◈",
    description:
      "Her songbook, recovered from the Archive of the Forgotten. The motif, its three variations and its answer are all here. The last page — the words — has been torn out, and a note says: 'Taken to the Quiet Quarter, for safekeeping.'",
  },
  memory_skylight_letter: {
    id: "memory_skylight_letter",
    name: "Letter on the Archive Roof",
    kind: "memory",
    glyph: "◈",
    description: "A letter from Celestina to her daughter, tucked under a roof tile above the Archive: 'If they forget my name, let them keep the tune. A tune finds its way home on its own.'",
  },

  // ---------------------------------------------------------------- Part Three: the Quiet Quarter
  quiet_window: {
    id: "quiet_window",
    name: "Quiet Memory: The Window Seat",
    kind: "key",
    glyph: "❖",
    description: "1929. Celestina teaching a four-year-old Amalia the five notes on a window seat, and both of them laughing at how wrong she sings them.",
  },
  quiet_clock: {
    id: "quiet_clock",
    name: "Quiet Memory: Ten Past Four",
    kind: "key",
    glyph: "❖",
    description: "1945. A winter morning, a page held out, a goodbye sung with a cough in every line — and a daughter running out into the rain.",
  },
  quiet_cradle: {
    id: "quiet_cradle",
    name: "Quiet Memory: The Cradle",
    kind: "key",
    glyph: "❖",
    description: "1950. Amalia rocking baby Inés in a yard full of washing, humming her mother's answer with no words at all.",
  },
  memory_lullaby: {
    id: "memory_lullaby",
    name: "Amalia's Lullaby",
    kind: "memory",
    glyph: "◈",
    description: "The song Abuela Inés half-remembers was never a separate tune. It was her mother's reply to Celestina's goodbye, hummed so softly nobody noticed it was an answer.",
  },
  memory_words: {
    id: "memory_words",
    name: "The Last Page",
    kind: "memory",
    glyph: "◈",
    description:
      "Forty lines in Celestina's hand, and a smudge where Amalia cried on it in 1945. The last of them: 'When you can't find me, sing the question — and I'll be the answer.'",
  },
  echo_amalia: {
    id: "echo_amalia",
    name: "Amalia's Memory: The Rain",
    kind: "echo",
    glyph: "❖",
    description: "Amalia ran out into the rain rather than hear her mother say goodbye. She came back too late to answer. Twenty-five years in the City, and she has never told anyone why she tore out the page.",
  },
};

export const ITEM_KIND_LABEL: Record<ItemKind, string> = {
  memory: "Family Memory",
  echo: "Recovered Memory",
  song: "Song Fragment",
  instrument: "Instrument",
  key: "Keepsake",
  seal: "Seal of Remembrance",
  letter: "Lost Letter",
};

/** Characters whose relationship with Nico is tracked (journal + trust). */
export const PEOPLE: Record<string, { name: string; where: string; about: string }> = {
  lucho: { name: "Lucho", where: "Mercado de los Ecos", about: "Luthier. Promised his daughter a guitar he never finished." },
  quica: { name: "Doña Quica", where: "Mercado de los Ecos", about: "Pastry seller. Knows every rooftop in the City and trades in favours." },
  ruperto: { name: "Maestro Ruperto", where: "Plaza del Compás", about: "Bandleader. Proud, loud, and hiding something about his most famous tune." },
  chela: { name: "Chela", where: "Barrio de los Puentes", about: "Trumpeter. Quit the Plaza band and went up to the rooftops to be alone." },
  rosalba: { name: "Rosalba", where: "Jardín de las Ofrendas", about: "Gardener. Fading, because she can no longer remember her own wedding day." },
  severo: { name: "Archivist Severo", where: "Archivo del Olvido", about: "Keeper of forgotten memories. Lets no one in without three seals." },
  pita: { name: "Pita", where: "Mercado de los Ecos", about: "Courier. Dropped three letters somewhere among the bridges." },
  celestina: { name: "Celestina Altamar", where: "Barrio Silencioso, at the gate", about: "Your great-great-grandmother, who wrote the family's song. Fading at the edges because the family forgot her words." },
  amalia: { name: "Amalia Altamar", where: "Barrio Silencioso, the last house", about: "Your great-grandmother, Abuela Inés's mother. She tore the last page out of her mother's songbook and won't say why." },
};
