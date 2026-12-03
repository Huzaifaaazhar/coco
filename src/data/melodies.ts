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
};

/** Musical identity of each note: a G major pentatonic across the five strings. */
export const NOTE_FREQS: Record<number, number> = {
  1: 196.0, // G3
  2: 220.0, // A3
  3: 246.94, // B3
  4: 293.66, // D4
  5: 329.63, // E4
};

export const NOTE_NAMES: Record<number, string> = { 1: "Sol", 2: "La", 3: "Si", 4: "Re", 5: "Mi" };
