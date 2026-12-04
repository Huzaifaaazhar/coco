import type { DialogueLine, DialogueScript } from "../systems/dialogue";

/**
 * Part Three: the Quiet Quarter and the way home.
 *
 * Celestina wrote words for the family song in 1945, when she knew she was
 * dying: a goodbye. Her daughter Amalia, twenty, ran out rather than hear it,
 * and came back too late to answer. When Amalia reached the City she tore the
 * page out of the songbook and asked for it to be kept quiet. She never noticed
 * that the lullaby she hummed to baby Inés every night (the "shape" Abuela still
 * remembers) was her answer all along.
 *
 * Amalia's trust decides whether she walks up to the gate and makes peace with
 * her mother. That, and the player's final choice, pick the ending.
 */
export const QUIET_SPEAKERS: Record<string, { colour: string; title: string }> = {
  Amalia: { colour: "#C3B2EE", title: "your great-grandmother" },
  "Quiet One": { colour: "#B8BCC8", title: "a spirit of the Quiet Quarter" },
};

const N = (text: string): DialogueLine => ({ speaker: "", text });
const say =
  (speaker: string) =>
  (text: string, anim = "Talk"): DialogueLine => ({ speaker, text, anim });
const nico = (text: string, anim?: string): DialogueLine => ({ speaker: "Nico", text, anim });
const cel = say("Celestina");
const ama = say("Amalia");
const sev = say("Archivist Severo");
const abuela = say("Abuela Inés");
const teo = say("Don Teo");
const mem = (text: string): DialogueLine => ({ speaker: "Memory", text });

export const QUIET_DIALOGUES: Record<string, DialogueScript> = {
  // ---------------------------------------------------------------- Celestina at the gate
  celestina_gate: {
    id: "celestina_gate",
    entries: [
      { cond: { flag: "final_choice_made" }, node: "after" },
      { cond: { flag: ["amalia_walks", "amalia_at_gate"], notFlag: "reconciled" }, node: "reunion" },
      { cond: { flag: "amalia_walks", notFlag: ["reconciled", "amalia_at_gate"] }, node: "coming" },
      { cond: { flag: "duet_done" }, node: "choose_again" },
      { cond: { flag: "amalia_talked" }, node: "alone" },
      { cond: { flag: "amalia_woven" }, node: "waiting" },
      { cond: { flag: "met_celestina" }, node: "remind" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          N("On the gate steps, a young woman sits with a seven-string guitar across her knees. Her colours have faded to the grey of old paper, from the edges inward."),
          cel("You came through the door. So Severo really did keep it."),
          nico("You're Celestina. From the portrait."),
          cel("The portrait! Is it still laughing? I was laughing at my brother. He'd sat on the cake."),
          cel("Look at me, though. Grey from the edges in. That's what happens when a family keeps humming your tune and forgets your words."),
          nico("Severo said the last page is here. The words."),
          cel("It is. In the last house at the bottom of this street, in my daughter's sewing box. Amalia. Your great-grandmother — Inés's mother."),
          cel("I can't go down there. Past this gate, the Quiet takes my voice a little more with every step. She knows that.", "Sad"),
        ],
        effects: [{ setFlag: "met_celestina" }],
        choices: [
          { text: "Why would your own daughter hide your song?", next: "why" },
          { text: "I'll bring your words back. I promise.", next: "promise", effects: [{ trust: { who: "celestina", delta: 1, why: "You promised to bring her words back" } }] },
        ],
      },
      why: {
        lines: [
          cel("Because of what's written on it. And that's hers to tell, not mine. If I tell it, it'll come out as my side of things."),
          cel("This street remembers, though. It's very bad at keeping secrets for a place called quiet."),
        ],
        next: "go",
      },
      promise: { lines: [cel("Don't promise me. Promise her something. She's the one who's been carrying it.")], next: "go" },
      go: {
        lines: [cel("Be kind to her, Nico. She's prickly as a nopal, and soft in the same places.", "Wave")],
      },
      remind: {
        lines: [cel("Amalia's house is the last one, at the bottom of the street, with the sewing-machine sign. Whatever she tells you, ask what she isn't telling you.")],
      },
      waiting: {
        lines: [
          cel("You've seen it, haven't you? The rain. The clock.", "Sad"),
          cel("Go and talk to her. Not about the page — about her."),
        ],
      },
      alone: {
        lines: [
          N("Nobody comes up the street behind you."),
          cel("She isn't coming. That's all right. She's been not-coming for twenty-five years; she's very good at it.", "Sad"),
          cel("You know the story now, and you have the strings. I can teach you how the song ends — the notes, at least. What happens to the words is up to you."),
        ],
        choices: [
          { text: "Teach me how it ends.", effects: [{ event: "quiet:duet" }] },
          { text: "Let me try talking to her once more first." },
        ],
      },
      coming: {
        lines: [cel("Is that— She's coming up the hill. She's actually coming. Oh, I haven't tuned.", "Talk"), N("Give Amalia a moment to reach the gate.")],
      },
      reunion: {
        lines: [
          N("Amalia comes up the hill slowly, her cardigan buttoned one hole wrong. She stops three steps below the gate."),
          { speaker: "Amalia", text: "Mamá.", anim: "Idle" },
          cel("Mija. You got old."),
          ama("You didn't. It's very annoying."),
          ama("I ran out into the rain that morning. You sang me goodbye and I ran. When I came back you were asleep, and you didn't—", "Sad"),
          cel("I know. I heard the door. I heard you come back, Amalia. I just couldn't open my eyes to tell you."),
          ama("Then why write it down? Why leave me words I was never going to be able to answer?"),
          cel("But you did answer. Every night, to Inés, without a single word — slower, lower, all the way down to the bottom string. That was your answer. I heard it from here for fifty years."),
          N("For a while neither of them says anything. The grey along the gate begins to warm, like paper held near a candle."),
          ama("…Well, don't just stand there, Nico. Play it. All of it — hers and mine. You're the one with seven strings."),
        ],
        effects: [{ setFlag: "reconciled" }],
        choices: [
          { text: "Play it.", cond: { notFlag: "duet_done" }, effects: [{ event: "quiet:duet" }] },
          { text: "Now, about that page…", cond: { flag: "duet_done" }, effects: [{ event: "quiet:choice" }] },
        ],
      },
      choose_again: {
        lines: [cel("Have you decided what happens to the page?")],
        choices: [{ text: "Yes.", effects: [{ event: "quiet:choice" }] }, { text: "Not yet." }],
      },
      after: {
        lines: [cel("Go home, Nico. Somebody's been sitting up all night by an ofrenda, and she'll want to hear it.", "Wave")],
      },
    },
  },

  // ---------------------------------------------------------------- the final choice (after the duet)
  final_choice: {
    id: "final_choice",
    entries: [{ cond: { flag: "reconciled" }, node: "together" }, { node: "alone" }],
    nodes: {
      together: {
        lines: [
          N("The colour comes back into the Quiet Quarter all at once, like a held breath let go. Down the hill, a clock begins to tick."),
          ama("Here it is, then. Mamá's words. Forty lines, and a smudge where I cried on it in 1945.", "Idle"),
          cel("So. What happens to it now? It belongs to the three of us, but you're the one going home."),
        ],
        choices: [
          {
            text: "Take it home. Abuela should hear every word — the goodbye and the lullaby.",
            next: "home",
            effects: [{ setFlag: "choice_home" }, { give: "memory_words" }],
          },
          {
            text: "Give it to everyone. The whole street can sing it at dawn, every year.",
            next: "street",
            effects: [{ setFlag: "choice_street" }, { give: "memory_words" }],
          },
          {
            text: "Keep it here, with you two. I'll take the tune home and write words of my own.",
            next: "keep",
            effects: [{ setFlag: "choice_keep" }],
          },
        ],
      },
      home: {
        lines: [
          ama("Inés will cry. She always cried at the sad ones. Tell her it's allowed."),
          cel("And tell her the smudge is her mother's, not mine. I never cried on anything. I was a professional."),
        ],
        next: "farewell",
      },
      street: {
        lines: [
          cel("The whole street! Oh, Don Teo's grandson will play it far too fast."),
          ama("Good. It was always far too slow. Mamá, you dragged every ending."),
        ],
        next: "farewell",
      },
      keep: {
        lines: [
          ama("…You'd leave it with us?", "Idle"),
          cel("Then I'll finally hear her sing the words. And you'll go home and make up new ones, and rhyme 'corazón' with 'corazón', like every Altamar before you."),
        ],
        next: "farewell",
      },
      alone: {
        lines: [
          N("The colour comes back to the gate — a little. Down the street, Amalia's windows stay grey."),
          cel("The page is still in her sewing box. You could take it; the Quiet won't stop you. Or you could leave it with her and go home with the tune."),
        ],
        choices: [
          {
            text: "Take the page. Abuela deserves to hear the words, even if Amalia isn't ready.",
            next: "take",
            effects: [{ setFlag: "choice_take" }, { give: "memory_words" }, { trust: { who: "amalia", delta: -1, why: "You took her page without asking" } }],
          },
          {
            text: "Leave it with her. The song can wait until she's ready.",
            next: "leave",
            effects: [{ setFlag: "choice_leave" }, { trust: { who: "amalia", delta: 1, why: "You left her page with her" } }],
          },
          { text: "(Go back and talk to Amalia once more)" },
        ],
      },
      take: {
        lines: [
          N("The sewing box isn't locked. The page is folded in four, under a perfectly darned sock."),
          cel("Sing it well, then. And Nico — one day, sing it to her too.", "Sad"),
        ],
        next: "farewell",
      },
      leave: {
        lines: [cel("Patience. That's not an Altamar talent; you must get it from your father's side.", "Talk")],
        next: "farewell",
      },
      farewell: {
        lines: [
          cel("Now go home. The petals only fall one night a year, and it's nearly morning."),
          N("Celestina plays you to the edge of the Quarter. Somewhere behind you, the street keeps its colour."),
        ],
        effects: [{ setFlag: "final_choice_made" }, { event: "quiet:farewell" }],
      },
    },
  },

  // ---------------------------------------------------------------- Amalia
  amalia: {
    id: "amalia",
    entries: [
      { cond: { flag: "final_choice_made" }, node: "after" },
      { cond: { flag: "amalia_walks" }, node: "go_up" },
      { cond: { flag: "amalia_talked", trustAtLeast: { amalia: 3 } }, node: "walk_late" },
      { cond: { flag: "amalia_talked" }, node: "still" },
      { cond: { flag: "amalia_woven" }, node: "heart" },
      { cond: { flag: ["met_amalia", "quiet_window", "quiet_cradle", "quiet_clock"] }, node: "loom_ready" },
      { cond: { flag: "met_amalia" }, node: "remind" },
      { node: "intro" },
    ],
    nodes: {
      intro: {
        lines: [
          N("An old woman sits on the porch of the last house, darning a sock that is already perfectly darned. Everything about her is the colour of rain."),
          ama("No. Whatever it is. I don't buy, I don't sign, and I don't remember.", "Idle"),
          nico("I'm Nico. Nico Altamar. Inés is my grandmother."),
          ama("…Inés.", "Idle"),
          N("The needle stops."),
          ama("Is she well? Does she still put too much cinnamon in the chocolate?"),
          nico("Way too much."),
          ama("Good. Good. …And you're here for the page. Mamá sent you."),
        ],
        effects: [{ setFlag: "met_amalia" }],
        choices: [
          { text: "Nobody sent me. I just want to hear the song — whatever it says.", next: "gentle", effects: [{ trust: { who: "amalia", delta: 1, why: "You asked to listen, not to take" } }] },
          { text: "It isn't yours to hide. It's the whole family's song.", next: "hard", effects: [{ trust: { who: "amalia", delta: -1, why: "You told her the song wasn't hers to keep" } }] },
          {
            text: "(Give her the letter you found on the Archive roof)",
            cond: { item: "memory_skylight_letter", notFlag: "amalia_letter" },
            next: "letter",
            effects: [{ setFlag: "amalia_letter" }, { trust: { who: "amalia", delta: 2, why: "You gave her the letter her mother left her" } }],
          },
        ],
      },
      gentle: { lines: [ama("Listen. Everyone says that. Then they hear it and wish they hadn't.")], next: "door" },
      hard: { lines: [ama("The whole family. The whole family wasn't there that morning. I was.", "Sad")], next: "door" },
      letter: {
        lines: [
          N("She unfolds it with the needle still between two fingers, and reads it twice."),
          ama("'If they forget my name, let them keep the tune. A tune finds its way home on its own.'", "Sad"),
          ama("She wrote this after. She knew I'd— Hm. Sit down. No, don't sit, you'll get grey on you."),
        ],
        next: "door",
      },
      door: {
        lines: [
          ama("I won't tell you what happened. I've spent twenty-five years not saying it; I've got very good at it."),
          ama("But this street remembers what I won't. Three things here stopped the day I brought that page down: the window seat at the top of the street, the cradle behind the washing, and the clock on the tower."),
          ama("Wake them, if you must. Then you'll know. Then decide whether you still want it."),
        ],
      },
      remind: {
        lines: [ama("The window seat at the top of the street. The cradle behind the washing. The clock on the tower. I'm not going anywhere — I never do.", "Idle")],
      },
      loom_ready: {
        lines: [ama("So. You've seen it in pieces. My sewing table's just there — lay them out in order, if you can stand to.", "Idle")],
      },
      heart: {
        lines: [
          ama("Now you know. She sang me her goodbye on a Tuesday, with a cough in every line. I was twenty. I told her she was being dramatic and I ran out into the rain.", "Sad"),
          ama("When I came back she'd gone to sleep, and she didn't wake up. I never answered her. Not one word."),
          ama("So when I got here, I went to the Archive and tore out the page, and asked the City to keep it quiet. If nobody sings the goodbye, nobody has to not-answer it."),
        ],
        effects: [{ give: "echo_amalia" }],
        choices: [
          { text: "You were twenty. She knew you loved her.", next: "kind", effects: [{ trust: { who: "amalia", delta: 1, why: "You told her that her mother knew she loved her" } }] },
          {
            text: "But you did answer. Your lullaby — it's her song, turned into yours.",
            cond: { melody: "amalia_nana" },
            next: "lullaby",
            effects: [{ trust: { who: "amalia", delta: 1, why: "You heard her lullaby inside her mother's song" } }],
          },
          { text: "You should have stayed with her.", next: "blame", effects: [{ trust: { who: "amalia", delta: -1, why: "You blamed her for running out" } }] },
        ],
      },
      kind: { lines: [ama("…She did. She said so in that letter, apparently. Everybody knew but me.", "Idle")], next: "decide" },
      lullaby: { lines: [ama("That was just a thing to make Inés sleep.", "Idle"), N("She doesn't sound sure.")], next: "decide" },
      blame: { lines: [ama("Yes. I should have. Thank you; I hadn't thought of that once in eighty years.", "Sad")], next: "decide" },
      decide: {
        lines: [nico("She's waiting at the gate. Celestina. Your mother.")],
        effects: [{ setFlag: "amalia_talked" }],
        choices: [
          { text: "Will you come up with me?", cond: { trustAtLeast: { amalia: 3 } }, next: "walk" },
          { text: "Will you come up with me?", cond: { trustBelow: { amalia: 3 } }, next: "stay" },
        ],
      },
      walk: {
        lines: [ama("…Go on ahead. I'm old; I'm allowed to be slow. I'll come.")],
        effects: [{ setFlag: "amalia_walks" }, { event: "amalia:walk" }],
      },
      walk_late: {
        lines: [ama("You're still here. And still kind, which is worse.", "Idle"), ama("Fine. Go on up to the gate. I'll follow. Don't watch me on the hill — it's undignified.")],
        effects: [{ setFlag: "amalia_walks" }, { event: "amalia:walk" }],
      },
      stay: {
        lines: [ama("No. Not today. Go and do whatever you like with her song. You will anyway; you're an Altamar.", "Sad"), N("Perhaps something could still reach her. Something of her own.")],
      },
      still: {
        lines: [ama("Still here? The gate's that way. Up. You can't miss it; it's the only thing in this street that talks.", "Idle")],
        choices: [
          {
            text: "(Give her the letter you found on the Archive roof)",
            cond: { item: "memory_skylight_letter", notFlag: "amalia_letter" },
            next: "letter_late",
            effects: [{ setFlag: "amalia_letter" }, { trust: { who: "amalia", delta: 2, why: "You gave her the letter her mother left her" } }],
          },
          { text: "Goodbye, Amalia." },
        ],
      },
      letter_late: {
        lines: [
          ama("'If they forget my name, let them keep the tune.'", "Sad"),
          ama("…She'd have written that with her tongue between her teeth. She always did, writing."),
        ],
      },
      go_up: { lines: [ama("I'm coming. Don't fuss.", "Idle")] },
      after: {
        lines: [ama("Go home, mijo. Tell Inés the chocolate wants less cinnamon.", "Wave")],
      },
    },
  },

  /** Severo followed Nico through the door (only if he trusted him at the end of Part Two). */
  severo_quiet: {
    id: "severo_quiet",
    entries: [
      { cond: { flag: "final_choice_made" }, node: "after" },
      { cond: { flag: "amalia_talked", notFlag: ["severo_vouched", "amalia_walks"] }, node: "offer" },
      { node: "idle" },
    ],
    nodes: {
      idle: { lines: [sev("I'll mind the gate. I've had practice with doors.", "Idle")] },
      offer: {
        lines: [
          sev("She won't come up? Hm.", "Idle"),
          sev("I was at my desk the day she tore that page out. She asked me to file the stub. I did. I never asked her why."),
          sev("Let me go down and say so. It's a long time overdue."),
        ],
        choices: [
          {
            text: "Please. She might listen to you.",
            effects: [{ setFlag: "severo_vouched" }, { trust: { who: "amalia", delta: 1, why: "Severo apologised for never asking why" } }],
            next: "went",
          },
          { text: "Better not." },
        ],
      },
      went: { lines: [N("Severo walks down the hill and back again, slowly. He doesn't say what was said. He looks lighter for it.")] },
      after: { lines: [sev("A new shelf, I think. 'Songs Returned.' It'll need a very good label.", "Talk")] },
    },
  },

  // ---------------------------------------------------------------- the three stopped things
  quiet_window: {
    id: "quiet_window",
    entries: [{ cond: { flag: "quiet_window" }, node: "after" }, { node: "before" }],
    nodes: {
      before: {
        lines: [N("A window seat with a cushion worn into the shape of two people. On the sill, a small tin music box — the twin of the one at home, but silent and grey. It looks as if it's waiting for a question.")],
      },
      after: { lines: [N("The cushion is red again. The music box plays its five notes to nobody in particular.")] },
    },
  },
  mem_window: {
    id: "mem_window",
    entries: [{ node: "m" }],
    nodes: {
      m: {
        lines: [
          mem("1929. A window seat in a house on the Calle de las Velas, before the flood took the north end of the street."),
          mem("Celestina, thirty-four, with a four-year-old on her lap. 'Three, two, one, two, three. It's a question, Amalia. You sing it when you want to know something.'"),
          mem("Amalia sings it back: three, two, one, ONE, ONE. 'That's not a question, that's a sneeze.' They laugh until the cat leaves the room."),
        ],
        effects: [{ give: "quiet_window" }],
      },
    },
  },
  quiet_cradle: {
    id: "quiet_cradle",
    entries: [{ cond: { flag: "quiet_cradle" }, node: "after" }, { node: "before" }],
    nodes: {
      before: {
        lines: [N("A wooden cradle under the washing lines, perfectly still. A little card is tucked into the blanket: 'one-two-three, one-two-three.' Something here wants to be rocked in three-time.")],
      },
      after: { lines: [N("The cradle rocks by itself, very gently, in three-time.")] },
    },
  },
  mem_cradle: {
    id: "mem_cradle",
    entries: [{ node: "m" }],
    nodes: {
      m: {
        lines: [
          mem("1950. A yard full of washing. Amalia, twenty-five, rocks a cradle with one foot and pins sheets with both hands."),
          mem("She hums. It's her mother's answer, slowed right down and turned toward the ground: five, six, five, three, two, one. No words. She never sings the words."),
          mem("The baby in the cradle is Inés. She falls asleep on the third note, every single time."),
        ],
        effects: [{ give: "quiet_cradle" }, { give: "memory_lullaby" }, { teach: "amalia_nana" }],
      },
    },
  },
  quiet_clock: {
    id: "quiet_clock",
    entries: [{ cond: { flag: "quiet_clock" }, node: "after" }, { node: "before" }],
    nodes: {
      before: {
        lines: [N("The clock face is enormous and blank, its hands stopped at ten past four. Behind it, the mechanism waits like a held breath — for a question and its answer, played whole.")],
      },
      after: { lines: [N("Ten past four, and then eleven minutes past. The clock is running again.")] },
    },
  },
  mem_clock: {
    id: "mem_clock",
    entries: [{ node: "m" }],
    nodes: {
      m: {
        lines: [
          mem("1945. A wet winter morning. The church clock says ten past four. Celestina, thin and coughing, holds out a page to her daughter."),
          mem("She sings it: the question, the answer, and new words at the end. 'When you can't find me, sing the question — and I'll be the answer.'"),
          mem("Amalia, twenty, says, 'Stop it. Stop saying goodbye, you're not going anywhere,' and runs out into the rain without her coat."),
          mem("In the Quiet Quarter, the clock stopped at the moment she ran. It has been ten past four here ever since."),
        ],
        effects: [{ give: "quiet_clock" }],
      },
    },
  },
  amalia_table: {
    id: "amalia_table",
    entries: [{ cond: { flag: "amalia_woven" }, node: "done" }, { node: "early" }],
    nodes: {
      early: {
        lines: [N("A sewing table under the porch roof, with a torn strip of paper pinned to it. There's room for more pieces. The three stopped things in this street might have them.")],
      },
      done: { lines: [N("The pieces lie in order on the sewing table: a window, a clock, a cradle, a torn page.")] },
    },
  },
  quiet_spirit: {
    id: "quiet_spirit",
    entries: [{ cond: { flag: "reconciled" }, node: "after" }, { node: "before" }],
    nodes: {
      before: {
        lines: [
          { speaker: "Quiet One", text: "Shh. We don't talk about it here. That's the whole point of here.", anim: "Idle" },
          { speaker: "Quiet One", text: "…The clock? Ten past four for as long as anyone remembers. Someone's sad thing. Not ours." },
        ],
      },
      after: { lines: [{ speaker: "Quiet One", text: "Did you hear that? Someone sang. In here! I'd forgotten it was allowed.", anim: "Cheer" }] },
    },
  },

  // ---------------------------------------------------------------- the way home
  landing_return: {
    id: "landing_return",
    entries: [{ node: "m" }],
    nodes: {
      m: {
        lines: [N("The Petal Landing is quiet now. The marigold bridge still glows, but its far end is turning pale with morning. It's time to cross back.")],
      },
    },
  },
  teo_dawn: {
    id: "teo_dawn",
    entries: [
      { cond: { flag: "game_complete" }, node: "after" },
      { cond: { flag: "choice_street", notFlag: "teo_gathered" }, node: "gather" },
      { cond: { flag: "choice_street" }, node: "ready" },
      { node: "home" },
    ],
    nodes: {
      gather: {
        lines: [
          teo("¡Nico! Where have you been all night? Your abuela thinks the mariachis kidnapped you."),
          nico("Don Teo — can you wake the street? I've got Celestina's song. All of it, words too. It should belong to everyone."),
          teo("All of it? The words? My grandfather swore there were words!"),
          teo("¡PILAR! ¡PALOMA! ¡Wake up, everybody, bring your candles!", "Cheer"),
        ],
        effects: [{ setFlag: "teo_gathered" }, { event: "street:gather" }],
      },
      ready: { lines: [teo("Everyone's here, more or less awake. Start whenever you like, muchacho — we'll follow you.")] },
      home: { lines: [teo("Go home, muchacho. Your abuela's been at that window all night.")] },
      after: { lines: [teo("Every year from now on, eh? I'm writing it down this time.", "Cheer")] },
    },
  },
  abuela_dawn: {
    id: "abuela_dawn",
    entries: [
      { cond: { flag: "game_complete" }, node: "after" },
      { cond: { flag: "abuela_dawn_talked" }, node: "ready" },
      { cond: { flag: "choice_street" }, node: "street" },
      { cond: { any: [{ flag: "choice_home" }, { flag: "choice_take" }] }, node: "words" },
      { cond: { flag: "choice_keep" }, node: "new_words" },
      { node: "tune" },
    ],
    nodes: {
      words: {
        lines: [
          N("Abuela Inés is asleep in her chair by the ofrenda, a shawl over her knees. She wakes when the door creaks."),
          abuela("Nico? You've been out all night. You smell of marigolds and… old paper."),
          nico("I found it, Abuela. The whole song. And the words."),
          abuela("Words? There were never any words, mijo. Mamá only ever hummed it."),
          nico("There were. Let me play it for you. At the ofrenda — for them."),
        ],
        effects: [{ setFlag: "abuela_dawn_talked" }],
      },
      new_words: {
        lines: [
          N("Abuela Inés is asleep in her chair by the ofrenda. She wakes when the door creaks."),
          abuela("Nico? Out all night, and you come home grinning like your grandfather."),
          nico("I found her song, Abuela. All the notes. And I made something to go with it. Can I play it for you? At the ofrenda?"),
        ],
        effects: [{ setFlag: "abuela_dawn_talked" }],
      },
      tune: {
        lines: [
          N("Abuela Inés is asleep in her chair by the ofrenda. She wakes when the door creaks."),
          abuela("Nico? Did you find it, mijo?"),
          nico("Most of it. The notes. Not the words — they're… somewhere safe. Can I play what I've got? At the ofrenda?"),
        ],
        effects: [{ setFlag: "abuela_dawn_talked" }],
      },
      street: {
        lines: [abuela("Teo's been hammering on the door. He says you've promised the whole street a song. Go on — I'll be right behind you with a shawl.")],
      },
      ready: { lines: [abuela("Go on, then. Play it for them.")] },
      after: { lines: [abuela("Again tomorrow? And the day after. I want to learn it properly before next year.", "Talk")] },
    },
  },
};
