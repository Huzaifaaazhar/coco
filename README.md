# Songs Beyond the Marigold Bridge

A third-person 3D narrative adventure about family, music and memory. Nico
Altamar, a young guitarist, goes looking for the lost song of his
great-great-grandmother Celestina on the night the remembered come home. In
Part One he learns a tune in the celebration street, wakes an old stone arch
with it, and crosses a bridge of marigold petals to the Petal Landing.

In Part Two he rides a petal gondola into the City of the Remembered. Five
connected districts each hold someone stuck on a memory, a promise or an
unfinished song. Helping them earns the three Seals of Remembrance that open
the Archive of the Forgotten, where Celestina's songbook is fading.

In Part Three he steps through the Archive's last door into the Quiet Quarter,
a pale street where a family's grief was asked to stay silent. There he meets
Celestina, who wrote the song, and her daughter Amalia, who tore out its last
page. Waking three stopped memories shows how one tune passed through three
generations: a question, an answer and a lullaby. Nico then decides what to
do with the page, and returns across the bridge at dawn. There are five
endings, and none is simply "good" or "bad".

The story, characters, music and art are all original. Nothing here comes from
any film: no character designs, sets, costumes, scenes, frames, audio or
models.

![Part One cast: Nico, Abuela Inés, Don Teo, Paloma, Señora Pilar and the street band, rendered in Blender](docs/images/character_lineup.png)

| | |
| --- | --- |
| ![Title](docs/images/title.jpg) | ![Casa Altamar](docs/images/home.jpg) |
| ![Don Teo's lesson](docs/images/lesson.jpg) | ![Paloma's stall](docs/images/paloma.jpg) |
| ![The Arco Viejo awakens](docs/images/arch.jpg) | ![The Marigold Bridge](docs/images/bridge.jpg) |
| ![The Petal Landing](docs/images/landing.jpg) | ![The Bell Gate opens](docs/images/gate.jpg) |

*Screenshots from the automated playthroughs (software-rendered, low preset).*

![The Remembered of the City, rendered in Blender](docs/images/character_lineup_city.png)

| | |
| --- | --- |
| ![Mercado de los Ecos](docs/images/market.jpg) | ![Lucho's memory](docs/images/memory_vision.jpg) |
| ![Plaza del Compás rhythm challenge](docs/images/rhythm.jpg) | ![Barrio de los Puentes](docs/images/bridges.jpg) |
| ![Jardín de las Ofrendas memory loom](docs/images/loom.jpg) | ![Archivo del Olvido](docs/images/archive.jpg) |

![Celestina, Amalia, Nico and Abuela Inés, rendered in Blender](docs/images/character_lineup_family.png)

| | |
| --- | --- |
| ![The Quiet Quarter](docs/images/quiet.jpg) | ![The clock tower roof](docs/images/tower.jpg) |
| ![Dawn: home to Abuela Inés](docs/images/ending.jpg) | ![The endings gallery](docs/images/gallery.jpg) |

### In the game camera (high preset)

| | |
| --- | --- |
| ![The street festival](docs/images/ingame/street.jpg) | ![Don Teo with the street band](docs/images/ingame/teo.jpg) |
| ![Señora Pilar at her door](docs/images/ingame/pilar.jpg) | ![Warden Ofelio at the Bell Gate](docs/images/ingame/ofelio.jpg) |
| ![Marisol, the spirit singer](docs/images/ingame/marisol.jpg) | ![Pita the courier in the market](docs/images/ingame/pita.jpg) |
| ![Chela with Ruperto's band](docs/images/ingame/chela.jpg) | ![Rosalba in the Garden of Offerings](docs/images/ingame/rosalba.jpg) |
| ![Amalia on her porch in the Quiet Quarter](docs/images/ingame/amalia.jpg) | ![Archivist Severo](docs/images/ingame/severo.jpg) |

Each character's Blender turnaround and face sheet is in `docs/images/cast/`.

## Running it

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check and build the production bundle into dist/
npm test             # unit tests for the game systems (vitest)
npm run test:e2e     # automated browser playthrough of all of Part One (Playwright)
npm run test:e2e:city  # automated browser playthrough of all of Part Two
npm run test:e2e:finale  # Part Three, all five endings, settings, saves, restart
```

The playthroughs build the game, serve the production bundle and play it in
headless Chromium with the keyboard (and, in Part Two, a simulated gamepad).
They jump the rooftop, chimney, gazebo and lily-pad routes, play every
melody, fail and retry puzzles, and check save/continue. All of them also
require zero console errors. They load Playwright from the environment (it is not a
project dependency) and write screenshots to `tests/e2e/output/`. Latest runs:
**Part One 31/31, Part Two 87/87, Part Three 81/81** end-to-end checks and 67/67 unit tests passed
(after the character redesign, on the low preset under software rendering).

You need a browser with WebGL 2. Add these to the URL if you need them:

- `?quality=low|medium|high` forces a graphics preset; you can also change it under Settings.
- `?e2e` turns off pointer-lock capture, for automated tests.

## Controls (all remappable under **Controls**)

| Action | Keys |
| --- | --- |
| Move (camera-relative) | W A S D / ↑ ↓ |
| Run | Shift |
| Jump | Space |
| Interact / continue dialogue | E / Enter |
| Raise or lower the guitarrita | F |
| Play notes 1–5 | 1 2 3 4 5 or J K L ; ' (or click the strings on screen) |
| Play notes 6–7 (after Lucho restrings the guitarrita) | 6 7 or [ ] |
| Ask for a hint (press again for a more direct one) | H |
| Journal (story, memories, songs, keepsakes, people, map) | Tab / I |
| Pause menu | Esc / P |
| Camera | mouse (click the game to capture it, or drag) · Q / R or ← → turn · PgUp / PgDn tilt · mouse wheel zoom |

**Gamepad** (standard layout, detected automatically; the HUD switches to pad
glyphs): left stick move (push fully to run) · right stick camera · A jump ·
X interact · LB guitarrita · strings on D-pad ←↑→↓ (1–4), Y (5), LT (6),
RT (7) · Y hint · View journal · Menu pause. In menus, the journal and
dialogue choices: D-pad moves, A selects, B goes back.

## The playable area

1. **Casa Altamar** (home interior). Talk to Abuela Inés by the three-tier
   ofrenda. Take your guitarrita from beside the bed. Find Celestina's
   portrait (a family memory) in the painted cabinet. Wind her music box to
   learn *Celestina's Phrase* (3-2-1-2-3).
2. **Calle de las Velas** (celebration street). Candle-lined street, papel
   picado, string lights, market stalls, dancers, a band round the fountain.
   - **Don Teo** teaches the *Calling Tune* (1-3-4-5-4) in a call-and-response
     lesson. A wrong note makes him play it again.
   - **Paloma** gives you her best marigold garland once you play the tune
     for her.
   - At the **Arco Viejo**, on a terrace at the top of the stairs, hang the
     garland and play the Calling Tune. The arch wakes into a portal.
3. **The Petal Landing** (first afterlife area). You arrive on a glowing
   marigold bridge at a floating plaza over an abyss, with the City of the
   Remembered lit up in the distance.
   - **Warden Ofelio** holds half of the Welcome Chime.
   - **Marisol** lost the other half (a song fragment, *the Lost Verse*) to
     the wind. Climb crates, an awning and balconies to the rooftop to get it
     back. She teaches you the *Welcome Chime* (5-4-3-1-2-3) and gives you
     Celestina's ribbon, a second family memory.
   - Play the chime at the **Bell Gate**. It opens and a stair of petals rises
     toward the City.
   - Optional: play Celestina's Phrase at the **Shrine of Echoes** to raise
     floating steps up to a third memory (a dance card).

4. **The City of the Remembered** (Part Two). The petal gondola at the top of
   the stair carries Nico to the market. A map in the journal shows how the
   districts connect, and the HUD compass points at the current objective
   (or names the exit to take when it is in another district).
   - **Mercado de los Ecos** (warm terracotta and marigold; the Instrument
     Tree). Pita the courier brings Severo's summons. **Lucho** the luthier
     promised his daughter Amparo a guitar and forgot her tuning. Find his
     three pegs: a painted-crate clue puzzle, a rooftop climb with a running
     jump, and **Doña Quica**, who can be asked honestly, paid with a song,
     or robbed (she remembers). Lucho adds two strings (notes 6 and 7) and
     teaches the *Luthier's Tuning*; play it on Amparo's guitar to see the
     memory.
   - **Plaza del Compás** (crimson and gold; bandstand, metronome tower).
     **Maestro Ruperto**'s band play-along is a rhythm challenge: retry, or
     ask the band to play slower. Ruperto claims he wrote the song's answer.
   - **Barrio de los Puentes** (violet and cyan; the layered city). A canal
     walk, three bell-lifts that rise to the *Lift Call*, a turntable bridge
     on a hub tower (crank, rope calls and a compass clue), **Chela** the
     trumpeter on the highest roof, Pita's three lost letters, and a hidden
     chimney route onto the Archive roof. Believe or doubt Chela; then tell
     the Plaza the truth or help Ruperto keep his secret (you can change your
     mind later). Learn the *Trumpet's Answer*.
   - **Jardín de las Ofrendas** (moonlit jade and silver). **Rosalba** is
     fading because she forgot her wedding day. Find four offerings (willow,
     lily-pad crossing, a niche that lights for a family song, the gazebo
     roof) plus an optional veil on a hidden island, then put the day back in
     order on the memory loom. Learn the *Garden Waltz*.
   - **Archivo del Olvido** (sepia and ink blue; roofless shelves of dimming
     memory jars). **Archivist Severo** wants three seals. Play each
     variation at its lectern, weave Celestina's night on the archive loom
     and play her whole motif (3-2-1-2-3-6-7-6) at the last door. The last
     page of her songbook has been taken to the Quiet Quarter.

5. **El Barrio Silencioso, the Quiet Quarter** (Part Three). Beyond the open
   last door is a pale street under a white sky, where everything has lost
   its colour. Colour returns district by district as the street remembers.
   - **Celestina** waits at the gate, going grey from the edges in: the family
     kept her tune but lost her words.
   - **Amalia**, her daughter and Abuela Inés's mother, lives at the bottom of
     the hill. She tore the last page out of the songbook and asked the City
     to keep it quiet.
   - Three stopped things wake to the songs Nico already knows:
     - the **window seat** (Celestina's Phrase);
     - the **cradle** at the end of a laundry-yard maze (the Garden Waltz);
     - the **clock** on top of a tower with a spiral stair (Celestina's whole
       motif).
   - Each one shows a memory from 1929, 1945 and 1950. Laid out in order on
     Amalia's sewing table, they explain the torn page. It is a misunderstood
     goodbye, not a crime.
   - **Optional:** making peace between mother and daughter takes something
     beyond the main path. Any one of these is enough:
     - play Amalia's own lullaby back to her;
     - give her the letter from the Archive roof;
     - have Archivist Severo (if he came along) speak for her.
   - Celestina then teaches the **whole song**, twelve notes:
     3-2-1-2-3-6-7-6-5-3-2-1. Next comes **the final choice** about the page.

6. **Dawn.** The veil on the Petal Landing turns gold and Nico walks back over
   the marigold bridge. The street is waking up. Depending on the choice,
   he plays the whole song either at the ofrenda for Abuela Inés, or at the
   fountain for the whole street, which Don Teo gathers.

### Endings

The ending depends on the final choice and on whether Amalia and Celestina
made peace. The epilogue then reflects the rest of the game: Lucho, Chela
and Ruperto, Rosalba, Pita's letters, Doña Quica, Severo, and how many
family memories were recovered.

| Ending | How | Tone |
| --- | --- | --- |
| **Sing It Whole** | Reconciled, and the words go home to Abuela | The goodbye turns out to be an answer |
| **A Song for the Whole Street** | Reconciled, and the page is shared with everyone | A family song, given away, comes back larger |
| **New Words** | Reconciled, and the page stays with mother and daughter; Nico writes his own | Each generation answers in its own words |
| **Sung Without Her** | Not reconciled, and Nico takes the page anyway | The song comes home; not everyone comes with it |
| **The Unfinished Song** | Not reconciled, and the page is left with Amalia | Patience; a door left open |

A checkpoint is written just before the final choice. **Return to the Final
Choice** on the title screen, or **Return to the final choice** after an
ending, lets you try another choice without replaying the game. Endings found
are kept in a profile that survives *New Game*, and the title's **Endings**
gallery shows each one, with a hint for any still locked.

**Relationships.** Choices change trust with each character, from -3 to +3.
Every change is shown as it happens, with its reason ("You doubted her"). The
journal's *People* tab lists the last few reasons. Trust and choices decide
later lines and scenes. For example, Quica only shares the skylight route if
you treated her fairly, Chela's trust depends on whether the truth comes out,
and Severo joins you at the end only if you were kind to him.

**Puzzles always have a way through.** Every puzzle has clues in the world,
feedback on mistakes and a recovery path:

- Lessons replay the phrase after a wrong note.
- Melody progress dots show how far you got and shake on an off-key note.
- The rhythm challenge can be retried or slowed down.
- Looms lock correct cards on each check and offer hints that place one card
  at a time.
- Falling into the pond puts you back on the last lily pad.
- The hint key (H / pad Y) gives a ladder of hints for wherever you are.
- If you miss a reward in an interrupted conversation, the character hands it
  over next time you talk.
- Optional puzzles (letters, veil, skylight) never block the story.

**Journal and objectives.** The HUD shows the current main objective, how
many optional tasks remain, and a compass to the target. The journal (Tab)
has these tabs:

- *Objectives*: the main story and optional tasks.
- *Stories*: each character's arc, as far as you've seen it.
- *Memories*: with a count recovered.
- *Songs*.
- *Keepsakes*.
- *People*: trust and the reasons for it.
- *Map*.

The pause menu shows the chapter, the objective and the time played.

**Settings and accessibility.**

- Sound: master, music and effects volume, plus optional captions for
  sounds and music changes.
- Reading: text speed (including instant), text size independent of
  interface size, a readable font, and high-contrast panels.
- Camera and motion: mouse sensitivity, invert Y, and reduced motion (no
  camera bob or shake, slower petals, no UI animation).
- Graphics: a quality preset.
- Everything is remappable for keyboard, and the game is fully playable on a
  gamepad, menus included.

The opening storybook and the ending sequences are skippable (Esc) and
advance with interact or a click.

The game saves automatically: on every scene change, a couple of seconds
after any story change, and when the page closes. You can also save from the
pause menu, and use *Continue* on the title screen. Saves are versioned
and validated field by field: ids, positions, trust and settings are all
range-checked. Each write goes through a temp key and keeps a backup. If the
main save is damaged, the backup is loaded, the player is told, and the bad
data is set aside under `sbmb.save.corrupt` instead of being deleted. Blocked
storage (private mode) falls back to memory without crashing.

**Performance.** Static meshes are merged per material and shadows are
limited to key casters. Materials are shared through a cache. Only the
characters needed for the home and street load at boot; the rest stream in
the background. Each scene's shaders are compiled and its textures uploaded
behind the loading fade, so nobody stalls the frame the first time they walk
into view. Characters swap to a decimated body at a distance. On desktop the
renderer adapts its resolution, scaling the pixel ratio between 60 % and
100 % to hold the frame rate. Three quality presets change shadows, bloom,
depth of field, particle counts, LOD distance and, on low, render scale (80 %)
and normal maps (off).

## How it is built

**Workflow choice.** The project started empty. The environment had no Unity
Editor. Installing one needs an interactive Unity account login and licence
activation, and the Unity skill says to ask before doing that. Blender 5.3 is
available as the `bpy` Python module. So the pipeline is:

- **Blender (bpy)** for the characters. `tools/blender/build_cast.py` builds
  the 23-character cast from the designs in `tools/blender/cast/`. Each design
  sets its own height, head, limbs, face shape, nose, eyes, brows, hair,
  costume and personality, so no two characters share a body. For each one
  the pipeline:
  - sculpts the forms as metaballs and retopologises them with QuadriFlow;
  - layers garments (shells, skirts, tiers, drapes, aprons, coat tails) and
    paints their textiles into a PBR atlas (colour, normal,
    occlusion/roughness/metal, emissive);
  - skins the mesh to a rig with eye bones;
  - adds face shape keys (blinks, smiles, brows, visemes);
  - models and rigs the instrument;
  - authors 17 clips from the character's "persona": Idle, LookAround, Walk,
    Run, Jump, Talk, Wave, Cheer, Sad, Dance, Nod, Surprised, Laugh, Think,
    TurnL, TurnR and Play, with IK grips on the instrument.

  It also exports a decimated `Body_LOD` (about 28 % of the triangles) on the
  same rig, which the runtime draws beyond 6/11/16 m (low/medium/high).

  It exports glTF (`public/assets/characters/*.glb`) and renders a Cycles
  turnaround and face sheet for each character (`docs/images/cast/`). The
  Remembered have real faces with their own glowing face-paint motif;
  `docs/ART_BIBLE.md` lists the rules.
- **three.js + TypeScript + Vite** for the game runtime. This covers the
  environments, which are built procedurally at load time from a modular kit,
  plus lighting, post-processing, physics, audio, UI and game logic. At
  runtime faces blink, eyes look at whoever is talking, lips move while a
  line is on screen, and the conversation camera picks an over-the-shoulder
  angle that no other character or wall blocks, with a soft face light.

Regenerate the characters with:

```bash
pip install bpy==5.3.0      # Python 3.13; or run the script inside Blender 5.3
python tools/blender/build_cast.py --render          # or: build_cast.py nico paloma --render
```

**Source layout**

```
src/
  config/palette.ts     the single colour source (see docs/ART_BIBLE.md)
  core/                 typed event bus, remappable keyboard/mouse input
  systems/              engine-free game logic, all unit tested:
    state.ts            flags, inventory, melodies, trust (+ change events)
    conditions.ts       conditions & effects shared by dialogue/quests/scenes
    dialogue.ts         branching dialogue runner with conditional entries
    quests.ts           quest/objective status derived from state
    melody.ts           note buffer + call-and-response lesson
    rhythm.ts           play-along judging (perfect/good/miss/wrong, tempo)
    arrangement.ts      memory-fragment ordering with locking checks and hints
    save.ts             versioned, validated save files with backup, recovery,
                        migration and the final-choice checkpoint
    endings.ts          the five endings, epilogue, and the cross-save profile
  data/                 items, melodies, quests and every dialogue script
  engine/               renderer + post FX, camera rig, AABB/ramp physics,
                        procedural textures, environment kit, sky, audio synth
  actors/               Character (glTF + animation mixer), Player, Npc, props
  scenes/               home.ts, street.ts, afterlife.ts (Part One, plus
                        their dawn variants); market, plaza, garden, bridges,
                        archive (Part Two); quiet.ts (Part Three);
                        cityKit.ts (district kit: arches, signposts, lifts…)
  ui/                   HUD, dialogue box, journal, menus/settings, the
                        storybook (opening and endings), styles
  game.ts               orchestration: scene loading, interaction, dialogue,
                        music mode, lessons, cinematics, autosave, debug API
tests/unit/             vitest: state, dialogue, quests, melodies, saves, input,
                        trust, rhythm, looms, map routes, gamepad, data integrity
tests/e2e/              Playwright playthroughs (Parts One, Two, Three) + screenshots
tools/blender/          character modelling / rigging / animation pipeline
```

A scene is a function that returns a `GameScene`: the three.js scene, its
collision world, its interactables, music targets and triggers, its NPCs and
spawn points, environment settings, and hooks for dialogue events. Story
logic lives in data (dialogue scripts, quests, conditions and effects), so a
new beat usually needs only a dialogue node and a flag.

All music and sound effects are synthesised live with the Web Audio API:
plucked-string guitar, accordion, bells, music box, brass, marimba, a small
sequencer with a track for each scene, ambience and UI sounds. No audio files
are used. Every melody is an original composition built from Celestina's
five-note question (3-2-1-2-3). The district tracks are:

- the market's 6/8 marimba;
- the plaza's brass two-step;
- the garden's music-box waltz;
- the bridges' plucked ostinato;
- the archive's drones and clock;
- the Quiet Quarter's near-silence, which fills in as things wake;
- a dawn theme, and a finale.

Each one gains its variation once the matching memory is restored.

## Known limitations

- There are no touch controls; you need a keyboard and mouse, or a gamepad.
- Lip movement is a generic flap driven by the text, not phoneme lip sync.
  Dialogue is text only, with no voice acting.
- The characters are built procedurally in Blender (metaball sculpt plus
  painted textures), not hand-sculpted. Hair is a rigid shell skinned to the
  head, so braids and skirts do not simulate cloth.
- The music is a live synthesiser score, not a recorded soundtrack.
- The automated tests use software rendering (SwiftShader). The frame rate
  there says nothing about real hardware, so performance was checked by draw
  calls and render info, not by FPS.
