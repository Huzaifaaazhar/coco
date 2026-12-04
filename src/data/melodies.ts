import type { Melody } from "../systems/melody";

export const MELODIES: Record<string, Melody> = {
  music_box_phrase: {
    id: "music_box_phrase",
    name: "Celestina's Phrase",
    notes: [3, 2, 1, 2, 3],
    description: "The five notes from Celestina's music box. Old places seem to recognise it.",
  },
  calling_tune: {
    id: "calling_tune",
    name: "The Calling Tune",
    notes: [1, 3, 4, 5, 4],
    description: "Don Teo's street tune, learned from his grandfather, who learned it from Celestina. Played at a doorway, it calls whatever waits on the other side.",
  },
  welcome_chime: {
    id: "welcome_chime",
    name: "The Welcome Chime",
    notes: [5, 4, 3, 1, 2, 3],
    description: "Ofelio's half and Marisol's verse together — the song the Bell Gate of the Petal Landing was built to answer.",
  },

  // ---------------------------------------------------------------- Part Two: Celestina's Motif and its variations
  // The motif is the music-box phrase (3-2-1-2-3: down, down, up, up). Each
  // district of the City remembers it differently; all of them are original.
  lift_call: {
    id: "lift_call",
    name: "The Lift Call",
    notes: [1, 3, 5],
    description: "Three rising notes. The bell-lifts of the Barrio de los Puentes climb when they hear it — and sink again for the same notes played downward (5·3·1).",
  },
  lift_down: {
    id: "lift_down",
    name: "The Lift Call (downward)",
    notes: [5, 3, 1],
    description: "The Lift Call played from the top. Brings a bell-lift back down.",
  },
  var_luthier: {
    id: "var_luthier",
    name: "Variation I · The Luthier's Tuning",
    notes: [5, 4, 3, 4, 5, 6],
    description:
      "Celestina's motif lifted a step and finished on the new high string. Lucho tuned every guitar he ever built to it — his daughter Amparo hummed it while he worked.",
  },
  var_trumpet: {
    id: "var_trumpet",
    name: "Variation II · The Trumpet's Answer",
    notes: [6, 5, 4, 5, 6, 7],
    description: "Chela's answer to the motif, climbing to the highest string. The Plaza band played it for years without saying whose it was.",
  },
  var_garden: {
    id: "var_garden",
    name: "Variation III · The Garden Waltz",
    notes: [3, 4, 5, 4, 3, 1],
    description: "The motif turned upside down and brought home — the waltz Rosalba and Joaquín danced at their wedding, with Celestina on guitar.",
  },
  celestina_motif: {
    id: "celestina_motif",
    name: "Celestina's Motif (whole)",
    notes: [3, 2, 1, 2, 3, 6, 7, 6],
    description: "The question and its answer: the phrase from the music box, then the reply Celestina wrote for it. The archive's last door listens for this.",
  },

  // ---------------------------------------------------------------- Part Three: the Quiet Quarter
  amalia_nana: {
    id: "amalia_nana",
    name: "Amalia's Lullaby",
    notes: [5, 6, 5, 3, 2, 1],
    description:
      "Celestina's answer, slowed right down and rocked toward the lowest string. Amalia hummed it to baby Inés every night and never once sang the words. It is the 'shape' Abuela remembers.",
  },
  whole_song: {
    id: "whole_song",
    name: "La Canción Entera (the whole song)",
    notes: [3, 2, 1, 2, 3, 6, 7, 6, 5, 3, 2, 1],
    description:
      "Three generations in twelve notes: Celestina's question, the answer she found in the plaza, and Amalia's lullaby bringing it home to the lowest string. On the last page there are words for all of it.",
  },
};

/** Musical identity of each note: G major pentatonic, five strings plus the two high ones Lucho adds. */
export const NOTE_FREQS: Record<number, number> = {
  1: 196.0, // G3
  2: 220.0, // A3
  3: 246.94, // B3
  4: 293.66, // D4
  5: 329.63, // E4
  6: 392.0, // G4
  7: 440.0, // A4
};

export const NOTE_NAMES: Record<number, string> = { 1: "Sol", 2: "La", 3: "Si", 4: "Re", 5: "Mi", 6: "Sol'", 7: "La'" };

/** The flag that gives the guitarrita its sixth and seventh strings. */
export const SEVEN_STRINGS = "seven_strings";
