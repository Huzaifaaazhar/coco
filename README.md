# Songs Beyond the Marigold Bridge — Part One

A third-person 3D narrative adventure about family, music and memory. Nico
Altamar, a young guitarist, goes looking for the lost song of his
great-great-grandmother Celestina on the night the remembered come home. He
learns a tune in the celebration street, wakes an old stone arch with it, and
crosses a bridge of marigold petals to the Petal Landing, the first district
of the afterlife.

The story, characters, music and art are all original. Nothing here comes from
any film: no character designs, sets, costumes, scenes, frames, audio or
models.

![Character lineup rendered in Blender](docs/images/character_lineup.png)

| | |
| --- | --- |
| ![Title](docs/images/title.jpg) | ![Casa Altamar](docs/images/home.jpg) |
| ![Don Teo's lesson](docs/images/lesson.jpg) | ![Paloma's stall](docs/images/paloma.jpg) |
| ![The Arco Viejo awakens](docs/images/arch.jpg) | ![The Marigold Bridge](docs/images/bridge.jpg) |
| ![The Petal Landing](docs/images/landing.jpg) | ![The Bell Gate opens](docs/images/gate.jpg) |

*Screenshots from the automated playthrough (software-rendered, low preset).*

## Running it

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check and build the production bundle into dist/
npm test             # unit tests for the game systems (vitest)
npm run test:e2e     # automated browser playthrough of all of Part One (Playwright)
```

`test:e2e` builds the game, serves the production bundle and plays all of
Part One in headless Chromium. It moves with the keyboard, jumps across the
rooftop route, plays every melody and checks save/continue. It also requires
zero console errors. It loads Playwright from the environment (it is not a
project dependency) and writes screenshots to `tests/e2e/output/`. The latest
run: **30/30 checks passed**.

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
| Journal (story, memories, songs, keepsakes) | Tab / I |
| Pause menu | Esc / P |
| Camera | mouse (click the game to capture it, or drag) · Q / R or ← → turn · PgUp / PgDn tilt · mouse wheel zoom |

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

The game saves automatically: on every scene change, a couple of seconds
after any story change, and when the page closes. You can also save from the
pause menu, and use *Continue* on the title screen.

## How it is built

**Workflow choice.** The project started empty. The environment had no Unity
Editor. Installing one needs an interactive Unity account login and licence
activation, and the Unity skill says to ask before doing that. Blender 5.3 is
available as the `bpy` Python module. So the pipeline is:

- **Blender (bpy)** for the characters. `tools/blender/build_characters.py`
  models all 8 characters from a shared primitive kit. For each one it builds
  a 21-bone rig with skinning and authors 10 animation clips (Idle, Walk, Run,
  Jump, Talk, Wave, Play, Dance, Cheer, Sad). It exports them to glTF
  (`public/assets/characters/*.glb`) and renders the lineup above with
  Cycles.
- **three.js + TypeScript + Vite** for the game runtime. This covers the
  environments, which are built procedurally at load time from a modular kit,
  plus lighting, post-processing, physics, audio, UI and game logic.

Regenerate the characters with:

```bash
pip install bpy==5.3.0      # Python 3.13; or run the script inside Blender 5.3
python tools/blender/build_characters.py --render
```

**Source layout**

```
src/
  config/palette.ts     the single colour source (see docs/ART_BIBLE.md)
  core/                 typed event bus, remappable keyboard/mouse input
  systems/              engine-free game logic, all unit tested:
    state.ts            flags, inventory, learned melodies (+ change events)
    conditions.ts       conditions & effects shared by dialogue/quests/scenes
    dialogue.ts         branching dialogue runner with conditional entries
    quests.ts           quest/objective status derived from state
    melody.ts           note buffer + call-and-response lesson
    save.ts             versioned, validated save files with backup and migration
  data/                 items, melodies, quests and every dialogue script
  engine/               renderer + post FX, camera rig, AABB/ramp physics,
                        procedural textures, environment kit, sky, audio synth
  actors/               Character (glTF + animation mixer), Player, Npc, props
  scenes/               home.ts, street.ts, afterlife.ts (+ shared types)
  ui/                   HUD, dialogue box, journal, menus/settings, styles
  game.ts               orchestration: scene loading, interaction, dialogue,
                        music mode, lessons, cinematics, autosave, debug API
tests/unit/             vitest: state, dialogue, quests, melodies, saves, input
tests/e2e/              Playwright playthrough + screenshots
tools/blender/          character modelling / rigging / animation pipeline
```

A scene is a function that returns a `GameScene`: the three.js scene, its
collision world, its interactables, music targets and triggers, its NPCs and
spawn points, environment settings, and hooks for dialogue events. Story
logic lives in data (dialogue scripts, quests, conditions and effects), so a
new beat usually needs only a dialogue node and a flag.

All music and sound effects are synthesised live with the Web Audio API:
plucked-string guitar, accordion, bells, music box, a small sequencer with a
track for each scene, ambience and UI sounds. No audio files are used.

## What remains for Parts Two and Three

- The City of the Remembered is only a skyline for now. Celestina's story
  continues there.
- The way home across the bridge is still closed (it is a story beat).
- Gamepad support and touch controls.
- Character faces are painted, with no blend-shape lip sync.
- Spoken dialogue and a fully composed soundtrack.
