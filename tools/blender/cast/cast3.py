"""
The Remembered of the Land Beyond the Bridge. Same kit and material rules as
the living cast, but each of them carries luminous festival face paint, a
soft glow in the skin and glowing irises, and their own silhouette:

    warden_ofelio  tall and narrow, frock coat with tails, lantern
    marisol        small and round, tiered dress, curls piled with flowers
    lucho          stout and broad, leather apron, beard, guitar
    chela          wiry, bandana over a bob, sequinned vest, trumpet
    ruperto        pear-shaped, magenta tailcoat, towering pompadour, baton
    pita           a child, oversized cap, satchel, long striped scarf
"""

from __future__ import annotations

import math
import random

from mathutils import Vector

from . import anatomy as an
from . import anim as am
from . import garments as gm
from . import hair as hr
from . import instruments as ins
from . import outfits as of
from . import textiles as tx
from .cast2 import CREAM, GOLD, LEAF, MARIG, PLUM, ROSE, TEAL, WINE, hair_tile, marigold_tiles
from .character import CharacterBuild, standard_clips
from .designs import paint_skin, std_swatches
from .kit import bvh_of, hex_rgb, join, shade

D = math.radians


def _head(cb, skin, blush, paint, hair_uv, seed, age=0.0, lid=0.2, freckles=0):
    """Paint skin, then the inner glow, then the motifs `paint(fp, t)` lays on top."""

    def fn(t):
        paint_skin(cb, t, skin, blush, seed=seed, lid_shadow=lid, age=age, freckles=freckles)
        cb.fp_painter.base(t)
        paint(cb.fp_painter, t)

    cb.build_head(fn, hair_uv=hair_uv)


def _shoes(cb, base, accent=None, kind="shoe", sole="#2A1A12", seed=1, r_scale=1.0):
    def fn(t):
        t.rect(0, 0, 1, 1, hex_rgb(base), 128)
        t.noise(5, 1, seed)
        if accent:
            t.line([(0, 0.55), (1, 0.55)], hex_rgb(accent), 2.0, 170)

    cb.build_shoes(fn, kind=kind, sole=sole, r_scale=r_scale)


def _hoops(cb, sw, r=0.016, z=-0.2, key="metal"):
    H, hc = cb.b.head, cb.b.hc
    mb = ins.MB()
    for sgn in (1, -1):
        mb.torus(hc + Vector((sgn * 0.42 * H, -0.02 * H, z * H)), (1, 0, 0), r, 0.0024, sw[key], segs=16, sides=4)
    cb.add(mb.obj("Earrings"), "head")


# ===========================================================================
# Warden Ofelio — keeper of the bridge gate, all angles and ceremony
# ===========================================================================


def warden_ofelio():
    body = an.Body(
        1.94, 0.27, leg=0.49, shoulder=0.16, hip=0.072, arm=0.43, neck=0.045,
        chest=(0.13, 0.088, 0.13), waist=(0.098, 0.074), pelvis=(0.108, 0.08),
        r_uarm=(0.031, 0.026), r_farm=(0.026, 0.021), r_thigh=(0.05, 0.04), r_shin=(0.034, 0.027), r_neck=0.034, hand=0.17, foot=0.15,
    )
    face = an.Face(
        cranium=(0.39, 0.43, 0.46), face=(0.27, 0.3, 0.42), jaw=(0.17, 0.15, 0.16), jaw_z=-0.31, jaw_corners=0.7,
        chin_r=0.055, chin_z=-0.45, chin_y=-0.26, cheek_r=0.085, cheek_pos=(0.15, -0.26, -0.12),
        iris="#3A2A10", eye_r=0.082, lid_open=-24, lid_low=40, eye_tilt=-6, brow_col="#2A2422", brow_w=0.034,
        brow_arch=0.07, brow_tilt=-4, brow_z=0.16, nose="hook", nose_size=1.15, mouth_w=0.1, smile=0.02, ears=1.05, lip_col="#86504A",
    )
    p = am.Persona(energy=0.8, tempo=0.8, chin_up=6, stride=1.15, bounce=0.5, sway=0.4, arm_swing=0.55, elbow_bend=10, spread=5,
                   idle="plain", talk="precise", gait="stride", tilt=-2)
    cb = CharacterBuild("warden_ofelio", body, face, p, atlas=2048, density=600)
    skin = "#8A5A3E"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FFC66E", paint="#FBEBC8", inner=0.09)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#2A2422", light="#7C746C", seed=51)

    def motifs(fp, t):
        fp.eye_ring(t, n=9, r=1.6, length=0.05, width=0.02)
        fp.stroke(t, [(0, 0.34), (0, 0.18)], 3.0)
        fp.dots_arc(t, 0, 0.2, 0.17, 0.08, 0.3, math.pi - 0.3, 7, 0.006)
        fp.petal(t, 0, -0.36, -math.pi / 2, 0.07, 0.03)
        for s in (1, -1):
            fp.stroke(t, [(s * 0.24, -0.1), (s * 0.2, -0.22), (s * 0.12, -0.3)], 2.0)

    _head(cb, skin, "#B0604E", motifs, hair.uv(0.5, 0.3), seed=52, age=0.5)
    cb.build_body(faces=3200)

    coat = of.cloth(cb, 0.8, 0.5, "#1E2A4A", seed=53)
    for k in range(60):
        coat.line([(k / 60, 0), (k / 60, 1)], hex_rgb("#24325A"), 1.0, 120)
    coat.rect(0.47, 0, 0.53, 1, hex_rgb(GOLD), 140)  # front placket braid
    coat.finish()
    sleeve = of.cloth(cb, 0.24, 0.6, "#1E2A4A", seed=54)
    sleeve.rect(0, 0.0, 1, 0.12, hex_rgb("#8E2442"), 150)
    sleeve.finish()
    legs = of.cloth(cb, 0.34, 0.95, "#4A4650", seed=55)
    legs.rect(0.48, 0, 0.52, 1, hex_rgb("#8E2442"), 150)  # side stripe
    legs.finish()
    tags = of.dress(cb, coat, sleeve, legs, upper=1.0, lower=1.0)
    shell = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag == "torso" and c.z > hz - 0.02, "Coat", offset=0.009, thickness=0.004,
                     tile=coat, axis=((0, 0, hz - 0.02), (0, 0, nz + 0.03)))
    cb.add(shell, ("tagfn", lambda co: "torso"))
    # tails: a split skirt from the waist to the back of the knee
    tail_t = cb.tile_for(0.8, 0.5)
    tx.fabric(tail_t, "#1E2A4A", grain=6, scale=2, seed=56)
    tail_t.rect(0, 0, 1, 0.05, hex_rgb(GOLD), 150)
    tx.band_steps(tail_t, 0.09, 0.03, "#8E2442", n=20)
    tail_t.finish()
    hem = body.knee_j(1).z + 0.04
    tails = gm.skirt(cb.body_bvh, hz + 0.02, hem, "CoatTails", hem_r=0.17, folds=8, fold_depth=0.012, n=56, rows=12, tile=tail_t, ry=1.0, offset=0.012, open_front=0.55)
    cb.add(tails, ("fn", of.long_weights(cb, hz + 0.02, hem, follow=0.55)))
    belt_t = A.alloc(256, 32, rough=0.5)
    belt_t.rect(0, 0, 1, 1, hex_rgb("#2A1A12"))
    belt_t.rect(0.47, 0.1, 0.53, 0.9, hex_rgb(GOLD))
    belt_t.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.03), (0, 0, 1), "Belt", width=0.03, thick=0.01, offset=0.016, tile=belt_t, n=40), ("tagfn", lambda co: "pelvis"))
    sb = bvh_of(shell)
    of.buttons(cb, [(s * 0.045, hz + 0.1 + k * 0.07) for k in range(4) for s in (1, -1)], sw["metal"], r=0.009, over=sb)
    # epaulettes and gold cuffs
    ept = A.alloc(64, 64, rough=0.35, metal=0.8)
    ept.rect(0, 0, 1, 1, hex_rgb(GOLD))
    ept.finish()
    for s, x in ((1, ".L"), (-1, ".R")):
        sh = body.shoulder_j(s)
        ep = gm.stud(sh + Vector((s * 0.0, 0, 0.035)), (s * 0.3, 0, 1), 0.045, ept, "Epaulette" + x, flat=0.3)
        cb.add(ep, "shoulder" + x)
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.85, sleeve, "Cuff" + x, width=0.05, thick=0.01, tag="farm" + x)
    cb.build_hands()
    _shoes(cb, "#16110E", kind="boot", sole="#0E0A08", seed=57)

    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.3, temple=0.12, ear=0.0, back=-0.3)
    hb.volume(mask, thick=0.022, top_boost=0.0, back_boost=0.05, step=2)
    vol = hb.build_volume(faces=1400)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    of.moustache(cb, "pencil", hair)
    band = A.alloc(256, 64, rough=0.4, metal=0.6)
    band.rect(0, 0, 1, 1, hex_rgb("#1E2A4A"))
    band.rect(0, 0.3, 1, 0.7, hex_rgb(GOLD))
    tx.band_diamonds(band, 0.5, 0.25, ["#8E2442"], n=12)
    band.finish()
    of.peaked_cap(cb, band, A.patch("#1E2A4A", rough=0.6), A.patch("#0E0E14", rough=0.15), z=0.27, r=0.44, top_r=0.5, tilt=(-4, 0), name="WardenCap")
    of.rig_lantern(cb, sw, glow="#FFC66E", side=1, scale=1.1)
    return cb, standard_clips(p, play=lambda sk: am.hold_lantern(p, sk))


# ===========================================================================
# Marisol — the singer who lost her verse; small, round and radiant
# ===========================================================================


def marisol():
    body = an.Body(
        1.48, 0.31, leg=0.41, shoulder=0.15, hip=0.082, arm=0.38, neck=0.02,
        chest=(0.15, 0.11, 0.115), waist=(0.14, 0.11), pelvis=(0.16, 0.12), belly=0.35, bust=0.6, feminine=True,
        r_uarm=(0.042, 0.036), r_farm=(0.032, 0.026), r_thigh=(0.07, 0.058), r_shin=(0.044, 0.034), r_neck=0.04, hand=0.14, foot=0.13,
    )
    face = an.Face(
        cranium=(0.42, 0.43, 0.42), face=(0.32, 0.3, 0.33), cheek_r=0.12, cheek_pos=(0.17, -0.25, -0.16), jaw=(0.22, 0.18, 0.11),
        chin_r=0.065, chin_z=-0.37, iris="#4A2A12", iris_size=0.6, eye_r=0.1, lid_open=-36, lid_low=45, eye_tilt=6,
        brow_col="#1A100C", brow_w=0.038, brow_arch=0.07, brow_tilt=-3, nose="button", nose_size=0.95, mouth_w=0.12, smile=0.14,
        lip_col="#C0405A", lip_upper=0.02, lip_lower=0.028,
    )
    p = am.Persona(energy=1.25, tempo=1.05, stride=0.8, bounce=0.9, sway=1.5, arm_swing=1.0, elbow_bend=18, spread=10,
                   idle="hands_front", talk="big", gait="waddle", feminine=True, tilt=5, chin_up=3)
    cb = CharacterBuild("marisol", body, face, p, atlas=2048, density=680)
    skin = "#A26A48"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FF8FB8", paint="#FFE4EE", inner=0.1)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#1A100C", light="#6A3A28", seed=61, streaks=150)

    def motifs(fp, t):
        for s in (1, -1):
            fp.blossom(t, s * 0.2, -0.17, 0.05, petals=5)
            fp.dots_arc(t, s * fp.cb.f.eye_x, fp.cb.f.eye_z, 0.13, 0.12, 0.5, 2.6, 6, 0.007)
        fp.blossom(t, 0, 0.26, 0.06, petals=7, col="#FFD0E0")
        fp.dot(t, 0, -0.33, 0.012)

    _head(cb, skin, "#D0607A", motifs, hair.uv(0.5, 0.3), seed=62)
    cb.build_body(faces=3400)

    bod = cb.tile_for(0.95, 0.36)
    tx.fabric(bod, "#F2E2C8", grain=5, scale=2, seed=63)
    for uc in (0.5, 0.0, 1.0):
        for k in range(4):
            tx.flower(bod, uc - 0.075 + k * 0.05, 0.86, 0.045, (ROSE, "#FFD24A", CREAM), aspect=0.95 / 0.36)
        tx.vine(bod, 0.74, 0.02, LEAF, LEAF, n_waves=8, leaf_size=0.03, aspect=0.95 / 0.36, u0=uc - 0.14, u1=uc + 0.14)
    bod.rect(0, 0, 1, 0.16, hex_rgb("#C2306E"), 140)  # waist sash
    tx.band_dots(bod, 0.08, 0.01, "#FFD24A", n=30, aspect=0.95 / 0.36)
    bod.finish()
    seat = of.cloth(cb, 0.6, 0.3, "#E2702E", seed=64)
    seat.finish()
    tags = of.dress(cb, bod, bod, None, upper=0.4, lower=0.0, pelvis=seat, thigh=seat)
    # off-the-shoulder ruffle
    lace = A.alloc(256, 48, rough=0.8)
    tx.lace_net(lace, "#FBF0E0", "#E8D2BC", n=18, aspect=256 / 48)
    tx.band_scallop(lace, 0.1, 0.2, "#FFFFFF", n=20)
    lace.finish()
    ruff = gm.hug_ring(cb.body_bvh, (0, 0.0, nz - 0.05), (0, 0.1, 1), "Ruffle", width=0.06, thick=0.006, offset=0.012, tile=lace, n=48, scallop=0.008, droop=0.02, bulge=1.0)
    cb.add(ruff, ("tagfn", lambda co: "torso"))
    # three tiers, each wider and its own colour
    tiers = [("#E2702E", MARIG, 0.0), ("#C2306E", "#FFD24A", 1.0), (TEAL, ROSE, 2.0)]
    top = hz + 0.06
    bottom = 0.1
    step = (top - bottom) / 3
    prev_r = None
    for k, (base, trim, ph) in enumerate(tiers):
        t = cb.tile_for(1.0, 0.3)
        tx.fabric(t, base, grain=6, scale=2, seed=65 + k)
        t.rect(0, 0, 1, 0.14, hex_rgb(trim), 150)
        tx.band_scallop(t, 0.14, 0.05, trim, n=26, down=False)
        tx.band_dots(t, 0.06, 0.012, CREAM, n=34, aspect=1 / 0.3)
        if k == 1:
            for j in range(10):
                tx.flower(t, j / 10 + 0.05, 0.55, 0.06, (MARIG, "#8A3B12", "#FFD24A"), aspect=1 / 0.3, kind="marigold")
        t.finish()
        z0 = top - step * k + (0.03 if k else 0)
        z1 = top - step * (k + 1)
        hem_r = 0.2 + 0.05 * k
        sk = gm.skirt(cb.body_bvh, z0, z1, "Tier%d" % k, hem_r=hem_r, waist_r=prev_r, folds=12 + 4 * k, fold_depth=0.012, n=64, rows=8, tile=t,
                      ry=1.0, offset=0.012 + 0.006 * k, ruffle=0.004 * k, turns=2)
        cb.add(sk, ("fn", of.long_weights(cb, top, z1, follow=0.75)))
        prev_r = hem_r * 0.88
    cb.build_hands()
    _shoes(cb, "#7A1E2C", accent=GOLD, sole="#3A1A12", seed=68)

    # curls piled high, three flowers, a comb
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.32, temple=0.14, ear=0.06, back=-0.25)
    hb.volume(mask, thick=0.04, top_boost=0.3, back_boost=0.1, step=2)
    rr = random.Random(69)
    for k in range(55):
        a = rr.random() * 2 * math.pi
        e = rr.random()
        hb.lobe((math.cos(a) * 0.3 * (1 - e * 0.45), 0.08 + math.sin(a) * 0.26 * (1 - e * 0.45), 0.48 + e * 0.17), (0.12, 0.12, 0.11))
    hb.lobe((0, 0.08, 0.5), (0.3, 0.27, 0.15))
    vol = hb.build_volume(faces=3000)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    for x in (-0.32, 0.32):
        hb.clump([(x, -0.2, 0.22), (x * 1.18, -0.27, 0.06), (x * 1.05, -0.26, -0.06), (x * 1.18, -0.22, -0.14)], 0.055, root=0.8, belly=0.4, thick_ratio=0.7)
    cb.add(hb.build_clumps(hair), "head")
    pet, ctr = marigold_tiles(A)
    rose_p = A.alloc(32, 32, rough=0.85)
    rose_p.rect(0, 0, 0.5, 1, hex_rgb(ROSE))
    rose_p.rect(0.5, 0, 1, 1, hex_rgb("#B02A5E"))
    rose_p.finish()
    for k, (pos, nrm, sz, tl) in enumerate([((0.3, -0.05, 0.5), (1, -0.5, 0.6), 0.05, rose_p), ((0.18, -0.1, 0.66), (0.6, -0.6, 0.8), 0.04, pet), ((0.38, 0.08, 0.38), (1, 0.1, 0.4), 0.035, pet)]):
        fl = gm.blossom(body.hc + Vector(pos) * H, nrm, sz, tl, ctr, "marigold" if tl is pet else "daisy", "HairFlower%d" % k)
        cb.add(fl, "head")
    _hoops(cb, sw, r=0.022, z=-0.22)
    # coral necklace
    beads = A.alloc(256, 24, rough=0.3)
    beads.rect(0, 0, 1, 1, hex_rgb("#6E1B22"), 128)
    tx.band_dots(beads, 0.5, 0.4, "#E8553E", n=28, aspect=256 / 24, alt="#FFD24A")
    beads.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, -0.005, nz - 0.01), (0, 0.25, 1), "Beads", width=0.014, thick=0.012, offset=0.008, tile=beads, droop=0.05, n=36),
           ("fn", lambda co: {"chest": 0.8, "neck": 0.2}))
    return cb, standard_clips(p)


# ===========================================================================
# Lucho — the luthier; broad, bearded, sawdust in the creases
# ===========================================================================


def lucho():
    body = an.Body(
        1.62, 0.29, leg=0.42, shoulder=0.18, hip=0.085, arm=0.4, neck=0.018,
        chest=(0.18, 0.13, 0.14), waist=(0.165, 0.13), pelvis=(0.15, 0.115), belly=0.85,
        r_uarm=(0.05, 0.044), r_farm=(0.044, 0.034), r_thigh=(0.07, 0.056), r_shin=(0.048, 0.038), r_neck=0.055, hand=0.17, foot=0.15,
    )
    face = an.Face(
        cranium=(0.43, 0.43, 0.41), face=(0.33, 0.31, 0.34), cheek_r=0.115, cheek_pos=(0.18, -0.25, -0.12), jaw=(0.24, 0.19, 0.13), jaw_corners=0.4,
        iris="#2E1C10", eye_r=0.078, lid_open=-26, lid_low=38, eye_tilt=-2, brow_col="#3A2A22", brow_w=0.05, brow_arch=0.02, brow_tilt=6,
        nose="broad", nose_size=1.2, mouth_w=0.12, smile=0.1, ears=1.15, ear_out=0.3, lip_col="#94574A",
    )
    p = am.Persona(energy=0.95, tempo=0.9, slouch=5, stride=0.85, bounce=0.6, sway=1.2, arm_swing=0.8, elbow_bend=20, spread=14,
                   idle="plain", talk="open", gait="waddle", tilt=2)
    cb = CharacterBuild("lucho", body, face, p, atlas=2048, density=600)
    skin = "#7E4E34"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#6FE3D2", paint="#E6FFF8", inner=0.08)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#3A2A22", light="#8A7466", dark="#1E140F", seed=71)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):
            fp.dots_arc(t, s * f.eye_x, f.eye_z, 0.11, 0.1, -2.6, -0.5, 5, 0.008)
            fp.stroke(t, [(s * 0.06, 0.28), (s * 0.18, 0.3), (s * 0.27, 0.22)], 2.6)
        fp.blossom(t, 0, 0.36, 0.05, petals=6)

    _head(cb, skin, "#A85A48", motifs, hair.uv(0.5, 0.3), seed=72, age=0.55)
    cb.build_body(faces=3400)

    shirt = of.cloth(cb, 1.0, 0.45, "#2E4A7A", seed=73)
    for k in range(48):
        shirt.line([(k / 48, 0), (k / 48, 1)], hex_rgb("#5A7AB0" if k % 2 else "#24406A"), 1.0, 140)
    shirt.finish()
    trousers = of.cloth(cb, 0.42, 0.9, "#3A3328", seed=74)
    trousers.finish()
    tags = of.dress(cb, shirt, shirt, trousers, upper=1.0, lower=0.4)
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.42, shirt, "Roll" + x, width=0.04, thick=0.01, tag="farm" + x)
    # leather apron with pockets, chisel and pencil
    ap = cb.tile_for(0.4, 0.6, rough=0.6)
    tx.leather(ap, "#6A3A22", seed=75)
    ap.rect(0.15, 0.36, 0.85, 0.56, hex_rgb("#5A2E1A"), 140)
    for u in (0.15, 0.5, 0.85):
        ap.line([(u, 0.36), (u, 0.56)], hex_rgb("#E8C890"), 1.2, 160)
    ap.line([(0.15, 0.56), (0.85, 0.56)], hex_rgb("#E8C890"), 1.2, 160)
    for k in range(40):
        ap.line([(0.03, k / 40), (0.03, k / 40 + 0.012)], hex_rgb("#E8C890"), 1.0, 160)
        ap.line([(0.97, k / 40), (0.97, k / 40 + 0.012)], hex_rgb("#E8C890"), 1.0, 160)
    ap.finish()
    # bib rides the chest, the lap panel the hips, so breathing never pushes through
    split = hz + 0.04
    knee = body.knee_j(1).z + 0.06
    from .kit import Tile  # noqa: F401
    frac = (nz - 0.06 - split) / (nz - 0.06 - knee)

    class _Sub:
        def __init__(self, t, v0, v1):
            self.t, self.v0, self.v1 = t, v0, v1

        def uv(self, u, v):
            return self.t.uv(u, self.v0 + (self.v1 - self.v0) * v)

    bib = gm.panel(cb.body_bvh, "ApronBib", nz - 0.06, split, 0.14, tile=_Sub(ap, 1 - frac, 1.0), offset=0.016, n=14, rows=8)
    cb.add(bib, ("tagfn", lambda co: "torso"))
    lap = gm.panel(cb.body_bvh, "ApronLap", split + 0.01, knee, 0.15, tile=_Sub(ap, 0.0, 1 - frac + 0.01), offset=0.02, flare=0.22, n=14, rows=10)
    cb.add(lap, ("fn", of.long_weights(cb, split, knee, follow=0.45)))
    strap_t = A.alloc(256, 24, rough=0.6)
    strap_t.rect(0, 0, 1, 1, hex_rgb("#5A2E1A"))
    strap_t.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0.0, hz + 0.1), (0, 0, 1), "ApronTie", width=0.025, thick=0.006, offset=0.02, tile=strap_t, n=40), ("tagfn", lambda co: "pelvis"))
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0.0, nz + 0.0), (0, 0.5, 1), "NeckStrap", width=0.022, thick=0.006, offset=0.012, tile=strap_t, n=36, droop=0.03), ("tagfn", lambda co: "torso"))
    pk = of.front_point(cb, 0.07, hz + 0.0, 0.03)
    mb = ins.MB()
    mb.cylinder(pk, pk + Vector((0.01, -0.004, 0.11)), 0.005, 0.005, 6, A.patch("#E2B24A", rough=0.5))
    mb.cylinder(pk + Vector((-0.06, 0, 0)), pk + Vector((-0.065, -0.004, 0.09)), 0.007, 0.006, 6, A.patch("#8A5A2E", rough=0.5))
    cb.add(mb.obj("ApronTools"), "hips")
    cb.build_hands()
    _shoes(cb, "#4A2B1C", kind="boot", sole="#2A1A12", seed=76, r_scale=1.08)

    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.34, temple=0.1, ear=0.02, back=-0.3)
    hb.volume(mask, thick=0.03, top_boost=0.0, back_boost=0.15, step=2)
    vol = hb.build_volume(faces=1600)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    of.beard(cb, "box", hair)
    of.moustache(cb, "chevron", hair)
    cap_t = A.alloc(256, 64, rough=0.85)
    tx.fabric(cap_t, "#4A5A3A", grain=5, scale=1, seed=77)
    for k in range(20):
        cap_t.line([(k / 20, 0), (k / 20, 1)], hex_rgb("#3A4A2E"), 1.0, 130)
    cap_t.finish()
    of.peaked_cap(cb, cap_t, cap_t.uv(0.5, 0.5), A.patch("#3A4A2E", rough=0.7), z=0.27, r=0.45, top_r=0.58, tilt=(-12, 6), name="FlatCap")
    f = face
    specs_c = body.hc + Vector((0, (f.eye_y - f.eye_r) * H - 0.024, f.eye_z * H))
    cb.add(ins.spectacles(sw, specs_c, f.eye_x * H, f.eye_r * H * 1.35), "head")
    mb = ins.MB()  # pencil behind the ear
    e = body.hc + Vector((0.44 * H, 0.02 * H, 0.04 * H))
    mb.cylinder(e + Vector((0, -0.05, 0.02)), e + Vector((0, 0.06, -0.01)), 0.005, 0.005, 6, A.patch("#E2B24A", rough=0.5))
    cb.add(mb.obj("Pencil"), "head")
    play = of.rig_guitar(cb, sw, scale=1.05, wood="#C98E52", rosette=TEAL, accent="#6FE3D2", back_wood="#6A3A22", tempo=0.9)
    return cb, standard_clips(p, play=play)


# ===========================================================================
# Chela — the rooftop trumpeter; wiry, quick, guarded
# ===========================================================================


def chela():
    body = an.Body(
        1.64, 0.28, leg=0.48, shoulder=0.14, hip=0.07, arm=0.41, neck=0.036,
        chest=(0.112, 0.08, 0.11), waist=(0.09, 0.068), pelvis=(0.112, 0.08), bust=0.15, feminine=True,
        r_uarm=(0.029, 0.024), r_farm=(0.024, 0.019), r_thigh=(0.05, 0.04), r_shin=(0.035, 0.026), r_neck=0.03, hand=0.16, foot=0.16,
    )
    face = an.Face(
        cranium=(0.4, 0.43, 0.43), face=(0.29, 0.3, 0.35), jaw=(0.18, 0.16, 0.12), jaw_corners=0.3, chin_r=0.05, chin_z=-0.4,
        cheek_r=0.09, cheek_pos=(0.16, -0.27, -0.08), iris="#2A3E2A", iris_size=0.55, eye_r=0.09, eye_tilt=12, lid_open=-28, lid_low=48,
        brow_col="#140C0A", brow_w=0.042, brow_arch=0.03, brow_tilt=-10, nose="long", nose_size=0.95, mouth_w=0.1, smile=0.0, lip_col="#9A4A4E",
    )
    p = am.Persona(energy=1.2, tempo=1.2, chin_up=6, stride=1.1, bounce=1.0, sway=0.6, arm_swing=1.1, elbow_bend=16, spread=6,
                   idle="arms_crossed", talk="precise", gait="normal", feminine=True, tilt=-5)
    cb = CharacterBuild("chela", body, face, p, atlas=2048, density=700)
    skin = "#6E4430"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#7FD4FF", paint="#E8F6FF", inner=0.1)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#140C0A", light="#4A3A5A", seed=81, streaks=120)

    def motifs(fp, t):
        f = fp.cb.f
        fp.dots_arc(t, 0, 0.14, 0.1, 0.05, 0.4, math.pi - 0.4, 5, 0.006)
        for s in (1, -1):
            for k, (dx, dz, r) in enumerate(((0.24, -0.14, 0.011), (0.29, -0.09, 0.007), (0.2, -0.2, 0.006))):
                fp.dot(t, s * dx, dz, r)
            fp.petal(t, s * (f.eye_x + 0.12), f.eye_z + 0.06, (0.5 if s > 0 else math.pi - 0.5), 0.07, 0.022)
        fp.petal(t, 0, -0.36, -math.pi / 2, 0.05, 0.022)

    _head(cb, skin, "#9A4A42", motifs, hair.uv(0.5, 0.3), seed=82)
    cb.build_body(faces=3200)

    shirt = of.cloth(cb, 0.75, 0.45, "#F4EEE2", seed=83)
    shirt.finish()
    tags = of.dress(cb, shirt, shirt, None, upper=0.5, lower=0.0, pelvis=of.cloth(cb, 0.6, 0.3, "#5A1E2C", seed=84))
    # sequinned vest
    vt = cb.tile_for(0.75, 0.4, rough=0.35, metal=0.5)
    vt.rect(0, 0, 1, 1, hex_rgb("#145A60"), 128)
    rr = random.Random(85)
    for k in range(900):
        u, v = rr.random(), rr.random()
        vt.ellipse(u, v, 0.004, 0.006, hex_rgb(("#2AA0A0", "#7FD4FF", "#0E3E44", "#F2D16B")[k % 4]), 190)
    for uc in (0.5,):
        for sg in (1, -1):
            a, b2 = sorted((uc + sg * 0.03, uc + sg * 0.045))
            vt.rect(a, 0, b2, 1, hex_rgb(GOLD), 160)
    vt.finish()
    vest = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag == "torso" and c.z > hz + 0.03, "Vest", offset=0.009, thickness=0.004,
                    open_front=0.05, tile=vt, axis=((0, 0, hz + 0.03), (0, 0, nz + 0.02)))
    cb.add(vest, ("tagfn", lambda co: "torso"))
    # wide trousers, cinched with a red cord
    tr = of.cloth(cb, 0.5, 0.95, "#5A1E2C", seed=86)
    for k in range(20):
        tr.line([(k / 20, 0), (k / 20 + 0.01, 1)], hex_rgb("#4A1824"), 1.0, 120)
    tr.rect(0, 0, 1, 0.05, hex_rgb(GOLD), 150)
    tr.finish()
    for s in (1, -1):
        of.trouser_leg(cb, s, tr, hem_r=0.1, offset=0.01)
    cord = A.alloc(128, 16, rough=0.6)
    cord.rect(0, 0, 1, 1, hex_rgb("#C02A2A"))
    cord.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.04), (0, 0, 1), "Cord", width=0.016, thick=0.012, offset=0.018, tile=cord, n=36), ("tagfn", lambda co: "pelvis"))
    # leather wrist guards
    wg = A.alloc(128, 32, rough=0.6)
    tx.leather(wg, "#4A2B1C", seed=87)
    wg.finish()
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.wrist_j(s), body.elbow_j(s), 0.15, wg, "Guard" + x, width=0.06, thick=0.008, roll=0.0, tag="farm" + x)
    cb.build_hands()
    _shoes(cb, "#2A1A16", accent="#C02A2A", sole="#EFE6D6", seed=88)

    # short blunt bob under a bandana
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.32, temple=0.18, ear=0.0, back=-0.42)
    hb.volume(mask, thick=0.04, top_boost=0.05, back_boost=0.2, step=2)
    for s in (1, -1):
        hb.lobe((s * 0.35, 0.1, -0.1), (0.08, 0.22, 0.17))
    hb.lobe((0, 0.32, -0.16), (0.32, 0.14, 0.14))
    hb.carve((0, 0, -0.42), (0.8, 0.8, 0.12))
    vol = hb.build_volume(faces=2400)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    hb.clump([(0.12, -0.36, 0.32), (0.2, -0.4, 0.2), (0.22, -0.38, 0.1)], 0.06, root=0.8, belly=0.4, thick_ratio=0.5)
    cb.add(hb.build_clumps(hair), "head")
    bt = A.alloc(256, 64, rough=0.8)
    tx.fabric(bt, "#C02A2A", grain=5, scale=1, seed=89)
    tx.band_dots(bt, 0.3, 0.06, CREAM, n=24, aspect=4)
    tx.band_dots(bt, 0.7, 0.06, CREAM, n=24, aspect=4)
    bt.finish()
    hv = bvh_of(vol)
    band = gm.hug_ring(hv, body.hc + Vector((0, 0.04 * H, 0.32 * H)), Vector((0, 0.5, 1)), "Bandana", width=0.05, thick=0.006, offset=0.003, tile=bt, n=40, outside=True)
    cb.add(band, "head")
    knot = body.hc + Vector((0.0, 0.46 * H, 0.1 * H))
    for sgn in (1, -1):
        cb.add(gm.stud(knot + Vector((sgn * 0.02, 0, 0)), (sgn * 0.5, 1, 0.3), 0.022, bt, "Knot", flat=0.5), "head")
        tail = gm.ribbon_on_surface(hv, [knot + Vector((sgn * 0.01, 0.01, -0.01)), knot + Vector((sgn * 0.03, 0.05, -0.06)), knot + Vector((sgn * 0.05, 0.06, -0.12))],
                                    "BandanaTail", width=0.03, thick=0.004, offset=0.01, tile=bt, centre=body.hc)
        cb.add(tail, "head")
    mb = ins.MB()
    for sgn in (1,):
        for k in range(3):
            mb.torus(body.hc + Vector((sgn * 0.425 * H, -0.04 * H + k * 0.012, (-0.12 + k * 0.05) * H)), (1, 0, 0), 0.006, 0.0018, sw["silver"], segs=12, sides=4)
    cb.add(mb.obj("EarRings"), "head")
    play = of.rig_trumpet(cb, sw, scale=1.0, rest_side=-1)
    return cb, standard_clips(p, play=play)


# ===========================================================================
# Maestro Ruperto — bandleader; magnificent, vain, secretly kind
# ===========================================================================


def ruperto():
    body = an.Body(
        1.7, 0.28, leg=0.43, shoulder=0.15, hip=0.088, arm=0.39, neck=0.02,
        chest=(0.155, 0.13, 0.13), waist=(0.165, 0.15), pelvis=(0.165, 0.13), belly=1.0,
        r_uarm=(0.042, 0.036), r_farm=(0.034, 0.027), r_thigh=(0.068, 0.056), r_shin=(0.04, 0.032), r_neck=0.05, hand=0.15, foot=0.14,
    )
    face = an.Face(
        cranium=(0.41, 0.44, 0.42), face=(0.32, 0.31, 0.36), cheek_r=0.125, cheek_pos=(0.18, -0.24, -0.17), jaw=(0.23, 0.18, 0.13),
        chin_r=0.075, chin_z=-0.38, iris="#3A2412", eye_r=0.074, lid_open=-20, lid_low=44, eye_tilt=-5, brow_col="#140C0A",
        brow_w=0.05, brow_arch=0.09, brow_tilt=-8, brow_z=0.17, nose="broad", nose_size=1.25, mouth_w=0.115, smile=0.08, lip_col="#A0505A",
    )
    p = am.Persona(energy=1.3, tempo=1.0, chin_up=9, slouch=-4, stride=0.9, bounce=0.8, sway=1.3, arm_swing=1.2, elbow_bend=20, spread=16,
                   idle="hands_back", talk="big", gait="waddle", tilt=4)
    cb = CharacterBuild("ruperto", body, face, p, atlas=2048, density=640)
    skin = "#B07A56"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#C79BFF", paint="#F6EEFF", inner=0.1)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#140C0A", light="#5A4A7A", seed=91, streaks=110)

    def motifs(fp, t):
        f = fp.cb.f
        fp.eye_ring(t, n=8, r=1.75, length=0.055, width=0.026)
        fp.blossom(t, 0, 0.3, 0.075, petals=8)
        for s in (1, -1):
            fp.petal(t, s * 0.06, -0.36, -math.pi / 2 + s * 0.4, 0.05, 0.02)

    _head(cb, skin, "#C06A60", motifs, hair.uv(0.5, 0.3), seed=92, age=0.3)
    cb.build_body(faces=3400)

    shirt = cb.tile_for(0.95, 0.42)
    tx.fabric(shirt, "#FBF6EC", grain=4, scale=2, seed=93)
    shirt.finish()
    coat = cb.tile_for(0.95, 0.42)
    tx.fabric(coat, "#A01E6A", grain=6, scale=2, seed=94)
    for k in range(50):
        coat.line([(k / 50, 0), (k / 50, 1)], hex_rgb("#B0287A"), 1.0, 120)
    coat.finish()
    sleeve = of.cloth(cb, 0.26, 0.6, "#A01E6A", seed=95)
    sleeve.rect(0, 0, 1, 0.14, hex_rgb(GOLD), 150)
    tx.vine(sleeve, 0.24, 0.03, GOLD, GOLD, n_waves=4, leaf_size=0.05, aspect=0.26 / 0.6)
    sleeve.finish()
    legs = of.cloth(cb, 0.4, 0.9, "#1E1422", seed=96)
    legs.rect(0.47, 0, 0.53, 1, hex_rgb(GOLD), 150)
    legs.finish()
    tags = of.dress(cb, shirt, sleeve, legs, upper=1.0, lower=1.0)
    jacket = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag == "torso" and c.z > hz + 0.02, "Tailcoat", offset=0.01, thickness=0.004,
                      open_front=0.07, tile=coat, axis=((0, 0, hz + 0.02), (0, 0, nz + 0.03)))
    cb.add(jacket, ("tagfn", lambda co: "torso"))
    # gold lapel embroidery strips either side of the opening
    lap = A.alloc(64, 256, rough=0.4, metal=0.6)
    lap.rect(0, 0, 1, 1, hex_rgb(GOLD))
    for k in range(10):
        tx.flower(lap, 0.5, 0.05 + k * 0.1, 0.25, ("#F6D27A", "#A01E6A", "#FFF2C0"), aspect=0.25)
    lap.finish()
    for s in (1, -1):
        strip = gm.ribbon_on_surface(cb.body_bvh, [(s * 0.075, -0.2, nz - 0.01), (s * 0.08, -0.2, cz), (s * 0.085, -0.2, hz + 0.04)], "Lapel", width=0.03, thick=0.004,
                                     offset=0.016, tile=lap, centre=(0, 0.02, 0))
        cb.add(strip, ("tagfn", lambda co: "torso"))
    hem = body.knee_j(1).z - 0.04
    tail_t = cb.tile_for(0.9, 0.5)
    tx.fabric(tail_t, "#A01E6A", grain=6, scale=2, seed=97)
    tail_t.rect(0, 0, 1, 0.06, hex_rgb(GOLD), 150)
    tx.vine(tail_t, 0.16, 0.04, GOLD, GOLD, n_waves=8, leaf_size=0.04, aspect=0.9 / 0.5)
    tail_t.finish()
    tails = gm.skirt(cb.body_bvh, hz + 0.03, hem, "CoatTails", hem_r=0.22, folds=8, fold_depth=0.012, n=56, rows=12, tile=tail_t, ry=1.0, offset=0.014, open_front=0.42)
    cb.add(tails, ("fn", of.long_weights(cb, hz + 0.03, hem, follow=0.55)))
    jb = bvh_of(jacket)
    of.buttons(cb, [(s * 0.1, hz + 0.08 + k * 0.06) for k in range(3) for s in (1, -1)], sw["metal"], r=0.011, over=jb)
    # cummerbund and an enormous bow tie
    cum = A.alloc(256, 48, rough=0.5)
    cum.rect(0, 0, 1, 1, hex_rgb("#F2B134"))
    for k in range(4):
        cum.line([(0, 0.2 + k * 0.2), (1, 0.2 + k * 0.2)], hex_rgb("#C98A1E"), 1.5, 160)
    cum.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.05), (0, 0, 1), "Cummerbund", width=0.06, thick=0.008, offset=0.012, tile=cum, n=48), ("tagfn", lambda co: "pelvis"))
    satin = A.patch("#3A1240", rough=0.25)
    dots = A.patch(GOLD, rough=0.3, metal=0.8)
    knot = of.front_point(cb, 0, nz - 0.01, 0.012)
    mb = ins.MB()
    for sgn in (1, -1):  # two splayed wings, pinched at the knot, gold dots
        w = knot + Vector((sgn * 0.05, -0.004, 0.004))
        mb.sphere(w, 1.0, satin, segs=14, scale=(0.048, 0.014, 0.034))
        for dx, dz in ((0.02, 0.012), (0.03, -0.01), (0.008, -0.004)):
            mb.sphere(w + Vector((sgn * dx, -0.013, dz)), 0.005, dots, segs=6)
    mb.sphere(knot + Vector((0, -0.012, 0.002)), 1.0, satin, segs=10, scale=(0.016, 0.014, 0.02))
    cb.add(mb.obj("BowTie"), "chest")
    cb.build_hands()
    _shoes(cb, "#140C10", accent=GOLD, sole="#0A0608", seed=98)

    # towering pompadour, slick sides, handlebar moustache
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.33, temple=0.12, ear=0.02, back=-0.3)
    hb.volume(mask, thick=0.03, top_boost=0.0, back_boost=0.05, step=2)
    # the quiff: a broad wave rolling forward off the brow, swept back over the crown
    hb.lobe((0, -0.3, 0.52), (0.3, 0.18, 0.15))
    hb.lobe((0, -0.4, 0.5), (0.24, 0.12, 0.12))
    hb.lobe((0, -0.08, 0.56), (0.33, 0.26, 0.13))
    hb.lobe((0, 0.2, 0.46), (0.34, 0.22, 0.12))
    vol = hb.build_volume(faces=2600)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    for s in (1, -1):
        for k in range(3):
            hb.clump([(s * (0.04 + k * 0.08), -0.48, 0.5 - k * 0.03), (s * (0.07 + k * 0.09), -0.36, 0.64 - k * 0.04), (s * (0.12 + k * 0.08), -0.05, 0.66 - k * 0.05), (s * (0.18 + k * 0.04), 0.3, 0.48 - k * 0.04)],
                     0.09, thick_ratio=0.35, root=0.9, belly=0.6, tip=0.3)
    cb.add(hb.build_clumps(hair), "head")
    of.moustache(cb, "handlebar", hair)
    of.rig_baton(cb, sw, side=-1)
    return cb, standard_clips(p, play=lambda sk: am.conduct(p, sk))


# ===========================================================================
# Pita — the courier; small, quick, buried in hat and scarf
# ===========================================================================


def pita():
    body = an.Body(
        1.14, 0.3, leg=0.42, shoulder=0.11, hip=0.058, arm=0.4, neck=0.022,
        chest=(0.095, 0.072, 0.09), waist=(0.088, 0.068), pelvis=(0.094, 0.07),
        r_uarm=(0.026, 0.022), r_farm=(0.022, 0.018), r_thigh=(0.044, 0.035), r_shin=(0.031, 0.024), r_neck=0.03, hand=0.16, foot=0.17,
    )
    face = an.Face(
        cranium=(0.43, 0.45, 0.43), face=(0.31, 0.3, 0.31), cheek_r=0.11, cheek_pos=(0.17, -0.26, -0.13), jaw=(0.19, 0.16, 0.1),
        chin_r=0.055, chin_z=-0.35, iris="#6A3A18", iris_size=0.6, eye_r=0.108, lid_open=-40, lid_low=46, eye_tilt=2,
        brow_col="#3A1E10", brow_w=0.034, brow_arch=0.05, brow_tilt=4, nose="snub", nose_size=0.8, mouth_w=0.1, smile=0.14, lip_col="#B4605A", ears=1.2, ear_out=0.4,
    )
    p = am.Persona(energy=1.4, tempo=1.35, stride=1.15, bounce=1.6, sway=0.8, arm_swing=1.4, elbow_bend=16, spread=8,
                   idle="fidget", talk="big", gait="skip", tilt=6)
    cb = CharacterBuild("pita", body, face, p, atlas=2048, density=820)
    skin = "#A06844"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FFE066", paint="#FFF8D8", inner=0.1)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#5A2E16", light="#B0703A", seed=101)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):
            fp.blossom(t, s * 0.23, -0.14, 0.04, petals=5, centre="#FFB020")
        fp.dots_arc(t, 0, -0.05, 0.12, 0.05, math.pi + 0.5, 2 * math.pi - 0.5, 5, 0.006)

    _head(cb, skin, "#D0705A", motifs, hair.uv(0.5, 0.3), seed=102, freckles=30)
    cb.build_body(faces=3000)

    shirt = of.cloth(cb, 0.6, 0.35, "#E8D9BE", seed=103)
    for k in range(16):
        shirt.line([(k / 16, 0), (k / 16, 1)], hex_rgb("#5A8AB0"), 1.2, 140)
    shirt.finish()
    shorts = of.cloth(cb, 0.3, 0.6, "#3A4A6A", seed=104)
    shorts.finish()
    sock = A.alloc(64, 128, rough=0.85)
    tx.knit(sock, "#E8E0D0", rib=16)
    sock.rect(0, 0.82, 1, 0.9, hex_rgb("#C02A2A"), 160)
    sock.finish()
    tags = of.dress(cb, shirt, shirt, shorts, upper=0.6, lower=0.0, trouser=0.0, sock=sock)
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.hip_j(s), body.knee_j(s), 0.62, shorts, "ShortsHem" + x, width=0.03, thick=0.008, tag="thigh" + x)
        of.cuff(cb, body.shoulder_j(s), body.elbow_j(s), 0.58, shirt, "SleeveHem" + x, width=0.025, thick=0.006, tag="uarm" + x)
    # braces
    br = A.alloc(128, 16, rough=0.6)
    br.rect(0, 0, 1, 1, hex_rgb("#C02A2A"))
    br.finish()
    for s in (1, -1):
        cb.add(gm.ribbon_on_surface(cb.body_bvh, [(s * 0.06, -0.2, hz + 0.02), (s * 0.065, -0.2, cz), (s * 0.07, 0, nz + 0.005), (s * 0.05, 0.2, cz), (s * 0.04, 0.2, hz + 0.02)],
                                    "Brace", width=0.016, thick=0.004, offset=0.008, tile=br, centre=(0, 0.0, 0)), ("tagfn", lambda co: "torso"))
    # long striped scarf, one end flung over the shoulder
    sc_t = A.alloc(64, 512, rough=0.9)
    cols = [MARIG, TEAL, ROSE, "#FFE066", PLUM]
    for k in range(20):
        sc_t.rect(0, k / 20, 1, (k + 1) / 20, hex_rgb(cols[k % 5]))
    for k in range(20):
        sc_t.line([(k / 20, 0), (k / 20, 0.03)], hex_rgb(CREAM), 1.0, 160)
    sc_t.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, -0.0, nz + 0.01), (0, 0.3, 1), "Scarf", width=0.05, thick=0.018, offset=0.01, tile=sc_t, n=36, bulge=1.0), ("fn", lambda co: {"neck": 0.5, "chest": 0.5}))
    front_end = gm.ribbon_on_surface(cb.body_bvh, [(0.04, -0.12, nz - 0.01), (0.05, -0.12, cz), (0.05, -0.12, hz + 0.02), (0.05, -0.12, hz - 0.08)], "ScarfEnd", width=0.05, thick=0.008,
                                     offset=0.02, tile=sc_t, centre=(0, 0.0, 0))
    cb.add(front_end, ("tagfn", lambda co: "torso" if co.z > hz else "pelvis"))
    back_end = gm.ribbon_on_surface(cb.body_bvh, [(-0.06, -0.05, nz), (-0.09, 0.04, nz - 0.01), (-0.05, 0.1, cz), (-0.04, 0.1, hz - 0.02)], "ScarfBack", width=0.05, thick=0.008,
                                    offset=0.02, tile=sc_t, centre=(0, 0.0, 0))
    cb.add(back_end, ("tagfn", lambda co: "torso"))
    cb.build_hands()
    _shoes(cb, "#6A3A22", accent=MARIG, sole="#EFE6D6", seed=105, r_scale=1.1)

    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.28, temple=0.14, ear=0.04, back=-0.34)
    hb.volume(mask, thick=0.04, top_boost=0.0, back_boost=0.12, step=2)
    vol = hb.build_volume(faces=1500)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    for x in (-0.1, 0.02, 0.14):  # tufts under the cap
        hb.clump([(x, -0.38, 0.3), (x + 0.03, -0.44, 0.2), (x + 0.05, -0.43, 0.12)], 0.06, root=0.8, belly=0.4, thick_ratio=0.5)
    for s in (1, -1):
        hb.clump([(s * 0.38, -0.12, 0.15), (s * 0.44, -0.1, 0.04), (s * 0.44, -0.06, -0.04)], 0.06, root=0.8, belly=0.4, thick_ratio=0.5)
    cb.add(hb.build_clumps(hair), "head")
    cap_b = A.alloc(256, 64, rough=0.8)
    tx.fabric(cap_b, "#2E5A8A", grain=5, scale=1, seed=106)
    cap_b.rect(0, 0.0, 1, 0.2, hex_rgb(MARIG))
    cap_b.finish()
    of.peaked_cap(cb, cap_b, A.patch("#2E5A8A", rough=0.8), A.patch("#1E3A5A", rough=0.5), z=0.26, r=0.5, top_r=0.66, tilt=(-8, -10), name="CourierCap")
    # satchel with a letter peeking out
    leather = A.alloc(128, 128, rough=0.6)
    tx.leather(leather, "#8A4E2A", seed=107)
    leather.rect(0, 0.6, 1, 1, hex_rgb("#7A4222"), 140)
    leather.ellipse(0.5, 0.62, 0.06, 0.06, hex_rgb(GOLD))
    leather.finish()
    sc = Vector((body.pelvis[0] + 0.05, -0.02, hz - 0.03))
    mb = ins.MB()
    mb.box(sc, (0.05, 0.17, 0.13), leather.uv(0.5, 0.3))
    mb.box(sc + Vector((0.004, 0, 0.04)), (0.054, 0.174, 0.05), leather.uv(0.5, 0.8))
    mb.box(sc + Vector((-0.005, -0.03, 0.07)), (0.012, 0.09, 0.06), A.patch("#F4EBDC", rough=0.7))
    cb.add(mb.obj("Satchel", smooth=False), "hips")
    cb.add(gm.ribbon_on_surface(cb.body_bvh, [(-body.shoulder_j(1).x * 0.6, 0.0, nz + 0.01), (-0.04, -body.chest[1], cz), (0.08, -0.06, hz + 0.04), sc + Vector((0.0, 0, 0.06))],
                                "SatchelStrap", width=0.02, thick=0.004, offset=0.016, tile=br, centre=(0, 0.0, 0)), ("tagfn", lambda co: "torso"))
    return cb, standard_clips(p)


DESIGNS3 = {"warden_ofelio": warden_ofelio, "marisol": marisol, "lucho": lucho, "chela": chela, "ruperto": ruperto, "pita": pita}
