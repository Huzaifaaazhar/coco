import type { Quest } from "../systems/quests";

export const QUESTS: Quest[] = [
  {
    id: "song_without_name",
    title: "A Song Without a Name",
    chapter: "I · Casa Altamar",
    start: {},
    objectives: [
      { id: "talk_abuela", text: "Talk to Abuela Inés by the ofrenda", done: { flag: "talked_abuela" } },
      { id: "guitar", text: "Take your guitarrita from beside your bed", done: { item: "guitarrita" } },
      { id: "portrait", text: "Find Celestina's portrait in the painted cabinet", done: { item: "memory_portrait" } },
      { id: "music_box", text: "Wind Celestina's music box by the window", done: { melody: "music_box_phrase" } },
      { id: "street", text: "Head out the front door to the Calle de las Velas", done: { flag: "left_home" } },
    ],
  },
  {
    id: "calling_tune",
    title: "The Calling Tune",
    chapter: "II · Calle de las Velas",
    start: { flag: "left_home" },
    objectives: [
      { id: "teo", text: "Find Don Teo by the plaza fountain", done: { flag: "met_teo" } },
      { id: "learn", text: "Learn the Calling Tune from Don Teo", done: { melody: "calling_tune" } },
      { id: "paloma", text: "Play the Calling Tune for Paloma at her marigold stall", done: { flag: "paloma_serenaded" } },
      { id: "dress", text: "Hang the marigold garland on the Old Arch at the end of the street", done: { flag: "arch_dressed" } },
      { id: "awaken", text: "Play the Calling Tune at the Old Arch", done: { flag: "arch_awake" } },
      { id: "cross", text: "Step through the arch onto the Marigold Bridge", done: { flag: "arrived_afterlife" } },
    ],
  },
  {
    id: "petal_landing",
    title: "The Petal Landing",
    chapter: "III · The Petal Landing",
    start: { flag: "arrived_afterlife" },
    objectives: [
      { id: "ofelio", text: "Speak with the Warden at the Bell Gate", done: { flag: "met_ofelio" } },
      { id: "marisol", text: "Find the singer by the east stairs", done: { flag: "met_marisol" } },
      { id: "verse", text: "Climb the rooftops and recover the Lost Verse", done: { any: [{ item: "song_lost_verse" }, { flag: "marisol_restored" }] } },
      { id: "return", text: "Return the verse to Marisol", done: { flag: "marisol_restored" } },
      { id: "chime", text: "Play the Welcome Chime at the Bell Gate", done: { flag: "gate_open" } },
      { id: "climb", text: "Climb the petal stair toward the City of the Remembered", done: { flag: "chapter1_complete" } },
      { id: "shrine", text: "Optional: wake the Shrine of Echoes with Celestina's Phrase", done: { flag: "shrine_awake" }, optional: true },
    ],
  },
];
