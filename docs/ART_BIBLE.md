# Art Bible — Songs Beyond the Marigold Bridge

Every colour in the game is read from `src/config/palette.ts`. Add a role there
before using a new colour anywhere (materials, lights, fog, particles, UI).

1. **Style** — Hand-carved, hand-painted folk-art figurines in a candlelit
   diorama world: rounded primitive forms, saturated painted colour, visible
   brush and plaster texture, glowing marigold and candle accents.
2. **Palette** — twilight `#1B1F4A` (sky, deep shadow) · dusk violet `#3A2A6A`
   (fog, ambient sky) · plaster cream `#EED9B6` (walls) · terracotta `#C96F4A`
   (roofs, floors) · teal `#1F7A78` (trim, doors) · rose `#D9467A` (cloth,
   papel picado) · **accent: marigold `#FF9A1F`** (anything interactive or
   remembered glows marigold) · candle `#FFC75A` (warm key light).
3. **Mood** — *Living world*: dusk on the night of the celebration; warm
   candle and string-light key against a cool twilight-blue fill.
   *Afterlife*: the light flips — cool violet-blue key, with marigold-glow
   pathways and windows carrying the warmth.

## Rules
- Characters are modelled in Blender (`tools/blender/build_characters.py`) from
  the same primitive kit as the environment, so the figurine style is uniform.
- Skeletal spirits: big rounded skull, deep sockets with a glowing iris (each
  spirit has its own eye colour), painted motifs (petals, swirls, hearts), a
  hinged jaw and a painted brow so they can emote.
- Living characters: warm skin tones, rosy cheeks, simple bead eyes with a
  highlight.
- Interactive things carry a marigold glow marker; nothing else uses that hue
  at full strength.
- No film-derived designs: no recognisable costumes, characters, locations,
  or compositions from any existing film.
