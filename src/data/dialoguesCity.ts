import type { DialogueLine, DialogueScript } from "../systems/dialogue";

/**
 * Part Two: the City of the Remembered. Every major character has a problem
 * tied to a memory, a promise or an unfinished song; choices move their trust
 * (shown in the journal with the reason) and change what they say later.
 */
export const CITY_SPEAKERS: Record<string, { colour: string; title: string }> = {
  Lucho: { colour: "#D99A4E", title: "luthier" },
  "Doña Quica": { colour: "#F48FB1", title: "pastry seller" },
  Pita: { colour: "#FFD54F", title: "courier" },
  "Maestro Ruperto": { colour: "#E4572E", title: "bandleader" },
  Chela: { colour: "#F06292", title: "trumpeter" },
  Rosalba: { colour: "#8FD6A8", title: "gardener" },
  "Joaquín": { colour: "#9FB8E8", title: "waiting at the gate" },
  "Archivist Severo": { colour: "#C9B48A", title: "keeper of the forgotten" },
  "Don Anselmo": { colour: "#5FE0E8", title: "lift operator" },
  Memory: { colour: "#E8D5A8", title: "a remembered moment" },
  Celestina: { colour: "#FFC75A", title: "a voice from 1911" },
  Busker: { colour: "#B57BD6", title: "accordion busker" },
  Spirit: { colour: "#A9C7E8", title: "" },
  Clerk: { colour: "#A9A9C8", title: "archive clerk" },
};

const N = (text: string): DialogueLine => ({ speaker: "", text });
const say =
  (speaker: string) =>
  (text: string, anim = "Talk"): DialogueLine => ({ speaker, text, anim });
const nico = (text: string, anim?: string): DialogueLine => ({ speaker: "Nico", text, anim });
const lucho = say("Lucho");
const quica = say("Doña Quica");
const pita = say("Pita");
const rup = say("Maestro Ruperto");
const chela = say("Chela");
const ros = say("Rosalba");
const joaq = say("Joaquín");
const sev = say("Archivist Severo");
const ans = say("Don Anselmo");
const mem = (text: string): DialogueLine => ({ speaker: "Memory", text });
const cel = (text: string): DialogueLine => ({ speaker: "Celestina", text });

const PEGS = ["tuning_peg_crates", "tuning_peg_roof", "tuning_peg_quica"];
const OFFERINGS = ["offering_comb", "offering_ring", "offering_candle", "offering_shoes"];
const LETTERS = ["letter_1", "letter_2", "letter_3"];

export const CITY_DIALOGUES: Record<string, DialogueScript> = {
  // ================================================================ Mercado de los Ecos
  pita: {
    id: "pita",
    entries: [
      { cond: { flag: "letters_delivered" }, node: "thanks" },
      { cond: { flag: "met_pita", item: LETTERS }, node: "letters" },
      { cond: { flag: "met_pita" }, node: "remind" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          pita("Nico Altamar? Living boy, marigold dust on his shoes, guitarrita on his back? Delivery!", "Wave"),
          nico("For me? Nobody here knows me."),
          pita("Somebody does. Official summons from the Archivo del Olvido. Wax seal and everything. I'll read it, my handwriting's better than his."),
          pita("'The songbook of Celestina Altamar, deposited in 1911, is held in the Archive. It is fading. It may be released to family on presentation of three Seals of Remembrance.' Signed, Archivist Severo."),
          nico("Celestina's songbook! Where do I get the seals?"),
          pita("You earn them. The Market, the Plaza and the Garden each give one to whoever helps them remember something they've lost. Round here that's what counts as money."),
        ],
        effects: [{ setFlag: "met_pita" }, { event: "pita:met" }],
        choices: [
          { text: "Who should I help first?", next: "who" },
          { text: "You look worried. Is something wrong?", next: "letters_ask" },
          { text: "Thanks, Pita. I'll find the seals.", next: "bye" },
        ],
      },
      who: {
        lines: [
          pita("Lucho the luthier, under the big guitar sign on the east side. He's been tuning the same unfinished guitar for fifty years."),
          pita("Maestro Ruperto runs the band in the Plaza del Compás, through the east arch. And Rosalba keeps the Garden, through the north gate. All three are… stuck. You'll see."),
          pita("The Archive's up at the top of the Barrio de los Puentes — the stairway at the north-east corner. Bring the seals there."),
        ],
        next: "bye",
      },
      letters_ask: {
        lines: [
          pita("Me? I dropped three letters in the Barrio de los Puentes. The wind up there is a pickpocket. One went in the canal, one caught on a lift cable, one blew up onto the highest roof."),
          pita("If you happen to see them… I'd owe you. Couriers never forget a favour. It's in the job description."),
        ],
        next: "bye",
      },
      bye: { lines: [pita("Off you go! And Nico — welcome to the City.", "Wave")] },
      remind: {
        lines: [pita("Seals from the Market, the Plaza and the Garden, then the Archive at the top of the Puentes. Your journal's map shows the way. And keep an eye out for my letters!")],
      },
      letters: {
        lines: [
          pita("My letters! All three! You climbed up for that roof one? You're braver than me.", "Cheer"),
          pita("This one's for Doña Quica, this one's for a spirit who moved house in 1953… and this one…"),
          pita("…is addressed to Maestro Ruperto. From Chela. Forty years late. Oh, that poor man's going to have to read it."),
          pita("Here's a courier's tip in return: lifts in the Puentes answer to 1 · 3 · 5, and the turntable bridge is worked by a crank on the hub tower. Don Anselmo can teach you the rest."),
        ],
        effects: [{ take: "letter_1" }, { take: "letter_2" }, { take: "letter_3" }, { setFlag: "letters_delivered" }, { trust: { who: "pita", delta: 2, why: "You found all three of her lost letters" } }],
      },
      thanks: { lines: [pita("Every letter delivered! My best week since the Day of the Dead started.", "Cheer")] },
    },
  },

  lucho: {
    id: "lucho",
    entries: [
      { cond: { flag: "lucho_restored", notItem: "echo_lucho" }, node: "late_reward" },
      { cond: { flag: "lucho_restored" }, node: "after" },
      { cond: { melody: "var_luthier" }, node: "go_play" },
      { cond: { flag: "lucho_pegs_given" }, node: "teach" },
      { cond: { item: PEGS, flag: "quica_sneaked", notFlag: "quica_forgiven" }, node: "pegs_stolen" },
      { cond: { item: PEGS }, node: "pegs" },
      { cond: { flag: "met_lucho" }, node: "remind" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          lucho("Mind the shavings. Rosewood, spruce, a little bit of fifty years of waiting."),
          nico("Is that guitar for someone?"),
          lucho("For my Amparo. I promised it for her fifteenth birthday. I died with it half-strung on this bench. She grew up. I stayed here, tuning."),
          lucho("And now I can't even remember the tuning she used to hum while I worked. Without it the guitar won't wake. And the three pegs that hold its last strings — gone."),
          lucho("Wait. Let me see that little thing on your back… five strings? A guitarrita from my workshop is built for seven. Who took off two strings?"),
          nico("It's always had five. It was my great-great-grandmother Celestina's."),
          lucho("Celestina… that name rings a bell like a cracked string. Bring me my three pegs and I'll put your two strings back — and you can help me remember Amparo's tuning."),
          lucho("The rosewood peg fell into the crate painted with a rosette — the ring around a guitar's soundhole. The bone peg blew up onto the arcade roof. And Doña Quica has the ebony one. Says I owe her for forty years of pastries."),
        ],
        effects: [{ setFlag: "met_lucho" }],
        choices: [
          { text: "I'll find your pegs, Lucho. I promise.", next: "promise", effects: [{ trust: { who: "lucho", delta: 1, why: "You promised to find his pegs" } }] },
          { text: "And in return you'll fix my guitarrita?", next: "deal" },
        ],
      },
      promise: { lines: [lucho("A promise. Careful with those, mijo. They last longer than we do.", "Sad")] },
      deal: { lines: [lucho("Seven strings for three pegs. A fair trade. The City runs on them.")] },
      remind: {
        lines: [lucho("The rosette crate by the west arcade, the arcade roof, and Doña Quica's stall. Three pegs. Your journal keeps a list if you lose count.")],
      },
      pegs_stolen: {
        lines: [
          lucho("Rosewood… bone… and ebony. Quica's peg." , "Talk"),
          lucho("Quica doesn't give anything away without making you sing for it. Did she give you this?"),
        ],
        choices: [
          {
            text: "No. I took it while she wasn't looking.",
            next: "owned_up",
            effects: [{ setFlag: "quica_owned_up" }, { trust: { who: "lucho", delta: 1, why: "You owned up to taking Quica's peg" } }],
          },
          { text: "Of course she gave it to me.", next: "lied", effects: [{ trust: { who: "lucho", delta: -1, why: "He could tell you lied about Quica's peg" } }] },
        ],
      },
      owned_up: {
        lines: [lucho("Hm. Then you'll say sorry to her, and so will I — I'll send her a guitar for her nephew. Honesty first, then strings.", "Sad")],
        next: "pegs",
      },
      lied: {
        lines: [lucho("…Quica keeps her pastries under glass and her pegs under her apron. I know when a peg's been borrowed. But I'll keep my word, even if you don't keep yours.", "Sad")],
        next: "pegs",
      },
      pegs: {
        lines: [
          lucho("All three! Look at them. Let's start with you, little guitarrita."),
          N("Lucho works quickly: two new strings, two bone pegs, a twist of the bridge. The guitarrita sounds suddenly wider, like a room with the windows thrown open."),
          lucho("Seven strings. Sol' and La' at the top. Celestina would've wanted the high notes back."),
        ],
        effects: [{ take: "tuning_peg_crates" }, { take: "tuning_peg_roof" }, { take: "tuning_peg_quica" }, { setFlag: "lucho_pegs_given" }, { setFlag: "seven_strings" }, { event: "lucho:fixing" }],
        next: "teach",
      },
      teach: {
        lines: [
          lucho("Now, the tuning. I remember my half: it climbs down, and back up, and then one step higher — like a girl on tiptoe to see over a workbench."),
          lucho("Listen, then play it back. Use your two new strings."),
        ],
        effects: [{ event: "lesson:var_luthier:lucho:lucho:guitar" }],
      },
      go_play: {
        lines: [lucho("You have it: 5 · 4 · 3 · 4 · 5 · 6. Now play it on Amparo's guitar, there on the bench. I can't. My hands only remember the shape.")],
      },
      late_reward: {
        lines: [lucho("Wait — you forgot these. Amparo would never forgive me.")],
        effects: [{ give: "echo_lucho" }, { give: "memory_order_slip" }, { give: "seal_market" }],
      },
      after: {
        lines: [
          lucho("Every evening she comes to the market now. Amparo. She plays it badly and laughs about it. Best sound in the City.", "Dance"),
          lucho("Your great-great-grandmother bought her guitarrita here, you know. Seven strings. I remember now — she said she needed two spare for an answer she hadn't heard yet."),
        ],
      },
    },
  },

  lucho_memory: {
    id: "lucho_memory",
    entries: [{ node: "vision" }],
    nodes: {
      vision: {
        lines: [
          mem("A workshop full of evening light. A girl of fourteen sits on the bench, swinging her feet, humming while her father files a bridge."),
          mem("'Five, four, three, four, five — and six, Papá. It goes up at the end, like a question.' 'Questions are for when you're fifteen, mija.'"),
          mem("He never heard her play it. But she did. Every birthday, on a borrowed guitar, she played it for him."),
          lucho("…Amparo. She played it every year. And I was here all along, tuning the wrong strings.", "Sad"),
          lucho("Thank you, mijo. Take this. And this — I found it in the drawer when I remembered. It's yours more than mine."),
          N("An old order slip: 'One guitarrita, seven strings, for Srta. Celestina Altamar. To be collected the night of the Arch. 1911.'"),
          lucho("The Market's seal. You've earned it. Go and tell that stubborn Archivist I said so."),
        ],
        effects: [
          { setFlag: "lucho_restored" },
          { give: "echo_lucho" },
          { give: "memory_order_slip" },
          { give: "seal_market" },
          { trust: { who: "lucho", delta: 2, why: "You helped him finish Amparo's guitar" } },
          { event: "lucho:restored" },
        ],
      },
    },
  },

  amparo_guitar: {
    id: "amparo_guitar",
    entries: [
      { cond: { melody: "var_luthier" }, node: "ready" },
      { cond: { flag: "seven_strings" }, node: "strung" },
      { node: "bare" },
    ],
    nodes: {
      bare: { lines: [N("A beautiful guitar of pale spruce, seven pegs, only four strings. A paper tag on the neck: 'For A., on her fifteenth.' Three peg-holes are empty.")] },
      strung: { lines: [N("All seven strings are on now, but slack. Lucho needs to teach you how it should be tuned.")] },
      ready: { lines: [N(`The strings wait. Raise your guitarrita and play the Luthier's Tuning here: 5 · 4 · 3 · 4 · 5 · 6.`)] },
    },
  },

  quica: {
    id: "quica",
    entries: [
      { cond: { flag: "quica_sneaked", notFlag: "quica_forgiven" }, node: "sneaked" },
      { cond: { flag: "quica_told_skylight" }, node: "after" },
      { cond: { any: [{ item: "tuning_peg_quica" }, { flag: "lucho_pegs_given" }], trustAtLeast: { quica: 0 } }, node: "tell_skylight" },
      { cond: { any: [{ item: "tuning_peg_quica" }, { flag: "lucho_pegs_given" }] }, node: "after" },
      { cond: { flag: "quica_asked_song" }, node: "waiting_song" },
      { cond: { flag: "met_quica" }, node: "ask" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          quica("Conchas, orejas, pan de muerto still warm from an oven that closed in 1962. What'll it be, living boy?"),
          nico("Actually… Lucho says you have one of his tuning pegs."),
          quica("Ha! The ebony one. Collateral. That man has owed me for pastries since before the bridge was built."),
        ],
        effects: [{ setFlag: "met_quica" }],
        next: "ask",
      },
      ask: {
        lines: [quica("So. The peg. You want it, I can see it on your face. How are you going to get it?")],
        choices: [
          { text: "Ask honestly: could I have it, please? It's for his daughter's guitar.", next: "honest" },
          {
            text: "(Point at a passing alebrije and slip the peg off the counter)",
            next: "sneak",
            effects: [{ give: "tuning_peg_quica" }, { setFlag: "quica_sneaked" }, { trust: { who: "quica", delta: -2, why: "You took her peg behind her back" } }],
          },
          { text: "I'll come back later.", next: "later" },
        ],
      },
      honest: {
        lines: [
          quica("For Amparo's guitar? Hm. Honest, and for a good reason. Rare as a cold concha."),
          quica("I'll trade. Not for coins — for a song. Something with family in it. I haven't heard a family song since my own forgot me."),
        ],
        choices: [
          { text: "I'll play you the Calling Tune.", cond: { melody: "calling_tune" }, next: "song_yes", effects: [{ setFlag: "quica_asked_song" }] },
          {
            text: "I'm not much of a player. Could you just… give it to me?",
            next: "just_give",
            effects: [{ give: "tuning_peg_quica" }, { trust: { who: "quica", delta: 1, why: "You asked her honestly" } }],
          },
        ],
      },
      song_yes: { lines: [quica("Go on then. Raise that little guitar. I'm listening.", "Idle")], effects: [{ event: "hint:play_here" }] },
      just_give: {
        lines: [quica("Pff. Take it. Tell Lucho the debt is now forty years and one peg. And come back when you've learned to play something.")],
      },
      waiting_song: { lines: [quica("Well? I'm still waiting for my song. The Calling Tune, you said.")], effects: [{ event: "hint:play_here" }] },
      sneak: {
        lines: [
          N("Doña Quica turns to look. The peg is in your pocket before she turns back."),
          quica("…Hm. I could have sworn I left something on this counter."),
        ],
      },
      later: { lines: [quica("The pastries won't get any fresher. Then again, they haven't since 1962.")] },
      sneaked: {
        lines: [quica("You. Pastry-thief. Peg-thief. I counted my counter twice.", "Sad")],
        choices: [
          {
            text: "I'm sorry. I should have asked.",
            next: "forgiven",
            effects: [{ setFlag: "quica_forgiven" }, { trust: { who: "quica", delta: 1, why: "You came back and apologised" } }],
          },
          { text: "(Say nothing)", next: "cold" },
        ],
      },
      forgiven: {
        lines: [quica("…Hmph. Lucho sent a note saying the same, the old fool. Fine. Next time, ask. I'm nicer than I look.")],
        next: "tell_skylight",
      },
      cold: { lines: [quica("Then buy something or move along.")] },
      tell_skylight: {
        lines: [
          quica("I'll tell you something nobody else will. That Archivist, Severo — he hides things on his roof. Loose tile above the skylight."),
          quica("From the trumpeter's roof in the Puentes, the chimneys run all the way across. A good jumper could walk it. I did, when I was alive and nosy."),
        ],
        effects: [{ setFlag: "quica_told_skylight" }],
      },
      after: { lines: [quica("Take a concha for the road. No, it's free. Don't tell anyone, I have a reputation.")] },
    },
  },

  quica_sung: {
    id: "quica_sung",
    entries: [{ node: "sung" }],
    nodes: {
      sung: {
        lines: [
          quica("Oh… oh, that's a calling song. My mother used to whistle one like that across the rooftops to get us home for supper.", "Cheer"),
          quica("Here. The peg. And a secret, because you paid me in better coin than I asked for."),
        ],
        effects: [{ give: "tuning_peg_quica" }, { setFlag: "quica_sung" }, { trust: { who: "quica", delta: 2, why: "You played her a song from your family" } }],
        next: "secret",
      },
      secret: {
        lines: [
          quica("Archivist Severo hides things on his roof. From the trumpeter's roof in the Puentes, the chimneys make a path across to it. Look under the loose tile above the skylight."),
        ],
        effects: [{ setFlag: "quica_told_skylight" }],
      },
    },
  },

  busker: {
    id: "busker",
    entries: [{ cond: { flag: "lucho_restored" }, node: "after" }, { node: "intro" }],
    nodes: {
      intro: {
        lines: [
          { speaker: "Busker", text: "Everything in this market was made by someone who remembered how. My accordion? I remembered the bellows first, then the buttons, then the song.", anim: "Talk" },
          { speaker: "Busker", text: "The Instrument Tree in the middle grows whatever people stop playing. Sad tree. Pretty, though." },
        ],
      },
      after: {
        lines: [{ speaker: "Busker", text: "Did you hear? Lucho's guitar woke up. Half the market cried into their churros. The other half pretended it was the onions.", anim: "Cheer" }],
      },
    },
  },

  market_vendor: {
    id: "market_vendor",
    entries: [{ node: "pots" }],
    nodes: {
      pots: {
        lines: [
          { speaker: "Spirit", text: "Every pot here holds a smell somebody remembered: rain on hot stone, cinnamon, a grandfather's coat. Two pesos for a sniff." },
          { speaker: "Spirit", text: "No? Suit yourself. The empty ones are the saddest. Nobody remembered anything to put in them." },
        ],
      },
    },
  },

  instrument_tree: {
    id: "instrument_tree",
    entries: [{ node: "plaque" }],
    nodes: {
      plaque: {
        lines: [
          N("A brass plaque at the foot of the tree: 'EL ÁRBOL DE LOS INSTRUMENTOS. Planted by the musicians' guild. It grows the instruments the living stop playing.'"),
          N("Someone has scratched underneath: 'and drops them when someone picks one up again.'"),
        ],
      },
    },
  },

  crate_sun: {
    id: "crate_sun",
    entries: [{ node: "c" }],
    nodes: { c: { lines: [N("A crate painted with a bright sun. Inside: maracas, a lot of sawdust, and no peg. The rosette is a ring pattern — this isn't it.")] } },
  },
  crate_moon: {
    id: "crate_moon",
    entries: [{ node: "c" }],
    nodes: { c: { lines: [N("A crate painted with a crescent moon. Inside: drumheads stacked like tortillas. No peg here.")] } },
  },
  crate_star: {
    id: "crate_star",
    entries: [{ node: "c" }],
    nodes: { c: { lines: [N("A crate painted with a five-pointed star. Inside: bundles of strings, neatly labelled. No peg — but the labels say 'for Lucho', so you're close.")] } },
  },
  crate_rosette: {
    id: "crate_rosette",
    entries: [
      { cond: { any: [{ item: "tuning_peg_crates" }, { flag: "lucho_pegs_given" }] }, node: "empty" },
      { cond: { flag: "met_lucho" }, node: "find" },
      { node: "early" },
    ],
    nodes: {
      early: { lines: [N("A crate painted with three teal rings, like the rosette around a guitar's soundhole. Packed with wood shavings that smell of rosewood.")] },
      find: {
        lines: [N("A crate painted with a rosette of three teal rings. You dig through the rosewood shavings… and there it is: a dark rosewood tuning peg.")],
        effects: [{ give: "tuning_peg_crates" }],
      },
      empty: { lines: [N("Just rosewood shavings now. They smell wonderful.")] },
    },
  },

  // ================================================================ Plaza del Compás
  ruperto: {
    id: "ruperto",
    entries: [
      { cond: { melody: "var_trumpet", notItem: "seal_plaza" }, node: "seal" },
      { cond: { flag: "ruperto_confronted", notItem: "echo_ruperto" }, node: "late_echo" },
      { cond: { flag: "ruperto_confronted", melody: "var_trumpet" }, node: "after" },
      { cond: { flag: "ruperto_secret", notFlag: "seven_strings" }, node: "need_strings" },
      { cond: { flag: "ruperto_secret" }, node: "teach_secret" },
      { cond: { flag: "chela_returned" }, node: "go_chela" },
      { cond: { item: "trumpet_mute" }, node: "confront" },
      { cond: { flag: "ruperto_lied" }, node: "remind" },
      { cond: { flag: "band_played" }, node: "lie" },
      { cond: { flag: "met_ruperto" }, node: "invite" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          rup("¡Un vivo! A living boy in my plaza! With an instrument! Tonight the gods of tempo smile on Ruperto!", "Cheer"),
          rup("You'll have heard of El Paso del Compás. Everyone has. Written by me, played by me, adored by — well. Everyone."),
          rup("Play along with my band. If you can keep up, we'll talk about the Plaza's seal."),
        ],
        effects: [{ setFlag: "met_ruperto" }],
        next: "invite",
      },
      invite: {
        lines: [rup("Ready? Step onto the stage with us. Pluck each note as it reaches the line. If we're too fast, ask — we can slow down. A little.")],
        choices: [
          { text: "Let's play!", next: "go" },
          { text: "Not yet.", next: "later" },
        ],
      },
      go: { lines: [rup("¡Uno, dos, tres, cuatro!", "Play")], effects: [{ event: "rhythm:band" }] },
      later: { lines: [rup("The stage waits. The stage always waits. It's very patient. Unlike me.")] },
      lie: {
        lines: [
          rup("¡BRAVO! The crowd adores you! The crowd adores me through you!", "Cheer"),
          nico("It felt like something was missing, though. After the tag, the band stops — like it's waiting for someone to answer."),
          rup("…Missing? Nothing is missing. I wrote every note. Every single one."),
          rup("There used to be a trumpet part. Chela played it. Then she quit. Ungrateful. Went up to the rooftops of the Puentes to sulk."),
          rup("The Plaza's seal goes to whoever completes the Paso. It can't be completed without its answer. And only Chela ever played the answer right. So. No seal. Very sad."),
        ],
        effects: [{ setFlag: "ruperto_lied" }],
        choices: [
          { text: "Then I'll go and find Chela.", next: "find" },
          { text: "You said you wrote every note. Did you write the answer too?", next: "push" },
        ],
      },
      push: { lines: [rup("I— of course! Who else? Go and ask her yourself, if you like. Up in the Puentes. On the highest roof. She won't come down.", "Sad")] },
      find: { lines: [rup("Good luck. She won't come. She never comes.", "Sad")] },
      remind: { lines: [rup("Chela's up on the highest roof in the Barrio de los Puentes. The stairway at the north-east of the market. Not that I care.")] },
      confront: {
        lines: [
          nico("Chela gave me this. Her trumpet mute."),
          N("Scratched into the brass, in a girl's careful letters: the answer phrase — 6 · 5 · 4 · 5 · 6 · 7 — and the name CHELA, aged 12."),
          rup("…She kept it. All these years.", "Sad"),
          rup("She was twelve. She played the answer back at me in rehearsal and it was the best thing I'd ever heard. I put it in the Paso. I put my name on it. And she stopped speaking to me."),
          rup("If people know, they'll stop clapping. I'm nothing without the clapping, mijo. What do I do?"),
        ],
        choices: [
          {
            text: "Tell everyone the truth. Chela wrote the answer.",
            next: "truth",
            effects: [
              { setFlag: "ruperto_confronted" },
              { setFlag: "chela_returned" },
              { give: "echo_ruperto" },
              { trust: { who: "ruperto", delta: 1, why: "You gave him the chance to tell the truth himself" } },
              { trust: { who: "chela", delta: 2, why: "You made sure the Plaza knew she wrote the answer" } },
            ],
          },
          {
            text: "Keep your secret. Just ask her to come back.",
            next: "secret",
            effects: [
              { setFlag: "ruperto_confronted" },
              { setFlag: "ruperto_secret" },
              { give: "echo_ruperto" },
              { trust: { who: "ruperto", delta: 1, why: "You kept his secret" } },
              { trust: { who: "chela", delta: -1, why: "You let Ruperto keep the credit for her answer" } },
            ],
          },
        ],
      },
      truth: {
        lines: [
          rup("…Sí. Sí. Everyone! Listen! The answer in El Paso del Compás was written by a girl of twelve named Chela. Not me. Never me.", "Sad"),
          N("For a moment the plaza is silent. Then someone starts to clap — not for Ruperto. For the empty chair."),
          chela("…About time, old man.", "Talk"),
        ],
        effects: [{ event: "chela:return" }],
      },
      secret: {
        lines: [
          rup("Thank you, thank you. I'll— I'll send her a note. A nice one. And I'll teach you the answer myself, so the Paso can be finished."),
          N("He looks relieved. He doesn't look happy."),
        ],
        next: "teach_secret",
      },
      need_strings: {
        lines: [rup("The answer climbs to La — your little guitarrita can't reach it with five strings. Lucho in the market could fix that, if he's in a fixing mood.")],
      },
      teach_secret: {
        lines: [rup("The answer. 6 · 5 · 4 · 5 · 6 · 7. Listen, then play. I'll take the trumpet part.")],
        choices: [
          { text: "Teach me.", cond: { flag: "seven_strings" }, next: "lesson_secret" },
          { text: "My guitarrita can't reach La yet.", cond: { notFlag: "seven_strings" }, next: "need_strings" },
          {
            text: "Actually — she deserves the credit. Tell them, Maestro.",
            next: "truth",
            effects: [
              { clearFlag: "ruperto_secret" },
              { setFlag: "chela_returned" },
              { trust: { who: "chela", delta: 2, why: "You changed your mind and made Ruperto tell the truth" } },
            ],
          },
        ],
      },
      lesson_secret: { lines: [rup("¡Escucha!", "Play")], effects: [{ event: "lesson:var_trumpet:ruperto:ruperto:brass" }] },
      go_chela: { lines: [rup("Talk to Chela. It's her answer. She'll teach it better than I ever played it.", "Talk")] },
      late_echo: { lines: [rup("Wait — take this. It's how it really happened. Somebody should keep it.")], effects: [{ give: "echo_ruperto" }] },
      seal: {
        lines: [
          rup("The Paso is whole again. Question and answer. Take the Plaza's seal — you earned it twice over.", "Cheer"),
        ],
        effects: [{ give: "seal_plaza" }],
        next: "after",
      },
      after: {
        lines: [rup("I still get applause, you know. Less. But it sounds better.", "Talk")],
      },
    },
  },

  chela_plaza: {
    id: "chela_plaza",
    entries: [
      { cond: { melody: "var_trumpet", notItem: "seal_plaza" }, node: "seal" },
      { cond: { melody: "var_trumpet" }, node: "after" },
      { cond: { flag: "seven_strings" }, node: "teach" },
      { node: "strings" },
    ],
    nodes: {
      teach: {
        lines: [
          chela("So. You want my answer. Somebody played me a question once, when I was very small. Five notes, from a girl with a funny little guitar. I've been answering it all my life."),
          chela("It goes up past where your old strings reach. Listen."),
        ],
        effects: [{ event: "lesson:var_trumpet:chela:chela_plaza:brass" }],
      },
      strings: { lines: [chela("My answer goes up to La. You need seven strings for that. Lucho in the market fixes guitarritas — if he's still talking to anyone.")] },
      seal: {
        lines: [
          chela("Not bad for a living kid. Ruperto! Give the boy the seal before I change my mind about coming back.", "Cheer"),
          rup("¡Sí, sí! The Plaza's seal. With the thanks of the whole band."),
        ],
        effects: [{ give: "seal_plaza" }, { trust: { who: "chela", delta: 1, why: "You learned her answer and played it right" } }],
      },
      after: {
        lines: [chela("That girl with the guitarrita… she had your face, you know. Same frown when she was concentrating.", "Talk")],
      },
    },
  },

  empty_chair: {
    id: "empty_chair",
    entries: [{ node: "c" }],
    nodes: { c: { lines: [N("An empty chair at the end of the band's row, with a trumpet-shaped dent in the cushion. The name on the back has been painted over, badly: 'CH—'.")] } },
  },

  plaza_spirit: {
    id: "plaza_spirit",
    entries: [{ cond: { flag: "chela_returned" }, node: "after" }, { cond: { flag: "ruperto_secret" }, node: "secret" }, { node: "intro" }],
    nodes: {
      intro: {
        lines: [
          { speaker: "Spirit", text: "Ruperto's band is good. Ruperto is… loud. The best part of the Paso used to be the trumpet. Now there's a hole in the song you could drive a hearse through." },
        ],
      },
      secret: { lines: [{ speaker: "Spirit", text: "The band sounds whole again, but the Maestro won't look anyone in the eye. Funny, that." }] },
      after: { lines: [{ speaker: "Spirit", text: "Chela's back! And now the Paso ends with the answer, like it was always meant to. I've danced three times. My knees are dust. Worth it.", anim: "Cheer" }] },
    },
  },

  metronome: {
    id: "metronome",
    entries: [{ node: "c" }],
    nodes: {
      c: {
        lines: [
          N("A tall metronome ticks on its own at the edge of the plaza. The plaque reads: 'TEMPO IS A PROMISE. — The Musicians' Guild.'"),
          N("Under it, a smaller, kinder note: 'If the band is too quick for you, ask them to slow down. Good bands always will.'"),
        ],
      },
    },
  },

  // ================================================================ Jardín de las Ofrendas
  rosalba: {
    id: "rosalba",
    entries: [
      { cond: { flag: "rosalba_woven", notFlag: "rosalba_restored" }, node: "memory" },
      { cond: { flag: "rosalba_restored", notItem: "echo_rosalba" }, node: "late_reward" },
      { cond: { melody: "var_garden", notItem: "seal_garden" }, node: "seal" },
      { cond: { flag: "rosalba_restored", notMelody: "var_garden" }, node: "teach" },
      { cond: { flag: "rosalba_restored" }, node: "after" },
      { cond: { flag: "met_rosalba", item: OFFERINGS }, node: "ready" },
      { cond: { flag: "met_rosalba" }, node: "remind" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          ros("Careful where you step — every flower here is an offering somebody's family left. I keep them watered. Somebody has to.", "Idle"),
          nico("You're… a bit see-through."),
          ros("Am I? I suppose I am. I've forgotten my own wedding day, you see. When you forget the day you were happiest, you start to fade."),
          ros("Four offerings from that day blew all over the garden in the last wind. A comb, a ring, a candle and a pair of dancing shoes. If they were back on my loom, maybe I'd remember."),
          ros("The comb fell under the weeping willow. The ring's on the far bank of the pond — the lily pads will hold you. The candle's in the chapel niche, but it only lights for a family song. The shoes… somewhere high. I was always losing my shoes."),
        ],
        effects: [{ setFlag: "met_rosalba" }],
        choices: [
          { text: "I'll find all four for you.", next: "promise", effects: [{ trust: { who: "rosalba", delta: 1, why: "You offered to find her offerings" } }] },
          { text: "Who's the man waiting at the gate?", next: "joaquin" },
        ],
      },
      promise: { lines: [ros("You're kind. Bring them to the loom by the pond when you have all four. Take your time — I'm not going anywhere. Not quickly, anyway.")] },
      joaquin: {
        lines: [
          ros("Him? He comes every day at the same time and waits by the gate. He's very polite. He never says who he's waiting for."),
          ros("Now, the offerings — the willow, the far bank, the chapel niche, and somewhere high. Bring them to the loom."),
        ],
      },
      remind: { lines: [ros("The comb under the willow, the ring across the lily pads, the candle in the chapel niche, the shoes somewhere high. Then the loom by the pond.")] },
      ready: { lines: [ros("You found them all! Put them on the loom, there by the pond. Put the day back in order — I'll try to remember with you.", "Cheer")] },
      memory: {
        lines: [
          mem("A white chapel, a windy afternoon. A young man on the steps, frantically weaving a ring from a marigold stem. 'Joaquín, you forgot the ring.' 'I didn't forget it. I'm making it.'"),
          mem("Evening in the courtyard. The band starts a waltz, led by a girl with a seven-string guitarrita, laughing — she has turned a little five-note phrase upside down and made it dance."),
          ros("…Joaquín. JOAQUÍN! You've waited at that gate every day!", "Cheer"),
          joaq("Every day, mi vida. I didn't want to rush you.", "Talk"),
          ros("And the girl leading the waltz — she had a guitarrita like yours, Nico. She played my wedding song. I remember it now. Let me teach it to you."),
        ],
        effects: [
          { setFlag: "rosalba_restored" },
          { take: "offering_comb" },
          { take: "offering_ring" },
          { take: "offering_candle" },
          { take: "offering_shoes" },
          { give: "echo_rosalba" },
          { give: "memory_wedding_song" },
          { trust: { who: "rosalba", delta: 2, why: "You gave her wedding day back to her" } },
        ],
        choices: [
          { text: "(Give her the lace veil from the island, too)", cond: { item: "offering_veil" }, next: "veil", effects: [{ take: "offering_veil" }, { trust: { who: "rosalba", delta: 1, why: "You found her mother's veil" } }] },
          { text: "Welcome back, Rosalba.", next: "teach" },
        ],
      },
      veil: {
        lines: [ros("My mother's veil… she pinned one petal under it, for luck. It's still there. Oh, Nico.", "Cheer")],
        next: "teach",
      },
      teach: {
        lines: [ros("The Garden Waltz. Three, four, five, four, three — and down to one, like a bow at the end of a dance.")],
        effects: [{ event: "lesson:var_garden:rosalba:rosalba:musicbox" }],
      },
      late_reward: { lines: [ros("I almost forgot — these are yours.")], effects: [{ give: "echo_rosalba" }, { give: "memory_wedding_song" }] },
      seal: {
        lines: [ros("The Garden's seal, with my love. And if you see that girl with the guitarrita again — tell her the bride still dances.", "Cheer")],
        effects: [{ give: "seal_garden" }],
      },
      after: { lines: [ros("Joaquín waters the flowers now. He drowns them, mostly. I don't mind.", "Dance")] },
    },
  },

  joaquin: {
    id: "joaquin",
    entries: [{ cond: { flag: "rosalba_restored" }, node: "after" }, { node: "before" }],
    nodes: {
      before: {
        lines: [
          joaq("Good evening. I'm waiting for someone. She waters everyone's offerings but her own.", "Idle"),
          joaq("She doesn't know me any more. That's all right. I'll wait. I'm good at waiting. I made a ring out of a marigold stem once; I can wait for anything."),
        ],
      },
      after: { lines: [joaq("Fifty-one years, three months and a few days. Worth every one.", "Dance")] },
    },
  },

  niche: {
    id: "niche",
    entries: [{ cond: { flag: "niche_lit" }, node: "lit" }, { node: "cold" }],
    nodes: {
      cold: {
        lines: [
          N("A little chapel niche, and in it a tall wedding candle, cold. A painted plaque: '3 · 2 · 1 · 2 · 3 — a family's phrase lights the way.'"),
          N("You know that phrase. It's Celestina's, from the music box at home. Raise your guitarrita and play it here."),
        ],
        effects: [{ event: "hint:play_here" }],
      },
      lit: { lines: [N("The candle burns steadily now.")] },
    },
  },

  loom: {
    id: "loom",
    entries: [{ cond: { flag: "met_rosalba" }, node: "need" }, { node: "early" }],
    nodes: {
      early: { lines: [N("A loom strung with glowing threads, four empty hooks hanging from its beam. A garden tool rests against it. Its keeper must be nearby.")] },
      need: { lines: [N("Four empty hooks wait on the loom's beam: one for each offering. You need the comb, the ring, the candle and the shoes.")] },
    },
  },

  // ================================================================ Barrio de los Puentes
  anselmo: {
    id: "anselmo",
    entries: [{ cond: { melody: "lift_call" }, node: "again" }, { node: "intro" }],
    nodes: {
      intro: {
        lines: [
          ans("Lifts up, lifts down! The Barrio runs on bells and patience, young man. No ropes to pull — they listen."),
          ans("Play 1 · 3 · 5 standing on a deck and up she goes. Play 5 · 3 · 1 and she comes down to you. Let me teach you the call properly."),
        ],
        effects: [{ teach: "lift_down" }, { event: "lesson:lift_call:anselmo:anselmo:bell" }],
      },
      again: {
        lines: [
          ans("Up is 1 · 3 · 5. Down is 5 · 3 · 1. Stand on the deck, or right beside it, and play."),
          ans("At the top, the hub tower has a turntable bridge. Turn the crank to swing it: north to the Archive, east to the trumpeter's roof, south to the quick way down. The compass on the floor says which is which."),
        ],
      },
    },
  },

  chela: {
    id: "chela",
    entries: [{ cond: { flag: "met_chela" }, node: "again" }, { node: "intro" }],
    nodes: {
      intro: {
        lines: [
          chela("If Ruperto sent you, you can climb right back down.", "Sad"),
          nico("He didn't send me. He said you wrote nothing and quit."),
          chela("Ha! Of course he did. I wrote the answer, kid. The best part of his precious Paso. I was twelve. He put his name on it and I've never played it since."),
          chela("I learned it from a girl in the plaza, a long time ago. She played a little five-note question on a guitarrita, and I answered it on my trumpet. She wrote my name next to it in her songbook."),
        ],
        choices: [
          { text: "I believe you.", next: "believe", effects: [{ trust: { who: "chela", delta: 1, why: "You believed her straight away" } }] },
          { text: "How do I know you're telling the truth?", next: "doubt", effects: [{ trust: { who: "chela", delta: -1, why: "You doubted her" } }] },
        ],
      },
      believe: {
        lines: [chela("…Huh. First one in forty years. Here — take my mute. My answer's scratched into it. Show it to him. If he has a heart left, he'll know what to do.", "Talk")],
        effects: [{ give: "trumpet_mute" }, { setFlag: "met_chela" }, { event: "chela:mute" }],
      },
      doubt: {
        lines: [chela("Fair. Everyone believes the man with the big hat. Here — my mute. My answer's scratched into it, with my name, in my twelve-year-old handwriting. Show him that.", "Sad")],
        effects: [{ give: "trumpet_mute" }, { setFlag: "met_chela" }, { event: "chela:mute" }],
      },
      again: {
        lines: [chela("Go on, show him the mute. I'll be up here, not caring. Loudly.", "Sad")],
      },
    },
  },

  severo_door: {
    id: "severo_door",
    entries: [{ cond: { item: ["seal_market", "seal_plaza", "seal_garden"] }, node: "open" }, { cond: { flag: "met_severo" }, node: "remind" }, { node: "closed" }],
    nodes: {
      closed: {
        lines: [
          sev("The Archivo del Olvido is closed to visitors. It is always closed to visitors. That is rather the point.", "Idle"),
          nico("Pita brought me your letter. I'm Nico Altamar. I've come for Celestina's songbook."),
          sev("…Altamar. So someone came after all. Rules are rules: three Seals of Remembrance. The Market, the Plaza and the Garden. Then the door."),
        ],
        effects: [{ setFlag: "met_severo" }],
      },
      remind: { lines: [sev("Three seals. Market, Plaza, Garden. Your journal will tell you which you're missing. I will not.")] },
      open: {
        lines: [
          sev("The Market's seal. The Plaza's. The Garden's. You've helped three people remember. That is what the seals are for.", "Talk"),
          sev("Come in, Nico Altamar. Mind the shelves. Some of the memories in there have nobody left to visit them."),
        ],
        effects: [{ setFlag: "met_severo" }, { setFlag: "archive_open" }, { trust: { who: "severo", delta: 1, why: "You earned all three seals" } }, { event: "severo:open" }],
      },
    },
  },

  compass_rose: {
    id: "compass_rose",
    entries: [{ node: "c" }],
    nodes: {
      c: {
        lines: [
          N("A compass rose painted on the hub tower's floor. ARCHIVO points north. LA TROMPETA points east, to the pink tower. BAJADA points south, back over the quick lift. ASCENSORES points west, toward the lifts you came up."),
          N("Turn the crank to swing the bridge. If it's pointing the wrong way when you're on a landing, pull the bell-rope there to call it back."),
        ],
      },
    },
  },

  bridges_spirit: {
    id: "bridges_spirit",
    entries: [{ node: "c" }],
    nodes: {
      c: {
        lines: [
          { speaker: "Spirit", text: "Every bridge in this barrio was built by somebody missing somebody on the other side. That one's from a baker to his brother. That one's from a girl to her dog.", anim: "Sad" },
          { speaker: "Spirit", text: "Mine's still half-built. I can't remember who I was building it to. Isn't that silly?" },
        ],
      },
    },
  },

  skylight_letter: {
    id: "skylight_letter",
    entries: [{ node: "c" }],
    nodes: {
      c: {
        lines: [
          N("Under a loose tile beside the skylight: a letter, sealed with marigold-yellow wax, addressed in a looping hand: 'For Severo, to open when somebody from my family comes.'"),
          N("It is not addressed to you. It feels important to bring it to him."),
        ],
        effects: [{ give: "memory_skylight_letter" }],
      },
    },
  },

  // ================================================================ Archivo del Olvido
  severo: {
    id: "severo",
    entries: [
      { cond: { flag: "part2_complete" }, node: "end" },
      { cond: { flag: "celestina_woven", notFlag: "celestina_restored" }, node: "memory_again" },
      { cond: { flag: "celestina_restored" }, node: "go_door" },
      { cond: { item: "memory_skylight_letter", notFlag: "severo_letter_seen" }, node: "letter" },
      { cond: { flag: ["severo_drawer", "lectern_1", "lectern_2", "lectern_3"] }, node: "loom_ready" },
      { cond: { flag: "severo_drawer" }, node: "remind" },
      { node: "drawer" },
    ],
    nodes: {
      drawer: {
        lines: [
          sev("This is where the City keeps what nobody visits. Every jar is a memory. When the last person who remembers it forgets, it comes here, and dims.", "Talk"),
          sev("Celestina's songbook is here. I promised her I'd keep it until her family came. But you were all so slow, and the pages… faded. They're blank now."),
          nico("Can we bring them back?"),
          sev("Perhaps. The three lecterns want the three songs this City lent her that night: the luthier's tuning, the trumpeter's answer, the bride's waltz. Play each at its lectern."),
          sev("Then the loom. I kept five pieces of her night in my drawer. Weave them in order and the book may remember itself."),
        ],
        effects: [{ setFlag: "severo_drawer" }, { event: "severo:drawer" }],
      },
      remind: {
        lines: [sev("Three lecterns: Tuning on the left, Answer in the middle, Waltz on the right. Read the pages if you've forgotten how they go. Then the loom.")],
      },
      loom_ready: { lines: [sev("All three lecterns glow. I haven't seen that since 1911. The loom is ready, Nico. Put her night back together.", "Talk")] },
      letter: {
        lines: [
          sev("That wax. That handwriting. Where did you— my roof. Of course. Quica.", "Sad"),
          N("Severo reads it twice. His hands shake."),
          sev("'Severo — keep my songbook safe until somebody from my family comes. If they're slow, don't be cross with them. Families are slow. — C.'"),
          sev("I was cross. For a hundred years. I let her pages fade because I thought nobody cared enough to come."),
        ],
        effects: [{ setFlag: "severo_letter_seen" }],
        choices: [
          { text: "You kept your promise. That's what matters.", next: "kind", effects: [{ trust: { who: "severo", delta: 1, why: "You told him he'd kept his promise" } }] },
          { text: "You could have looked for us.", next: "hard", effects: [{ trust: { who: "severo", delta: -1, why: "You blamed him for letting the songbook fade" } }] },
        ],
      },
      kind: { lines: [sev("…Thank you. I'll keep the letter, if you don't mind. It's the only one anyone ever wrote me.", "Talk")] },
      hard: { lines: [sev("Yes. I could have. You're right, and I don't have to like it.", "Sad")] },
      memory_again: { lines: [sev("The loom is still warm. Look again — quickly, before it cools.")], next: "go_mem" },
      go_mem: { lines: [], effects: [{ event: "celestina:restored" }] },
      go_door: { lines: [sev("The last door, at the end of the dais. Play her whole song. All eight notes. I'd like to hear it, too.")] },
      end: { lines: [sev("Go carefully in the Quiet Quarter. People there don't forget. They're forgotten. It's different.", "Sad")] },
    },
  },

  celestina_memory: {
    id: "celestina_memory",
    entries: [{ node: "vision" }],
    nodes: {
      vision: {
        lines: [
          mem("Sunset, 1911. The whole street hauls the last stone of the Old Arch into place. A girl of sixteen sits on a crate and hums five notes: three, two, one, two, three. A question."),
          mem("At dusk she runs to the luthier's for her new guitarrita. 'Seven strings, Lucho. Five for my question. Two for an answer I haven't found yet.'"),
          mem("In the plaza, a tiny girl with a battered trumpet plays something back at her: six, seven, six. Celestina writes it down, and writes CHELA next to it."),
          mem("At a wedding in a garden, she turns the question upside down and the bride and groom dance to it until the lanterns burn out."),
          mem("Almost dawn. She presses her songbook into the hands of a young clerk. 'Keep it until somebody from my family comes asking.'"),
          cel("Nico? Is that your name? You frown like my brother. Play it all the way through for me — the question and the answer together. Three, two, one, two, three… six, seven, six."),
          sev("…The pages are coming back. Look. Notes, everywhere. Her handwriting.", "Talk"),
          sev("All but the last page. Torn out. And there's a stamp on the stub: 'TRANSFERRED — BARRIO SILENCIOSO.' The Quiet Quarter."),
        ],
        effects: [{ setFlag: "celestina_restored" }, { give: "echo_severo" }, { give: "memory_last_page" }, { teach: "celestina_motif" }],
        next: "choice",
      },
      choice: {
        lines: [sev("Someone took her last page to the Quiet Quarter, where the City sends what it would rather not remember. I didn't stop them. I didn't even notice.", "Sad")],
        choices: [
          { text: "You kept everything else safe for a hundred years. Thank you.", next: "thanks", effects: [{ trust: { who: "severo", delta: 1, why: "You thanked him for keeping her songbook" } }] },
          { text: "Then you'll help me get it back.", next: "demand", effects: [{ trust: { who: "severo", delta: -1, why: "You told him it was his job to fix it" } }] },
        ],
      },
      thanks: { lines: [sev("…Play her song at the last door, Nico. Whole. The door has been waiting for it longer than I have.", "Talk")] },
      demand: { lines: [sev("Hm. Yes. I suppose I will. Play her song at the last door first. Whole.", "Idle")] },
    },
  },

  last_door: {
    id: "last_door",
    entries: [{ cond: { flag: "part2_complete" }, node: "open" }, { cond: { flag: "celestina_restored" }, node: "ready" }, { node: "shut" }],
    nodes: {
      shut: { lines: [N("A tall door with no handle, at the very end of the Archive. Its keyhole is shaped like a guitar's soundhole. Cold air, and silence, leak around its edges.")] },
      ready: { lines: [N("The keyhole glows. Celestina's whole motif — 3 · 2 · 1 · 2 · 3 · 6 · 7 · 6 — should fit it exactly.")] },
      open: {
        lines: [N("Through the open door: a pale, quiet street under a white sky. Somewhere down it is Celestina's last page.")],
        choices: [
          { text: "Step through into the Quiet Quarter", effects: [{ event: "door:quiet" }] },
          { text: "Not yet" },
        ],
      },
    },
  },

  last_door_open: {
    id: "last_door_open",
    entries: [{ cond: { trustAtLeast: { severo: 1 } }, node: "warm" }, { node: "cool" }],
    nodes: {
      warm: {
        lines: [
          sev("A hundred years I've stood by that door. I never once heard what was on the other side.", "Talk"),
          sev("When you go through, I'm coming with you. Somebody has to carry the catalogue. And I owe her a page."),
          nico("Thank you, Severo."),
        ],
        effects: [{ setFlag: "severo_joins" }],
      },
      cool: {
        lines: [
          sev("The Quiet Quarter. I'll draw you a map. I won't come — someone has to mind the shelves. But I'll leave the door unlocked.", "Idle"),
          N("He hasn't forgiven you. Or himself. Perhaps both will change."),
        ],
      },
    },
  },

  lectern_1: {
    id: "lectern_1",
    entries: [{ node: "c" }],
    nodes: { c: { lines: [N("A faded page, a sketch of a guitar on a workbench: 'The tuning a father kept for a daughter.' The luthier's tune — 5 · 4 · 3 · 4 · 5 · 6. Play it here.")] } },
  },
  lectern_2: {
    id: "lectern_2",
    entries: [{ node: "c" }],
    nodes: { c: { lines: [N("A faded page, a sketch of a trumpet: 'The answer a girl gave in the plaza.' The trumpeter's answer — 6 · 5 · 4 · 5 · 6 · 7. Play it here.")] } },
  },
  lectern_3: {
    id: "lectern_3",
    entries: [{ node: "c" }],
    nodes: { c: { lines: [N("A faded page, two dancers drawn in a single line: 'The question, turned upside down so it could dance.' The bride's waltz — 3 · 4 · 5 · 4 · 3 · 1. Play it here.")] } },
  },

  archive_loom: {
    id: "archive_loom",
    entries: [{ cond: { flag: "severo_drawer" }, node: "slack" }, { node: "early" }],
    nodes: {
      early: { lines: [N("A loom much older than the one in the garden. Its threads hang slack and grey. Archivist Severo is watching you from the dais.")] },
      slack: { lines: [N("The threads hang slack. They'll only pull tight when all three lecterns are glowing.")] },
    },
  },

  catalogue: {
    id: "catalogue",
    entries: [{ node: "c" }],
    nodes: {
      c: {
        lines: [
          N("Drawer A: 'ALTAMAR, Celestina — songbook, 1 vol., deposited 1911. Status: FADING.' Someone has crossed out FADING and written 'WAITING'."),
          N("Drawer L: 'LUCHO, luthier — one tuning, unfinished.' Drawer R: 'ROSALBA, gardener — one wedding day.' Both cards are stamped, fresh and bright: RETURNED TO OWNER."),
        ],
      },
    },
  },

  returns_cart: {
    id: "returns_cart",
    entries: [{ node: "c" }],
    nodes: {
      c: {
        lines: [
          N("A cart of jars so dim they're nearly grey. A label on the handle: 'UNCLAIMED — FOR TRANSFER TO THE QUIET QUARTER.'"),
          N("One jar has a child's handwriting on it: 'my abuelo's whistle'. It flickers when you pick it up, as if someone, somewhere, almost remembered."),
        ],
      },
    },
  },

  archive_clerk: {
    id: "archive_clerk",
    entries: [{ node: "c" }],
    nodes: {
      c: {
        lines: [
          { speaker: "Clerk", text: "Shh. Not because of the rules. Because they're sleeping. The memories.", anim: "Sad" },
          { speaker: "Clerk", text: "When a jar goes grey, Severo signs a form and it goes through that door at the end. To the Quiet Quarter. He hates signing them. He signs them very, very slowly." },
        ],
      },
    },
  },
};
