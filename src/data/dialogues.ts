import type { DialogueScript } from "../systems/dialogue";
import { CITY_DIALOGUES, CITY_SPEAKERS } from "./dialoguesCity";
import { QUIET_DIALOGUES, QUIET_SPEAKERS } from "./dialoguesQuiet";

/**
 * All dialogue in the game. Speakers are display names; the dialogue UI looks
 * up their colour in SPEAKERS. Lines without a speaker are narration.
 */
export const SPEAKERS: Record<string, { colour: string; title: string }> = {
  Nico: { colour: "#F2B134", title: "you" },
  "Abuela Inés": { colour: "#B57BD6", title: "grandmother" },
  "Don Teo": { colour: "#3FB7B0", title: "street accordionist" },
  Paloma: { colour: "#FF9A1F", title: "marigold seller" },
  "Warden Ofelio": { colour: "#7FA7FF", title: "keeper of the Bell Gate" },
  Marisol: { colour: "#F06292", title: "spirit singer" },
  "": { colour: "#EED9B6", title: "" },
  ...CITY_SPEAKERS,
  ...QUIET_SPEAKERS,
};

const N = (text: string) => ({ speaker: "", text });

export const DIALOGUES: Record<string, DialogueScript> = {
  // ---------------------------------------------------------------- living world
  abuela: {
    id: "abuela",
    entries: [
      { cond: { flag: "talked_abuela", notItem: "guitarrita" }, node: "remind_guitar" },
      { cond: { flag: "talked_abuela", notItem: "memory_portrait" }, node: "remind_portrait" },
      { cond: { flag: "talked_abuela", notMelody: "music_box_phrase" }, node: "remind_box" },
      { cond: { flag: "talked_abuela" }, node: "sendoff" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          { speaker: "Abuela Inés", text: "There you are, mijo. Help me straighten the ofrenda — the candles keep leaning toward the window, as if they're curious about the street.", anim: "Talk" },
          { speaker: "Nico", text: "Abuela, tonight's my first time playing at the plaza. I want to play something that's ours. Something from the family." },
          { speaker: "Abuela Inés", text: "Then you want Celestina's song. Your great-great-grandmother wrote it the night they raised the old arch at the end of our street.", anim: "Talk" },
          { speaker: "Abuela Inés", text: "Every Altamar hummed it once. But songs are like candles — if nobody carries them, they go out. I only remember the shape of it now, not the notes.", anim: "Talk" },
          { speaker: "Nico", text: "Then let's find the notes." },
          { speaker: "Abuela Inés", text: "Ha! You sound just like her. Take your guitarrita from beside your bed. Her portrait is in the painted cabinet, and her music box is on the table by the window — wind it gently, it is older than I am.", anim: "Talk" },
        ],
        effects: [{ setFlag: "talked_abuela" }],
        choices: [
          { text: "Why is the top frame on the ofrenda empty?", next: "why_blank" },
          { text: "I'll find it, Abuela.", next: "bye" },
        ],
      },
      why_blank: {
        lines: [
          { speaker: "Abuela Inés", text: "That frame held her portrait until this year. The picture faded so quickly… as if she were slipping out of the family's memory.", anim: "Talk" },
          { speaker: "Abuela Inés", text: "Tonight the remembered come home along the petals. Maybe her song can help her find the way.", anim: "Talk" },
        ],
        next: "bye",
      },
      bye: {
        lines: [{ speaker: "Abuela Inés", text: "Go on. And Nico — don't play it for the crowd. Play it for her.", anim: "Wave" }],
      },
      remind_guitar: { lines: [{ speaker: "Abuela Inés", text: "Your guitarrita is leaning on your bed where you left it — out of tune, I'd bet.", anim: "Talk" }] },
      remind_portrait: { lines: [{ speaker: "Abuela Inés", text: "Celestina's portrait is in the painted cabinet against the west wall. Top drawer.", anim: "Talk" }] },
      remind_box: { lines: [{ speaker: "Abuela Inés", text: "Her music box is on the little table by the window. Wind it, and listen closely.", anim: "Talk" }] },
      sendoff: {
        lines: [
          { speaker: "Abuela Inés", text: "Don Teo plays by the plaza fountain every year. His grandfather played alongside Celestina. If anyone remembers a piece of her tune, it's him.", anim: "Talk" },
          { speaker: "Abuela Inés", text: "Go, go! The street is already singing.", anim: "Wave" },
        ],
      },
    },
  },

  ofrenda: {
    id: "ofrenda",
    entries: [{ cond: { item: "memory_portrait" }, node: "with_portrait" }, { node: "look" }],
    nodes: {
      look: {
        lines: [
          N("The family ofrenda: three tiers of marigolds, candles, sweet bread and photographs. Bisabuelo Ramón's magnificent moustache. Tía Lupe's terrible hat."),
          N("At the very top, in the place of honour, a frame stands empty. Celestina's."),
        ],
      },
      with_portrait: {
        lines: [
          N("You hold the faded portrait up to the empty frame. Even the candles seem to lean in to look."),
          { speaker: "Nico", text: "Don't worry. I'll find your song. Then everyone will remember you properly." },
        ],
      },
    },
  },

  cabinet: {
    id: "cabinet",
    entries: [{ cond: { item: "memory_portrait" }, node: "empty" }, { node: "find" }],
    nodes: {
      find: {
        lines: [
          N("The painted cabinet smells of cinnamon and old paper. In the top drawer, under Abuela's good tablecloth, lies a photograph."),
          N("A young woman with a guitar on her knee, laughing at someone just outside the frame. On the back, in faded ink: 'Celestina — the night of the arch.'"),
        ],
        effects: [{ give: "memory_portrait" }],
      },
      empty: { lines: [N("Just Abuela's good tablecloths now, folded with military precision.")] },
    },
  },

  music_box: {
    id: "music_box",
    entries: [{ cond: { melody: "music_box_phrase" }, node: "again" }, { node: "first" }],
    nodes: {
      first: {
        lines: [
          N("A little tin music box, painted with marigolds and worn smooth where hands have held it. You turn the key three times…"),
        ],
        effects: [{ event: "musicbox:play" }],
      },
      again: { lines: [N("You wind the music box again. Celestina's phrase drifts out — three, two, one, two, three.")], effects: [{ event: "musicbox:replay" }] },
    },
  },

  guitar: {
    id: "guitar",
    entries: [{ node: "take" }],
    nodes: {
      take: {
        lines: [
          N("Your guitarrita. Five strings, a cracked rosette, and a sticker from every fair in the state."),
          { speaker: "Nico", text: "Okay. Tonight we play something real." },
        ],
        effects: [{ give: "guitarrita" }, { event: "hint:instrument" }],
      },
    },
  },

  home_door: {
    id: "home_door",
    entries: [
      { cond: { item: ["guitarrita", "memory_portrait"], melody: "music_box_phrase", flag: "talked_abuela" }, node: "go" },
      { node: "notyet" },
    ],
    nodes: {
      notyet: { lines: [{ speaker: "Nico", text: "Not yet — I promised Abuela I'd gather Celestina's things first." }] },
      go: { lines: [], effects: [{ event: "door:street" }] },
    },
  },

  poster: {
    id: "poster",
    entries: [{ node: "read" }],
    nodes: {
      read: {
        lines: [
          N("TONIGHT AT THE PLAZA — Young Musicians of the Calle de las Velas!"),
          N("Your name is on it. Spelled wrong. Twice."),
        ],
      },
    },
  },

  window: {
    id: "window",
    entries: [{ node: "look" }],
    nodes: {
      look: {
        lines: [N("Outside, the whole street glows. Paper banners snap in the warm wind, and somewhere a trumpet is losing an argument with an accordion.")],
      },
    },
  },

  teo: {
    id: "teo",
    entries: [
      { cond: { melody: "calling_tune", flag: "paloma_serenaded" }, node: "after" },
      { cond: { melody: "calling_tune" }, node: "go_paloma" },
      { cond: { flag: "met_teo" }, node: "again" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          { speaker: "Don Teo", text: "Eh! The young Altamar, with a guitarrita bigger than his courage. Come to steal my audience?", anim: "Talk" },
          { speaker: "Nico", text: "I'm looking for Celestina's song. Abuela says your grandfather played with her." },
          { speaker: "Don Teo", text: "Played with her? He followed her around this plaza like a puppy with an accordion!", anim: "Talk" },
          { speaker: "Don Teo", text: "He taught me only one piece of hers: the Calling Tune. She used it to call the family home for supper — and, he swore, to call other things through doorways.", anim: "Talk" },
          { speaker: "Don Teo", text: "Listen first. Then play it back to me, string for string.", anim: "Talk" },
        ],
        effects: [{ setFlag: "met_teo" }],
        choices: [
          { text: "Teach me the Calling Tune.", next: "start_lesson" },
          { text: "Maybe in a minute.", next: "later" },
        ],
      },
      start_lesson: {
        lines: [{ speaker: "Don Teo", text: "Raise your guitarrita. Watch the strings light up, then follow me.", anim: "Talk" }],
        effects: [{ event: "teo:lesson" }],
      },
      later: { lines: [{ speaker: "Don Teo", text: "The tune isn't going anywhere. Neither am I — these knees stopped travelling in 1998.", anim: "Talk" }] },
      again: {
        lines: [{ speaker: "Don Teo", text: "Back for the Calling Tune? Good. Practice is just remembering on purpose.", anim: "Talk" }],
        choices: [
          { text: "Play it for me again.", next: "start_lesson" },
          { text: "Not yet.", next: "later" },
        ],
      },
      go_paloma: {
        lines: [
          { speaker: "Don Teo", text: "You have it now. It sits in your fingers, not your head. Good.", anim: "Talk" },
          { speaker: "Don Teo", text: "Paloma at the marigold stall has been begging for a song all evening. Play it for her — a tune is only half alive until somebody hears it.", anim: "Talk" },
          { speaker: "Don Teo", text: "And Nico… that tune was made for the old arch at the end of the street. Dress it with marigolds first. Doorways like to be welcomed.", anim: "Talk" },
        ],
      },
      after: {
        lines: [{ speaker: "Don Teo", text: "Go on to the old arch. If the petals start to move, don't be afraid. Be polite.", anim: "Wave" }],
      },
    },
  },

  paloma: {
    id: "paloma",
    entries: [
      { cond: { flag: "paloma_serenaded" }, node: "after" },
      { cond: { melody: "calling_tune", flag: "met_paloma" }, node: "ready" },
      { cond: { flag: "met_paloma" }, node: "waiting" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          { speaker: "Paloma", text: "Marigolds! Fresh marigolds! The brightest petals on the street, guaranteed to guide any grandparent home — oh. It's you, Nico.", anim: "Wave" },
          { speaker: "Nico", text: "I need marigolds. For the old arch at the end of the street." },
          { speaker: "Paloma", text: "The Arco Viejo? Nobody decorates that one. People say it hums when nobody's looking.", anim: "Talk" },
          { speaker: "Paloma", text: "I'll make you my best garland. But it's been a long, quiet night at this stall — play me a song first. One nobody's heard in a hundred years.", anim: "Talk" },
          { speaker: "Nico", text: "I… might know someone who can teach me one." },
        ],
        effects: [{ setFlag: "met_paloma" }],
      },
      waiting: { lines: [{ speaker: "Paloma", text: "Still no song? Don Teo's by the fountain, scaring tourists with his accordion. Ask him.", anim: "Talk" }] },
      ready: {
        lines: [{ speaker: "Paloma", text: "Is that a new tune in your fingers? Go on — raise your guitarrita and play it right here.", anim: "Talk" }],
        effects: [{ event: "hint:play_here" }],
      },
      after: { lines: [{ speaker: "Paloma", text: "That tune is stuck in my head now, thank you very much. Go and dress your arch!", anim: "Wave" }] },
    },
  },

  paloma_serenade: {
    id: "paloma_serenade",
    entries: [{ node: "thanks" }],
    nodes: {
      thanks: {
        lines: [
          { speaker: "Paloma", text: "…Oh. That's beautiful. It sounds like the whole street remembering something at once.", anim: "Talk" },
          { speaker: "Paloma", text: "Here — my best garland. Every petal hand-picked. Go wake up your arch.", anim: "Wave" },
        ],
        effects: [{ give: "marigold_garland" }, { setFlag: "paloma_serenaded" }],
      },
    },
  },

  arch: {
    id: "arch",
    entries: [
      { cond: { flag: "arch_awake" }, node: "awake" },
      { cond: { flag: "arch_dressed" }, node: "listening" },
      { cond: { item: "marigold_garland" }, node: "dress" },
      { node: "look" },
    ],
    nodes: {
      look: {
        lines: [
          N("The Arco Viejo: a stone arch older than the street itself. Its keystone is carved with a guitar wrapped in marigolds."),
          N("There's no wall around it, no door in it. And yet it feels like it is waiting for someone to knock."),
        ],
      },
      dress: {
        lines: [N("You drape Paloma's garland across the old stones. The petals settle into the carvings as if they had always belonged there.")],
        effects: [{ take: "marigold_garland" }, { setFlag: "arch_dressed" }, { event: "arch:dress" }],
      },
      listening: {
        lines: [N("The garland glows faintly. The arch is listening."), { speaker: "Nico", text: "A doorway… and a tune for calling through doorways." }],
        effects: [{ event: "hint:play_here" }],
      },
      awake: { lines: [N("Beyond the arch, a bridge of glowing petals stretches into the twilight.")] },
    },
  },

  street_door: {
    id: "street_door",
    entries: [{ node: "home" }],
    nodes: { home: { lines: [], effects: [{ event: "door:home" }] } },
  },

  neighbour: {
    id: "neighbour",
    entries: [{ cond: { flag: "arch_awake" }, node: "after" }, { node: "bark" }],
    nodes: {
      bark: { lines: [{ speaker: "", text: "\"¡Feliz noche, Nico! Your abuela's ofrenda is the prettiest on the street again. Don't tell mine.\"" }] },
      after: { lines: [{ speaker: "", text: "\"Did the Arco Viejo just… glow? Must be the new lanterns.\"" }] },
    },
  },

  band: {
    id: "band",
    entries: [{ node: "bark" }],
    nodes: {
      bark: { lines: [{ speaker: "", text: "The band nods at you without missing a beat. The trumpet player winks: \"Your turn's at nine, maestro.\"" }] },
    },
  },

  // ---------------------------------------------------------------- the Petal Landing
  ofelio: {
    id: "ofelio",
    entries: [
      { cond: { flag: "gate_open" }, node: "after" },
      { cond: { flag: "marisol_restored" }, node: "ready" },
      { cond: { flag: "met_ofelio" }, node: "waiting" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          { speaker: "Warden Ofelio", text: "Halt! State your name, your family, and why you smell of warm bread.", anim: "Talk" },
          { speaker: "Nico", text: "Nico Altamar. I… came across the bridge." },
          { speaker: "Warden Ofelio", text: "Across the — a living one! Warm as a candle! Oh, this is most irregular. I shall have to fill in a form. I do not have a form.", anim: "Talk" },
          { speaker: "Warden Ofelio", text: "Welcome to the Petal Landing, where the remembered arrive each year. Beyond the Bell Gate lies the City of the Remembered.", anim: "Talk" },
          { speaker: "Warden Ofelio", text: "But the gate opens only to the Welcome Chime, and the Chime has been broken for an age. I keep the first half — five, four, three.", anim: "Talk" },
          { speaker: "Warden Ofelio", text: "The rest was carried by a singer on the Landing. She sits by the east stairs, staring at the rooftops, ever since she lost it.", anim: "Talk" },
        ],
        effects: [{ setFlag: "met_ofelio" }],
        choices: [
          { text: "Have you heard of Celestina Altamar?", next: "celestina" },
          { text: "I'll find the singer.", next: "go" },
        ],
      },
      celestina: {
        lines: [
          { speaker: "Warden Ofelio", text: "Altamar… Altamar. The name sits on my tongue like a word I used to know. The City would remember. Get through that gate, little candle.", anim: "Talk" },
        ],
      },
      go: { lines: [{ speaker: "Warden Ofelio", text: "East stairs. Mind the edges — the abyss is very deep and very rude.", anim: "Talk" }] },
      waiting: { lines: [{ speaker: "Warden Ofelio", text: "The singer is by the east stairs. Bring back the rest of the Chime and I'll let these old bells ring.", anim: "Talk" }] },
      ready: {
        lines: [{ speaker: "Warden Ofelio", text: "You have the whole Chime in your fingers — I can hear it rattling around in there. Play it here, at the gate!", anim: "Talk" }],
        effects: [{ event: "hint:play_here" }],
      },
      after: { lines: [{ speaker: "Warden Ofelio", text: "The bells! I'd forgotten how loud they are. The stair is open, little candle. Climb on toward the City.", anim: "Wave" }] },
    },
  },

  marisol: {
    id: "marisol",
    entries: [
      { cond: { flag: "marisol_restored" }, node: "after" },
      { cond: { item: "song_lost_verse" }, node: "return" },
      { cond: { flag: "met_marisol" }, node: "waiting" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          { speaker: "Marisol", text: "Hm hm hmm… no. Hm, hm… no, that isn't it either.", anim: "Sad" },
          { speaker: "Nico", text: "Are you okay?" },
          { speaker: "Marisol", text: "I had a verse. The second half of the Welcome Chime. I sang it every year so the gate would open for the new arrivals.", anim: "Talk" },
          { speaker: "Marisol", text: "Then a wind came up off the abyss and blew it clean out of my skull. Look — up there on the rooftops. That little light. That's my verse, sulking.", anim: "Talk" },
          { speaker: "Marisol", text: "My knees are three hundred years old. Could you climb up and fetch it? Crates, then awnings, then balconies. Mind the gaps!", anim: "Talk" },
        ],
        effects: [{ setFlag: "met_marisol" }],
      },
      waiting: { lines: [{ speaker: "Marisol", text: "Up on the rooftops — see it glowing? Hop from the crates to the awnings, then the balconies.", anim: "Sad" }] },
      return: {
        lines: [
          { speaker: "Marisol", text: "You found it! Hold it out — oh, I can hear it humming!", anim: "Talk" },
          { speaker: "Marisol", text: "One, two, three! That's it, that's my verse! Ofelio's half and mine together: five, four, three — one, two, three. The Welcome Chime!", anim: "Cheer" },
          { speaker: "Marisol", text: "And you… you have the Altamar chin. Celestina had that chin! She left this ribbon here on the Landing, long ago. She said someone from her family would come looking one day.", anim: "Talk" },
          { speaker: "Nico", text: "You knew her?" },
          { speaker: "Marisol", text: "Everyone on the Landing knew her songs. Fewer of us remember her face these days. Go through the gate, Nico. If she is anywhere, she is in the City.", anim: "Talk" },
        ],
        effects: [{ take: "song_lost_verse" }, { teach: "welcome_chime" }, { give: "memory_ribbon" }, { setFlag: "marisol_restored" }, { event: "marisol:restored" }],
      },
      after: { lines: [{ speaker: "Marisol", text: "Ring those bells for me! I'll be dancing — I've been sitting still far too long.", anim: "Dance" }] },
    },
  },

  verse: {
    id: "verse",
    entries: [{ node: "take" }],
    nodes: {
      take: {
        lines: [N("The little light hums three warm notes and settles into your hands like a sleepy bird.")],
        effects: [{ give: "song_lost_verse" }, { event: "verse:taken" }],
      },
    },
  },

  bell_gate: {
    id: "bell_gate",
    entries: [{ cond: { flag: "gate_open" }, node: "open" }, { cond: { flag: "marisol_restored" }, node: "ready" }, { node: "look" }],
    nodes: {
      look: {
        lines: [N("The Bell Gate: six bronze bells hang in a frame of painted bone and marigold iron. They are silent, and somehow they look disappointed about it.")],
      },
      ready: { lines: [N("The six bells shiver as you come close, waiting for the Welcome Chime.")], effects: [{ event: "hint:play_here" }] },
      open: { lines: [N("The gate stands open. A stair of glowing petals climbs toward the City of the Remembered.")] },
    },
  },

  shrine: {
    id: "shrine",
    entries: [{ cond: { flag: "shrine_awake" }, node: "awake" }, { node: "look" }],
    nodes: {
      look: {
        lines: [
          N("A small shrine of stacked candles. Carved into its base: 'Sing me the first thing you remember.'"),
          { speaker: "Nico", text: "The first thing… the music box?" },
        ],
      },
      awake: { lines: [N("The shrine's candles burn steadily now, lighting a path of floating petals.")] },
    },
  },

  waltz: {
    id: "waltz",
    entries: [{ node: "take" }],
    nodes: {
      take: {
        lines: [N("Tucked between two candles on the high ledge: a dance card from a wedding in 1911. One line is circled — 'The Marigold Waltz — music by C. Altamar.'")],
        effects: [{ give: "memory_waltz" }],
      },
    },
  },

  landing_veil: {
    id: "landing_veil",
    entries: [{ node: "look" }],
    nodes: {
      look: {
        lines: [N("Behind you the bridge fades into warm mist. The way home will open again when the candles burn low — not yet.")],
      },
    },
  },

  spirit_bark: {
    id: "spirit_bark",
    entries: [{ cond: { flag: "gate_open" }, node: "after" }, { node: "bark" }],
    nodes: {
      bark: { lines: [{ speaker: "", text: "\"A warm one! Don't mind us, dear — we're practising our arrival dance. It's been a while since the bells rang.\"" }] },
      after: { lines: [{ speaker: "", text: "\"The bells! Oh, I could rattle right out of my shoes!\"" }] },
    },
  },
  ...CITY_DIALOGUES,
  ...QUIET_DIALOGUES,
};
