# Art Bible — Songs Beyond the Marigold Bridge

Every colour used by the engine is read from `src/config/palette.ts`; character
colours live with each design in `tools/blender/cast/`. Add a role before using a
new colour anywhere.

## Direction

A stylised animated-feature look: sculpted, softly lit characters with big
readable faces and handmade costumes, in a candle-and-lantern night festival
with deep blue-violet skies and a lot of air between foreground and background.

1. **Characters** — individually designed, never one base body in different
   clothes. Every design in `tools/blender/cast/` sets its own height,
   head size, limb thickness, belly/bust, face shape (cranium, cheeks, jaw,
   chin), nose type, eye size and tilt, lid line, brow weight and set, and a
   **Persona** (posture, gait, idle habit, talk style, tempo) that drives all
   of its animation. Silhouettes must read in black: Ofelio is a needle with a
   cap, Ruperto a pear with a quiff, Rosalba a hat on a column, Pita a cap on
   a scarf, and so on.
2. **Costume** — layered garments (shells, skirts, tiers, drapes, aprons,
   sashes, cuffs, collars) with their own painted textiles: cross-stitch,
   satin-stitch flowers, ikat stripes, vines, scallops, lace, knit and leather.
   Festival dress is *inspired by* Mexican folk textiles (marigolds, embroidered
   yokes, rebozos, papel-picado colour) without copying any real costume,
   uniform or film design.
3. **Instruments** — modelled props with their own materials (spruce tops with
   painted rosettes, brass, bellows with grilles, rope drums). Each musician's
   prop is rigged to its playing clip: guitars and drums held with IK grips,
   accordion ends ride helper bones so the bellows open and close, trumpets move
   from hand to lips. Props named `Prop_<Group><Play|Back|Rest>` are swapped by
   the runtime (Play only while playing; Back/Rest otherwise).
4. **The Remembered** — real faces, never skulls. They are told apart from the
   living by three things that glow at night: luminous festival face paint
   (each character has their own motif and colour: Ofelio gold petals, Marisol
   rose blossoms, Lucho teal dots, Chela sky-blue stars, Ruperto violet rays,
   Pita yellow suns, Rosalba jade vines, Severo silver script, Celestina
   marigold, Amalia lavender stitches, Quica coral flowers), glowing irises, and
   a faint inner glow in the skin. The paint is drawn on both the colour and the
   emissive maps so bloom picks it up.
5. **Palette** — twilight `#1B1F4A` and dusk violet `#3A2A6A` for sky and fog;
   plaster cream, terracotta and teal for architecture; rose, marigold and teal
   as the festival accents; candle `#FFC75A` as the warm key.
6. **Light and grade** — warm candle/lantern keys against cool sky fill; window
   spill and wall lanterns give every facade its own pools of light. The grade
   split-tones shadows cool and highlights warm with a gentle S-curve; bloom on
   emissive paint, lanterns and flames; depth of field on high quality, focused
   on Nico (or on whoever he is talking to).
7. **Camera** — over-the-shoulder third person, closer indoors, pulling in to a
   two-shot during dialogue, with collision so it never cuts through walls.
   Each conversation picks its angle once: the swing nearest the current view
   that no other character stands in and no wall cuts short. The shoulder
   offset follows that side so Nico frames the edge instead of covering the
   speaker. A soft warm face light rides beside the lens while anyone talks.

## Rules

- Characters are built in Blender by `tools/blender/build_cast.py` (sculpted
  metaball forms → QuadriFlow retopology → PBR atlas → skinning → face shape
  keys → procedural clips); it replaced the earlier primitive-figurine builder.
- Faces animate at runtime: blinks, eye darts and look-at, lip flap while a line
  is on screen, and an expression per clip (joy, sad, surprised, focus…).
- Interactive things carry a marigold glow marker; nothing else uses that hue at
  full strength.
- No film-derived designs: no recognisable costumes, characters, locations or
  compositions from any existing film, and no skeleton/calavera characters.
