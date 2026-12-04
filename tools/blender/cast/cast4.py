"""
The rest of the Remembered: the gardener, the archivist, the songwriter and
her daughter, and two background performers built to be re-coloured into a
crowd without looking like the named cast.

    rosalba        tall and strong, enormous garden hat ringed with blossoms
    severo         very tall, narrow and stooped, ink-blue robe, bald with a fringe
    celestina      twenty, long braid with a ribbon, bridge-coloured tiers, ornate guitar
    amalia         small, upright, silver bun with a pencil, long cardigan, locket
    spirit_stout   broad festival drummer
    spirit_dancer  slight dancer in a full circle skirt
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
from .cast2 import CREAM, GOLD, LEAF, MARIG, PLUM, ROSE, TEAL, WINE, hair_tile, marigold_tiles, straw
from .cast3 import _head, _hoops, _shoes
from .character import CharacterBuild, standard_clips
from .designs import std_swatches
from .kit import bvh_of, hex_rgb, shade

D = math.radians


def _blossom_tile(A, a, b):
    t = A.alloc(32, 32, rough=0.85)
    t.rect(0, 0, 0.5, 1, hex_rgb(a))
    t.rect(0.5, 0, 1, 1, hex_rgb(b))
    t.finish()
    return t


# ===========================================================================
# Rosalba — keeper of the Garden of Offerings
# ===========================================================================


def rosalba():
    body = an.Body(
        1.78, 0.27, leg=0.46, shoulder=0.16, hip=0.08, arm=0.41, neck=0.034,
        chest=(0.14, 0.1, 0.12), waist=(0.12, 0.09), pelvis=(0.15, 0.11), bust=0.35, feminine=True,
        r_uarm=(0.04, 0.034), r_farm=(0.032, 0.026), r_thigh=(0.064, 0.05), r_shin=(0.042, 0.032), r_neck=0.036, hand=0.17, foot=0.15,
    )
    face = an.Face(
        cranium=(0.41, 0.43, 0.43), face=(0.3, 0.3, 0.38), jaw=(0.2, 0.17, 0.13), jaw_corners=0.35, chin_z=-0.41, cheek_r=0.1,
        cheek_pos=(0.17, -0.26, -0.1), iris="#2E4A2A", eye_r=0.084, lid_open=-25, lid_low=42, eye_tilt=-2, brow_col="#5A5048",
        brow_w=0.036, brow_arch=0.04, brow_tilt=3, nose="long", nose_size=1.05, mouth_w=0.118, smile=0.11, lip_col="#9A5A50",
    )
    p = am.Persona(energy=0.85, tempo=0.85, stride=1.05, bounce=0.6, sway=0.9, arm_swing=0.7, elbow_bend=18, spread=8,
                   idle="hands_front", talk="gentle", gait="glide", feminine=True, tilt=-3)
    cb = CharacterBuild("rosalba", body, face, p, atlas=2048, density=620)
    skin = "#7A4A32"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#7CFFB0", paint="#E8FFF0", inner=0.08)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#3A3430", light="#9A928A", seed=111)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):  # a vine from the temple down the cheek, leaves along it
            pts = [(s * 0.3, 0.12), (s * 0.27, 0.0), (s * 0.24, -0.12), (s * 0.18, -0.22)]
            fp.stroke(t, pts, 2.2)
            for k, (x, z) in enumerate(pts[:-1]):
                fp.petal(t, x, z, (math.pi if s > 0 else 0) + (0.5 if k % 2 else -0.5) * s, 0.05, 0.022)
        fp.blossom(t, 0, 0.3, 0.06, petals=6)

    _head(cb, skin, "#A85A48", motifs, hair.uv(0.5, 0.3), seed=112, age=0.45)
    cb.build_body(faces=3400)

    blouse = of.cloth(cb, 0.85, 0.4, "#E8DCC4", seed=113)
    for uc in (0.5, 0.0, 1.0):
        tx.band_steps(blouse, 0.88, 0.05, LEAF, n=6)
    blouse.finish()
    tags = of.dress(cb, blouse, blouse, None, upper=1.0, lower=0.55, pelvis=(seat := of.cloth(cb, 0.6, 0.3, "#6A4A2A", seed=114)), thigh=seat)
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.55, blouse, "Roll" + x, width=0.035, thick=0.009, tag="farm" + x)
    # long skirt, earth brown with a border of sprouting leaves
    sk_t = cb.tile_for(1.0, 0.62)
    tx.fabric(sk_t, "#6A4A2A", grain=7, scale=2, seed=115)
    sk_t.rect(0, 0, 1, 0.18, hex_rgb("#3E5A2E"), 140)
    tx.vine(sk_t, 0.09, 0.05, "#9AD08A", "#9AD08A", n_waves=7, leaf_size=0.06, aspect=1 / 0.62)
    tx.band_zigzag(sk_t, 0.2, 0.02, "#E8DCC4", n=30)
    sk_t.finish()
    hem = 0.1
    skirt = gm.skirt(cb.body_bvh, hz + 0.06, hem, "Skirt", hem_r=0.27, folds=12, fold_depth=0.016, n=64, rows=14, tile=sk_t, ry=1.0, offset=0.012, turns=2)
    cb.add(skirt, ("fn", of.long_weights(cb, hz + 0.06, hem, follow=0.75)))
    # pocketed canvas apron over it, seed packets and a trowel
    ap = cb.tile_for(0.4, 0.5, rough=0.85)
    tx.fabric(ap, "#C8B890", grain=5, scale=2, seed=116)
    for k, u0 in enumerate((0.08, 0.38, 0.68)):
        ap.rect(u0, 0.45, u0 + 0.26, 0.7, hex_rgb("#B8A478"), 140)
        ap.line([(u0, 0.7), (u0 + 0.26, 0.7)], hex_rgb("#6A5A3A"), 1.2, 160)
    for k in range(5):
        tx.leaf(ap, 0.15 + k * 0.17, 0.85, 0.08, 1.2 + k, LEAF, aspect=0.8)
    ap.finish()
    sbv = bvh_of(skirt)
    apron = gm.panel(sbv, "Apron", hz + 0.06, hz - 0.36, 0.16, tile=ap, offset=0.008, flare=0.25, n=14, rows=12)
    cb.add(apron, ("fn", of.long_weights(cb, hz + 0.06, hz - 0.36, follow=0.6)))
    tie = A.alloc(128, 16, rough=0.8)
    tie.rect(0, 0, 1, 1, hex_rgb("#8A7A52"))
    tie.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.065), (0, 0, 1), "ApronTie", width=0.022, thick=0.006, offset=0.02, tile=tie, n=40), ("tagfn", lambda co: "pelvis"))
    mb = ins.MB()
    pk = of.front_point(cb, -0.09, hz - 0.12, 0.05)
    mb.box(pk + Vector((0, 0, 0.04)), (0.03, 0.008, 0.045), A.patch("#E2702E", rough=0.8))
    mb.box(pk + Vector((0.045, 0, 0.035)), (0.026, 0.008, 0.04), A.patch("#D9467A", rough=0.8))
    mb.cylinder(pk + Vector((0.18, 0, 0.0)), pk + Vector((0.185, 0, 0.09)), 0.007, 0.007, 6, A.patch("#6A3A22", rough=0.6))
    mb.sphere(pk + Vector((0.185, -0.004, 0.11)), 1.0, sw["silver"], segs=8, scale=(0.016, 0.005, 0.026))
    cb.add(mb.obj("ApronPockets"), "hips")
    # jade rebozo
    rb = cb.tile_for(0.95, 0.34, rough=0.9)
    tx.fabric(rb, "#1E6A5A", grain=6, scale=2, seed=117)
    for k in range(18):
        rb.rect(0, 0.12 + k * 0.045, 1, 0.12 + k * 0.045 + 0.012, hex_rgb(("#3AA08A", "#E8DCC4", "#7CFFB0")[k % 3]), 120)
    rb.rect(0, 0, 1, 0.1, hex_rgb("#164E42"), 140)
    for k in range(200):
        rb.line([(k / 200, 0.0), (k / 200 + 0.002, 0.1)], hex_rgb(("#3AA08A", "#E8DCC4")[k % 2]), 0.9, 150)
    rb.finish()
    reb = gm.drape(cb.body_bvh, nz - 0.005, "Rebozo", front_open=0.3, length=0.22, flare=0.08, folds=10, fold_depth=0.009, n=56, rows=12, tile=rb, offset=0.02, back_drop=0.18, point_back=0.05)
    cb.add(reb, ("tagfn", lambda co: "torso"))
    cb.build_hands()
    _shoes(cb, "#3A2A1E", kind="boot", sole="#2A1A12", seed=118)

    # long braid down the back, under a wide-brimmed garden hat ringed with blossoms
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.3, temple=0.14, ear=0.04, back=-0.32)
    hb.volume(mask, thick=0.03, top_boost=0.05, back_boost=0.1, step=2)
    hr.braid(hb, [(0, 0.42, -0.1), (0, 0.5, -0.35), (0.02, 0.48, -0.6), (0.03, 0.44, -0.85)], 0.13, lobes=14)
    vol = hb.build_volume(faces=2400)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    st = A.alloc(256, 256, rough=0.85)
    straw(st, "#C9A055", band=[(0.0, 0.16, "#1E6A5A")])
    sb = A.alloc(384, 128, rough=0.85)
    straw(sb, "#C9A055")
    of.hat_brim(cb, "GardenHat", 0.48, 0.24, 1.55, st, sb, z=0.27, y=0.03, dent=0.1, upturn=-0.06, front_dip=0.08, tilt=(-6, -3), taper=0.06)
    pet, ctr = marigold_tiles(A)
    pink = _blossom_tile(A, "#F27AA8", "#D9467A")
    white = _blossom_tile(A, "#F4EEDC", "#E2D6C2")
    hc = body.hc
    for k in range(14):
        a = 2 * math.pi * k / 14 + 0.2
        r = 0.5 * H
        pos = hc + Vector((math.cos(a) * r, 0.03 * H + math.sin(a) * r * 0.92, 0.33 * H))
        tl = (pet, pink, white)[k % 3]
        cb.add(gm.blossom(pos, (math.cos(a) * 0.7, math.sin(a) * 0.7, 0.6), 0.03 + 0.008 * (k % 2), tl, ctr, "marigold" if tl is pet else "daisy", "HatFlower%d" % k), "head")
    return cb, standard_clips(p)


# ===========================================================================
# Archivist Severo — long, narrow and stooped over other people's memories
# ===========================================================================


def severo():
    body = an.Body(
        1.96, 0.285, leg=0.47, shoulder=0.15, hip=0.07, arm=0.44, neck=0.034,
        chest=(0.12, 0.085, 0.13), waist=(0.095, 0.075), pelvis=(0.1, 0.078),
        r_uarm=(0.028, 0.024), r_farm=(0.024, 0.02), r_thigh=(0.046, 0.038), r_shin=(0.032, 0.025), r_neck=0.03, hand=0.18, foot=0.15,
    )
    face = an.Face(
        cranium=(0.4, 0.44, 0.47), cranium_z=0.13, face=(0.26, 0.29, 0.42), jaw=(0.15, 0.14, 0.15), jaw_z=-0.32, chin_r=0.05, chin_z=-0.46,
        chin_y=-0.25, cheek_r=0.08, cheek_pos=(0.15, -0.25, -0.12), iris="#3A3A52", eye_r=0.076, lid_open=-18, lid_low=40, eye_tilt=-8,
        brow_col="#C8C2BC", brow_w=0.03, brow_arch=0.09, brow_tilt=14, brow_z=0.17, nose="long", nose_size=1.3, mouth_w=0.095, smile=-0.02,
        ears=1.2, lip_col="#8A5A52",
    )
    p = am.Persona(energy=0.7, tempo=0.75, slouch=14, head_fwd=10, stride=0.95, bounce=0.35, sway=0.3, arm_swing=0.4, elbow_bend=24, spread=4,
                   idle="hands_back", talk="precise", gait="glide", lean_walk=8, tilt=-6)
    cb = CharacterBuild("severo", body, face, p, atlas=2048, density=580)
    skin = "#B08868"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#B8C8FF", paint="#F2F4FF", inner=0.08)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#C8C2BC", light="#F4F0EA", dark="#8A847E", seed=121)

    def motifs(fp, t):
        f = fp.cb.f
        # lines of tiny "script" under each eye and across the brow, a keyhole on the forehead
        for s in (1, -1):
            for row in range(2):
                z = f.eye_z - f.eye_r * 1.5 - row * 0.03
                for k in range(5):
                    x = s * (f.eye_x - 0.06 + k * 0.03)
                    fp.stroke(t, [(x, z), (x + s * 0.016, z + 0.006 * (1 if k % 2 else -1))], 1.4)
        fp.dot(t, 0, 0.32, 0.03)
        fp.stroke(t, [(0, 0.3), (0, 0.22)], 3.0)
        fp.dots_arc(t, 0, 0.3, 0.1, 0.07, 0.2, math.pi - 0.2, 7, 0.006)

    _head(cb, skin, "#B07060", motifs, hair.uv(0.5, 0.3), seed=122, age=0.9)
    cb.build_body(faces=3200)

    robe = cb.tile_for(0.75, 0.5)
    tx.fabric(robe, "#1C2348", grain=7, scale=2, seed=123)
    for k in range(40):
        robe.line([(k / 40, 0), (k / 40 + 0.004, 1)], hex_rgb("#232B58"), 1.0, 120)
    for sg in (1, -1):  # silver-stitched front edges
        robe.rect(0.5 + sg * 0.02 - 0.006, 0, 0.5 + sg * 0.02 + 0.006, 1, hex_rgb("#B8C8FF"), 150)
    robe.finish()
    sleeve = of.cloth(cb, 0.26, 0.6, "#1C2348", seed=124)
    sleeve.finish()
    tags = of.dress(cb, robe, sleeve, of.cloth(cb, 0.3, 0.9, "#2A2A32", seed=125), upper=1.0, lower=1.0)
    hem = 0.07
    rt = cb.tile_for(0.8, 0.95)
    tx.fabric(rt, "#1C2348", grain=7, scale=2, seed=126)
    for k in range(40):
        rt.line([(k / 40, 0), (k / 40 + 0.004, 1)], hex_rgb("#232B58"), 1.0, 120)
    rt.rect(0, 0, 1, 0.05, hex_rgb("#B8C8FF"), 150)
    tx.band_diamonds(rt, 0.08, 0.025, ["#B8C8FF", "#7A86C8"], n=24)  # a border of seals
    rt.finish()
    skirt = gm.skirt(cb.body_bvh, hz + 0.04, hem, "Robe", hem_r=0.17, folds=10, fold_depth=0.012, n=56, rows=16, tile=rt, ry=1.0, offset=0.01, turns=2)
    cb.add(skirt, ("fn", of.long_weights(cb, hz + 0.04, hem, follow=0.8)))
    # wide sleeves: drooping bell cuffs
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.7, sleeve, "Bell" + x, width=0.09, thick=0.006, roll=0.0, tag="farm" + x, droop=0.04)
    # stole of the archive, silver keys at the ends
    stole_t = A.alloc(64, 512, rough=0.6)
    stole_t.rect(0, 0, 1, 1, hex_rgb("#5A2E6A"))
    for k in range(16):
        stole_t.rect(0.1, k / 16 + 0.02, 0.9, k / 16 + 0.03, hex_rgb("#B8C8FF"))
    stole_t.finish()
    for s in (1, -1):
        st = gm.ribbon_on_surface(cb.body_bvh, [(s * 0.05, 0.06, nz + 0.01), (s * 0.06, -0.1, nz - 0.03), (s * 0.06, -0.12, cz), (s * 0.06, -0.12, hz), (s * 0.06, -0.12, hz - 0.2)],
                                  "Stole", width=0.045, thick=0.005, offset=0.016, tile=stole_t, centre=(0, 0.0, 0))
        cb.add(st, ("tagfn", lambda co: "torso" if co.z > hz else "pelvis"))
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.05), (0, 0, 1), "Cord", width=0.014, thick=0.01, offset=0.02, tile=stole_t, n=36), ("tagfn", lambda co: "pelvis"))
    mb = ins.MB()
    for s in (1, -1):
        kp = of.front_point(cb, s * 0.06, hz - 0.22, 0.03)
        mb.torus(kp, (0, 1, 0), 0.014, 0.003, sw["silver"], segs=12, sides=4)
        mb.cylinder(kp + Vector((0, 0, -0.014)), kp + Vector((0, 0, -0.06)), 0.003, 0.003, 6, sw["silver"])
        mb.box(kp + Vector((s * 0.006, 0, -0.055)), (0.012, 0.004, 0.008), sw["silver"])
    cb.add(mb.obj("Keys"), "hips")
    cb.build_hands()
    _shoes(cb, "#16141E", sole="#0E0A10", seed=127)

    # bald crown, a fringe of white hair around the back, long eyebrows already set
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.2, temple=0.08, ear=0.02, back=-0.3)
    keep = lambda pt: mask(pt) and (pt - body.hc).z / H < 0.16  # noqa: E731
    hb.volume(keep, thick=0.035, top_boost=0.0, back_boost=0.15, step=2)
    vol = hb.build_volume(faces=1300)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    for s in (1, -1):  # wisps over the ears
        hb.clump([(s * 0.38, 0.0, 0.08), (s * 0.45, 0.02, -0.02), (s * 0.47, 0.06, -0.1)], 0.07, root=0.8, belly=0.5, thick_ratio=0.5)
    cb.add(hb.build_clumps(hair), "head")
    f = face
    specs_c = body.hc + Vector((0, (f.eye_y - f.eye_r) * H - 0.03, (f.eye_z - 0.03) * H))
    cb.add(ins.spectacles(sw, specs_c, f.eye_x * H, f.eye_r * H * 1.15), "head")
    chain = A.alloc(64, 8, rough=0.3, metal=1.0)
    chain.rect(0, 0, 1, 1, hex_rgb("#D9D9E0"))
    chain.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, -0.01, nz + 0.0), (0, 0.4, 1), "SpecChain", width=0.004, thick=0.003, offset=0.014, tile=chain, droop=0.1, n=36),
           ("fn", lambda co: {"chest": 0.8, "neck": 0.2}))
    # a ledger held to the chest in the right hand
    led = A.alloc(128, 96, rough=0.6)
    tx.leather(led, "#5A2E6A", seed=128)
    led.rect(0.08, 0.08, 0.92, 0.92, hex_rgb("#4A2458"), 140)
    led.ellipse(0.5, 0.5, 0.12, 0.16, hex_rgb("#B8C8FF"))
    led.finish()
    hp, d = of.hand_rest(cb, -1)
    mb = ins.MB()
    mb.box(hp + Vector((0, -0.04, 0.02)), (0.03, 0.15, 0.2), led.uv(0.5, 0.5))
    mb.box(hp + Vector((0.004, -0.04, 0.02)), (0.026, 0.145, 0.19), A.patch("#F2EAD8", rough=0.8))
    cb.add(mb.obj("Prop_Ledger", smooth=False), "hand.R")
    return cb, standard_clips(p)


# ===========================================================================
# Celestina — who wrote the song; twenty for ever, a bridge of colour
# ===========================================================================


def celestina():
    body = an.Body(
        1.62, 0.285, leg=0.47, shoulder=0.138, hip=0.074, arm=0.41, neck=0.036,
        chest=(0.115, 0.085, 0.11), waist=(0.09, 0.07), pelvis=(0.125, 0.09), bust=0.3, feminine=True,
        r_uarm=(0.03, 0.025), r_farm=(0.025, 0.02), r_thigh=(0.056, 0.044), r_shin=(0.038, 0.028), r_neck=0.031, hand=0.16, foot=0.15,
    )
    face = an.Face(
        cranium=(0.41, 0.43, 0.43), face=(0.29, 0.3, 0.35), jaw=(0.18, 0.15, 0.11), chin_r=0.048, chin_z=-0.4, cheek_r=0.098,
        cheek_pos=(0.165, -0.27, -0.12), iris="#4A2A12", iris_size=0.58, eye_r=0.096, eye_tilt=6, lid_open=-34, lid_low=46,
        brow_col="#1E120C", brow_w=0.036, brow_arch=0.055, brow_tilt=-2, nose="button", nose_size=0.9, mouth_w=0.108, smile=0.1, lip_col="#B4485A",
    )
    p = am.Persona(energy=1.1, tempo=1.05, stride=1.0, bounce=1.0, sway=1.1, arm_swing=0.95, elbow_bend=14, spread=6,
                   idle="plain", talk="open", gait="normal", feminine=True, tilt=5, chin_up=2)
    cb = CharacterBuild("celestina", body, face, p, atlas=2048, density=760)
    skin = "#9A6242"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FFB347", paint="#FFF0D8", inner=0.1)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#1E120C", light="#7A4A2A", seed=131, streaks=130)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):
            fp.blossom(t, s * 0.3, f.eye_z + 0.02, 0.05, petals=8, col="#FFD08A", centre="#FF8A2A")
            fp.dots_arc(t, s * f.eye_x, f.eye_z + 0.02, 0.12, 0.12, 0.6, 2.5, 5, 0.006)
            fp.dots_arc(t, s * 0.2, -0.17, 0.035, 0.035, 0, 2 * math.pi, 6, 0.006)
        fp.petal(t, 0, -0.35, -math.pi / 2, 0.06, 0.026)
        fp.dot(t, 0, 0.2, 0.012)

    _head(cb, skin, "#C8605A", motifs, hair.uv(0.5, 0.3), seed=132)
    cb.build_body(faces=3200)

    blouse = cb.tile_for(0.8, 0.36)
    tx.fabric(blouse, "#F6EEDC", grain=5, scale=2, seed=133)
    for uc in (0.5, 0.0, 1.0):
        for k in range(5):
            tx.flower(blouse, uc - 0.1 + k * 0.05, 0.86, 0.045, (MARIG if k % 2 else "#E5781B", "#8A3B12", "#FFD24A"), aspect=0.8 / 0.36, kind="marigold")
        tx.vine(blouse, 0.74, 0.025, TEAL, LEAF, n_waves=6, leaf_size=0.03, aspect=0.8 / 0.36, u0=uc - 0.14, u1=uc + 0.14)
        tx.band_zigzag(blouse, 0.68, 0.015, ROSE, n=12)
    blouse.finish()
    sleeve = cb.tile_for(0.28, 0.3)
    tx.fabric(sleeve, "#F6EEDC", grain=5, scale=2, seed=134)
    for k in range(5):
        tx.flower(sleeve, k / 5 + 0.1, 0.12, 0.08, (MARIG, "#8A3B12", "#FFD24A"), aspect=0.28 / 0.3, kind="marigold")
    sleeve.finish()
    seat = of.cloth(cb, 0.6, 0.3, "#E5781B", seed=135)
    seat.finish()
    tags = of.dress(cb, blouse, sleeve, None, upper=0.85, lower=0.0, pelvis=seat, thigh=seat)
    for s, x in ((1, ".L"), (-1, ".R")):
        sh, el = body.shoulder_j(s), body.elbow_j(s)
        puff = gm.hug_ring(cb.body_bvh, sh.lerp(el, 0.35), el - sh, "Puff" + x, width=0.06, thick=0.014, offset=0.008, tile=sleeve, n=22, bulge=1.0)
        cb.add(puff, ("tagfn", lambda co, x=x: "uarm" + x))
    sash = A.alloc(256, 48, rough=0.6)
    sash.rect(0, 0, 1, 1, hex_rgb(TEAL))
    tx.band_diamonds(sash, 0.5, 0.5, [MARIG, CREAM, ROSE], n=16)
    sash.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.07), (0, 0, 1), "Sash", width=0.05, thick=0.008, offset=0.014, tile=sash, n=48), ("tagfn", lambda co: "pelvis"))
    # three tiers in the colours of the marigold bridge at dusk
    tiers = [("#F2A21E", "#FFD24A"), ("#E5562E", "#F2A21E"), ("#B0306E", "#E5562E")]
    top, bottom = hz + 0.07, 0.11
    step = (top - bottom) / 3
    prev = None
    for k, (base, trim) in enumerate(tiers):
        t = cb.tile_for(1.0, 0.3)
        tx.fabric(t, base, grain=6, scale=2, seed=136 + k)
        t.rect(0, 0, 1, 0.12, hex_rgb(trim), 150)
        tx.band_scallop(t, 0.12, 0.05, trim, n=28, down=False)
        r = random.Random(140 + k)
        for j in range(14):
            tx.petal(t, r.random(), 0.3 + r.random() * 0.6, 0.06, 0.03, r.random() * 6, shade(base, 1.18), aspect=1 / 0.3)
        t.finish()
        z0 = top - step * k + (0.025 if k else 0)
        z1 = top - step * (k + 1)
        hem_r = 0.17 + 0.045 * k
        sk = gm.skirt(cb.body_bvh, z0, z1, "Tier%d" % k, hem_r=hem_r, waist_r=prev, folds=12 + 4 * k, fold_depth=0.012, n=64, rows=8, tile=t,
                      ry=1.0, offset=0.012 + 0.005 * k, ruffle=0.003 * k, turns=2)
        cb.add(sk, ("fn", of.long_weights(cb, top, z1, follow=0.8)))
        prev = hem_r * 0.9
    cb.build_hands()

    def sandal(t):
        t.rect(0, 0, 1, 1, hex_rgb("#8A4E2A"), 128)
        for k in range(6):
            t.line([(0.05 + k * 0.16, 0.2), (0.05 + k * 0.16, 0.9)], hex_rgb("#5A2E1A"), 2.0, 170)

    cb.build_shoes(sandal, sole="#4A2A1A")

    # centre-parted hair into one long braid with a teal ribbon, marigold behind the ear
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.3, temple=0.14, ear=0.04, back=-0.3)
    hb.volume(mask, thick=0.035, top_boost=0.12, back_boost=0.12, step=2)
    hb.carve((0, -0.3, 0.55), (0.012, 0.25, 0.06))
    hr.braid(hb, [(0, 0.44, -0.05), (0.02, 0.52, -0.3), (0.03, 0.5, -0.6), (0.02, 0.46, -0.95), (0.0, 0.44, -1.2)], 0.15, lobes=20)
    vol = hb.build_volume(faces=2800)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    for s in (1, -1):
        for k in range(3):
            x0 = s * (0.04 + k * 0.09)
            hb.clump([(x0, -0.31, 0.47 - k * 0.07), (s * (0.22 + k * 0.06), -0.14, 0.44 - k * 0.09), (s * (0.34 + k * 0.02), 0.16, 0.26 - k * 0.08), (s * 0.1, 0.44, 0.0)],
                     0.1, thick_ratio=0.3, root=0.9, belly=0.5, tip=0.3)
    cb.add(hb.build_clumps(hair), "head")
    rib = A.alloc(128, 24, rough=0.4)
    rib.rect(0, 0, 1, 1, hex_rgb(TEAL))
    rib.rect(0, 0.4, 1, 0.6, hex_rgb("#6FE3D2"))
    rib.finish()
    tip = body.hc + Vector((0.0, 0.45 * H, -1.05 * H))
    for sgn in (1, -1):
        cb.add(gm.stud(tip + Vector((sgn * 0.022, 0.012, 0.01)), (sgn * 0.6, 1, 0.3), 0.022, rib, "Ribbon", flat=0.4), "head")
        mbr = ins.MB()
        mbr.box(tip + Vector((sgn * 0.016, 0.014, -0.05)), (0.014, 0.004, 0.08), rib.uv(0.5, 0.5))
        cb.add(mbr.obj("RibbonTail", smooth=False), "head")
    pet, ctr = marigold_tiles(A)
    cb.add(gm.blossom(body.hc + Vector((0.4 * H, 0.06 * H, 0.12 * H)), (1, 0.1, 0.3), 0.04, pet, ctr, "marigold", "EarFlower"), "head")
    _hoops(cb, sw, r=0.012, z=-0.2)
    play = of.rig_guitar(cb, sw, scale=1.0, wood="#E2B070", rosette=MARIG, accent=TEAL, back_wood="#7A3E1E", ornate=True, tempo=1.05)
    return cb, standard_clips(p, play=play)


# ===========================================================================
# Amalia — Celestina's daughter; precise, proud, sewing her grief shut
# ===========================================================================


def amalia():
    body = an.Body(
        1.5, 0.29, leg=0.43, shoulder=0.14, hip=0.075, arm=0.4, neck=0.03,
        chest=(0.125, 0.095, 0.12), waist=(0.105, 0.085), pelvis=(0.135, 0.1), bust=0.4, feminine=True,
        r_uarm=(0.034, 0.029), r_farm=(0.027, 0.022), r_thigh=(0.058, 0.046), r_shin=(0.036, 0.028), r_neck=0.032, hand=0.15, foot=0.14,
    )
    face = an.Face(
        cranium=(0.41, 0.43, 0.43), face=(0.28, 0.3, 0.37), jaw=(0.17, 0.15, 0.13), jaw_z=-0.29, chin_r=0.05, chin_z=-0.41, chin_y=-0.27,
        cheek_r=0.09, cheek_pos=(0.16, -0.26, -0.1), iris="#3A2416", eye_r=0.08, lid_open=-24, lid_low=43, eye_tilt=2,
        brow_col="#A8A29C", brow_w=0.028, brow_arch=0.07, brow_tilt=-6, brow_z=0.15, nose="hook", nose_size=1.02, mouth_w=0.098, smile=-0.03, lip_col="#9A5058",
    )
    p = am.Persona(energy=0.75, tempo=0.85, chin_up=5, slouch=4, stride=0.8, bounce=0.45, sway=0.7, arm_swing=0.5, elbow_bend=22, spread=5,
                   idle="hands_front", talk="precise", gait="shuffle", lean_walk=5, feminine=True, tilt=-2)
    cb = CharacterBuild("amalia", body, face, p, atlas=2048, density=660)
    skin = "#A87A5A"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#D8B4FF", paint="#F8F0FF", inner=0.08)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#BEB8B2", light="#F2EEE8", dark="#86807A", seed=151)

    def motifs(fp, t):
        f = fp.cb.f
        # stitched seams: dashed arcs around the eyes and down the chin
        for s in (1, -1):
            for k in range(7):
                a0 = 0.5 + k * 0.32
                cx, cz2 = s * f.eye_x, f.eye_z
                p0 = (cx + math.cos(a0) * 0.12 * s, cz2 + math.sin(a0) * 0.12)
                p1 = (cx + math.cos(a0 + 0.16) * 0.12 * s, cz2 + math.sin(a0 + 0.16) * 0.12)
                fp.stroke(t, [p0, p1], 2.0)
            fp.petal(t, s * 0.21, -0.16, -math.pi / 2, 0.05, 0.022)
        for k in range(4):
            fp.stroke(t, [(-0.02, -0.33 - k * 0.025), (0.02, -0.34 - k * 0.025)], 1.6)
        fp.blossom(t, 0, 0.27, 0.05, petals=5)

    _head(cb, skin, "#B8706A", motifs, hair.uv(0.5, 0.3), seed=152, age=0.95)
    cb.build_body(faces=3200)

    dress_t = cb.tile_for(0.8, 0.4)
    tx.fabric(dress_t, "#8E7AB0", grain=5, scale=2, seed=153)
    for k in range(30):
        tx.flower(dress_t, (k * 0.137) % 1, (k * 0.311) % 1, 0.02, ("#B8A6D8", "#F4EEDC", "#6E5A90"), aspect=2)
    dress_t.finish()
    tags = of.dress(cb, dress_t, dress_t, None, upper=1.0, lower=1.0, pelvis=(seat := of.cloth(cb, 0.6, 0.3, "#8E7AB0", seed=154)), thigh=seat)
    hem = 0.08
    sk_t = cb.tile_for(0.9, 0.7)
    tx.fabric(sk_t, "#8E7AB0", grain=6, scale=2, seed=155)
    for k in range(60):
        tx.flower(sk_t, (k * 0.137) % 1, 0.1 + (k * 0.311) % 0.9, 0.018, ("#B8A6D8", "#F4EEDC", "#6E5A90"), aspect=0.9 / 0.7)
    sk_t.rect(0, 0, 1, 0.05, hex_rgb("#5A4A78"), 140)
    sk_t.finish()
    skirt = gm.skirt(cb.body_bvh, hz + 0.05, hem, "Dress", hem_r=0.22, folds=12, fold_depth=0.012, n=64, rows=14, tile=sk_t, ry=1.0, offset=0.012, turns=2)
    cb.add(skirt, ("fn", of.long_weights(cb, hz + 0.05, hem, follow=0.8)))
    # long dove-grey cardigan, open, knit, with patch pockets
    cg = cb.tile_for(0.85, 0.5)
    tx.knit(cg, "#A8A6AE", rib=60)
    cg.finish()
    card = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag in ("torso",) and c.z > hz - 0.02, "Cardigan", offset=0.012, thickness=0.005,
                    open_front=0.05, tile=cg, axis=((0, 0, hz - 0.02), (0, 0, nz + 0.02)))
    cb.add(card, ("tagfn", lambda co: "torso"))
    knee = body.knee_j(1).z - 0.02
    ct = cb.tile_for(0.9, 0.45)
    tx.knit(ct, "#A8A6AE", rib=60)
    ct.rect(0, 0, 1, 0.06, hex_rgb("#8E8C94"), 150)
    ct.finish()
    tail = gm.skirt(bvh_of(skirt), hz - 0.01, knee, "CardiganSkirt", hem_r=0.175, folds=10, fold_depth=0.008, n=56, rows=12, tile=ct, ry=1.0, offset=0.01, open_front=0.13)
    cb.add(tail, ("fn", of.long_weights(cb, hz + 0.05, knee, follow=0.6)))
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.8, ct, "Cuff" + x, width=0.045, thick=0.012, tag="farm" + x)
    # lace collar and the locket
    lace = A.alloc(256, 48, rough=0.8)
    tx.lace_net(lace, "#F8F2E6", "#E0D6C4", n=18, aspect=256 / 48)
    tx.band_scallop(lace, 0.1, 0.2, "#FFFFFF", n=20)
    lace.finish()
    cb.add(gm.drape(cb.body_bvh, nz + 0.005, "LaceCollar", front_open=0.05, length=0.05, flare=0.04, folds=14, fold_depth=0.003, n=48, rows=4, tile=lace, offset=0.016, back_drop=0.0),
           ("tagfn", lambda co: "torso"))
    chain = A.alloc(64, 8, rough=0.3, metal=1.0)
    chain.rect(0, 0, 1, 1, hex_rgb(GOLD))
    chain.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, -0.01, nz - 0.005), (0, 0.35, 1), "LocketChain", width=0.004, thick=0.003, offset=0.02, tile=chain, droop=0.09, n=36),
           ("fn", lambda co: {"chest": 0.9, "neck": 0.1}))
    lk = of.front_point(cb, 0, nz - 0.1, 0.026)
    mb = ins.MB()
    mb.sphere(lk, 1.0, sw["metal"], segs=12, scale=(0.017, 0.007, 0.022))
    cb.add(mb.obj("Locket"), "chest")
    cb.build_hands()
    _shoes(cb, "#2A2028", sole="#1A141A", seed=156)

    # silver hair drawn into a tight high bun, a pencil through it
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.32, temple=0.15, ear=0.06, back=-0.28)
    hb.volume(mask, thick=0.026, top_boost=0.1, back_boost=0.05, step=2)
    hb.lobe((0, 0.3, 0.42), (0.16, 0.14, 0.13))
    ring = [(0.13 * math.cos(a), 0.3 + 0.13 * math.sin(a), 0.47) for a in [k * math.pi / 6 for k in range(13)]]
    hr.braid(hb, ring, 0.06, lobes=14, centre=body.hc + Vector((0, 0.3 * H, 0.3 * H)))
    vol = hb.build_volume(faces=2200)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    for s in (1, -1):
        for k in range(4):
            hb.clump([(s * (0.03 + k * 0.08), -0.33, 0.44 - k * 0.07), (s * (0.2 + k * 0.06), -0.14, 0.46 - k * 0.08), (s * (0.3 + k * 0.03), 0.14, 0.38 - k * 0.07), (s * 0.08, 0.3, 0.42)],
                     0.09, thick_ratio=0.3, root=0.9, belly=0.5, tip=0.3)
    cb.add(hb.build_clumps(hair), "head")
    mb = ins.MB()
    bc = body.hc + Vector((0, 0.3 * H, 0.47 * H))
    mb.cylinder(bc + Vector((-0.07, -0.01, 0.03)), bc + Vector((0.08, 0.01, -0.02)), 0.004, 0.004, 6, A.patch("#E2B24A", rough=0.5))
    mb.cylinder(bc + Vector((0.08, 0.01, -0.02)), bc + Vector((0.09, 0.012, -0.023)), 0.004, 0.001, 6, sw["dark"])
    cb.add(mb.obj("Pencil"), "head")
    # pearl studs, half-moon reading glasses low on the nose
    mb = ins.MB()
    for sgn in (1, -1):
        mb.sphere(body.hc + Vector((sgn * 0.42 * H, -0.02 * H, -0.17 * H)), 0.007, sw["pearl"], segs=8)
    cb.add(mb.obj("Pearls"), "head")
    f = face
    specs_c = body.hc + Vector((0, (f.eye_y - f.eye_r) * H - 0.03, (f.eye_z - 0.07) * H))
    cb.add(ins.spectacles(sw, specs_c, f.eye_x * H, f.eye_r * H * 0.95), "head")
    return cb, standard_clips(p)


# ===========================================================================
# Background Remembered: a stout drummer and a dancer
# ===========================================================================


def spirit_stout():
    body = an.Body(
        1.66, 0.28, leg=0.42, shoulder=0.17, hip=0.085, arm=0.4, neck=0.018,
        chest=(0.165, 0.12, 0.13), waist=(0.155, 0.125), pelvis=(0.15, 0.115), belly=0.7,
        r_uarm=(0.048, 0.042), r_farm=(0.04, 0.032), r_thigh=(0.07, 0.056), r_shin=(0.046, 0.036), r_neck=0.05, hand=0.16, foot=0.15,
    )
    face = an.Face(
        face=(0.32, 0.31, 0.34), cheek_r=0.12, cheek_pos=(0.18, -0.25, -0.15), jaw=(0.23, 0.18, 0.12), iris="#2E1C10", eye_r=0.082,
        lid_open=-30, lid_low=42, eye_tilt=-1, brow_col="#1A100C", brow_w=0.05, brow_arch=0.03, brow_tilt=4, nose="broad", nose_size=1.15,
        mouth_w=0.125, smile=0.16, lip_col="#94574A", ears=1.15,
    )
    p = am.Persona(energy=1.15, tempo=1.0, stride=0.9, bounce=0.9, sway=1.2, arm_swing=1.0, elbow_bend=20, spread=14,
                   idle="hands_hips", talk="big", gait="waddle", tilt=3)
    cb = CharacterBuild("spirit_stout", body, face, p, atlas=2048, density=560)
    skin = "#7E5038"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FFB060", paint="#FFF2E0", inner=0.09)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#1A100C", light="#5A3A2A", seed=161)

    def motifs(fp, t):
        fp.eye_ring(t, n=8, r=1.65, length=0.05, width=0.024)
        fp.blossom(t, 0, 0.28, 0.06, petals=6)
        for s in (1, -1):
            fp.dot(t, s * 0.24, -0.16, 0.016)

    _head(cb, skin, "#A85A48", motifs, hair.uv(0.5, 0.3), seed=162, age=0.3)
    cb.build_body(faces=3200)

    shirt = of.cloth(cb, 1.0, 0.45, "#F4EEE2", seed=163)
    shirt.finish()
    tr = of.cloth(cb, 0.44, 0.9, "#2A2E3E", seed=164)
    tr.finish()
    tags = of.dress(cb, shirt, shirt, tr, upper=1.0, lower=0.5)
    vt = cb.tile_for(1.0, 0.42)
    tx.fabric(vt, "#B0352E", grain=6, scale=2, seed=165)
    for uc in (0.5, 0.0, 1.0):
        tx.band_diamonds(vt, 0.5, 0.2, [GOLD, CREAM, TEAL], n=4, aspect=2.4)
    tx.band_steps(vt, 0.05, 0.06, GOLD, n=20)
    vt.finish()
    vest = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag == "torso" and c.z > hz + 0.02, "Vest", offset=0.01, thickness=0.004, open_front=0.06, tile=vt,
                    axis=((0, 0, hz + 0.02), (0, 0, nz + 0.02)))
    cb.add(vest, ("tagfn", lambda co: "torso"))
    sash = A.alloc(256, 48, rough=0.8)
    tx.fabric(sash, TEAL, grain=5, scale=1, seed=166)
    tx.band_zigzag(sash, 0.5, 0.5, GOLD, n=20)
    sash.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.02), (0, 0, 1), "Sash", width=0.07, thick=0.01, offset=0.014, tile=sash, n=44), ("tagfn", lambda co: "pelvis"))
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.5, shirt, "Roll" + x, width=0.035, thick=0.01, tag="farm" + x)
    cb.build_hands()
    _shoes(cb, "#3A2418", kind="boot", sole="#1A100A", seed=167)
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.3, temple=0.12, ear=0.02, back=-0.3)
    hb.volume(mask, thick=0.03, top_boost=0.0, back_boost=0.1, step=2)
    vol = hb.build_volume(faces=1300)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    of.moustache(cb, "chevron", hair)
    st = A.alloc(256, 256, rough=0.85)
    straw(st, "#2A2A30", band=[(0.0, 0.2, "#B0352E"), (0.08, 0.12, GOLD)])
    sb = A.alloc(384, 128, rough=0.85)
    straw(sb, "#2A2A30")
    of.hat_brim(cb, "Hat", 0.48, 0.2, 0.92, st, sb, z=0.3, y=0.02, dent=0.0, upturn=0.0, tilt=(-4, 6), taper=0.05)
    play = of.rig_drum(cb, sw, shell="#B0352E", rope=GOLD, name="Prop_DrumPlay")  # only while drumming: the model doubles as clerks and vendors
    return cb, standard_clips(p, play=play)


def spirit_dancer():
    body = an.Body(
        1.6, 0.28, leg=0.48, shoulder=0.13, hip=0.07, arm=0.42, neck=0.04,
        chest=(0.108, 0.08, 0.11), waist=(0.085, 0.066), pelvis=(0.115, 0.084), bust=0.25, feminine=True,
        r_uarm=(0.027, 0.023), r_farm=(0.022, 0.018), r_thigh=(0.052, 0.04), r_shin=(0.035, 0.026), r_neck=0.028, hand=0.16, foot=0.15,
    )
    face = an.Face(
        face=(0.28, 0.3, 0.35), jaw=(0.17, 0.15, 0.11), chin_r=0.046, chin_z=-0.4, iris="#2A1A10", eye_r=0.092, eye_tilt=10, lid_open=-30, lid_low=47,
        brow_col="#140C0A", brow_w=0.034, brow_arch=0.07, brow_tilt=-4, nose="snub", nose_size=0.88, mouth_w=0.104, smile=0.12, lip_col="#B0305A",
    )
    p = am.Persona(energy=1.3, tempo=1.2, chin_up=6, stride=1.05, bounce=1.0, sway=1.6, arm_swing=1.1, elbow_bend=12, spread=8,
                   idle="hands_hips", talk="big", gait="glide", feminine=True, tilt=6)
    cb = CharacterBuild("spirit_dancer", body, face, p, atlas=2048, density=680)
    skin = "#8A5A3E"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FF7AD0", paint="#FFE8F6", inner=0.1)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#140C0A", light="#4A2A3A", seed=171)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):
            fp.blossom(t, s * (f.eye_x + 0.02), f.eye_z + 0.16, 0.045, petals=5)
            fp.dots_arc(t, s * 0.2, -0.16, 0.05, 0.05, 0, 2 * math.pi, 7, 0.006)
        fp.petal(t, 0, -0.35, -math.pi / 2, 0.06, 0.024)

    _head(cb, skin, "#C05070", motifs, hair.uv(0.5, 0.3), seed=172)
    cb.build_body(faces=3000)

    bod = cb.tile_for(0.75, 0.36)
    tx.fabric(bod, "#F4EEE2", grain=5, scale=2, seed=173)
    for uc in (0.5, 0.0, 1.0):
        tx.band_zigzag(bod, 0.85, 0.06, ROSE, n=6)
        tx.band_dots(bod, 0.78, 0.01, TEAL, n=16, aspect=2)
    bod.finish()
    seat = of.cloth(cb, 0.6, 0.3, "#D9467A", seed=174)
    seat.finish()
    tags = of.dress(cb, bod, bod, None, upper=0.3, lower=0.0, pelvis=seat, thigh=seat)
    # full circle skirt in ribbons of colour, lifted by the dance
    sk_t = cb.tile_for(1.2, 0.6)
    tx.fabric(sk_t, "#D9467A", grain=6, scale=2, seed=175)
    cols = [MARIG, TEAL, "#FFD24A", PLUM, LEAF]
    for k in range(5):
        v = 0.06 + k * 0.08
        sk_t.rect(0, v, 1, v + 0.035, hex_rgb(cols[k]), 150)
    tx.vine(sk_t, 0.62, 0.06, "#FFD24A", LEAF, n_waves=10, leaf_size=0.05, aspect=2, flowers=[(MARIG, "#8A3B12", "#FFD24A"), (CREAM, ROSE, TEAL)], fsize=0.07)
    sk_t.finish()
    hem = 0.16
    skirt = gm.skirt(cb.body_bvh, hz + 0.05, hem, "Skirt", hem_r=0.42, folds=18, fold_depth=0.03, n=80, rows=14, tile=sk_t, ry=1.0, offset=0.012, ruffle=0.006, turns=2)
    cb.add(skirt, ("fn", of.long_weights(cb, hz + 0.05, hem, follow=0.85)))
    rb = A.alloc(256, 48, rough=0.85)
    tx.fabric(rb, "#1E6A6A", grain=4, scale=1, seed=176)
    rb.finish()
    cb.add(gm.drape(cb.body_bvh, nz - 0.02, "Shawl", front_open=0.45, length=0.12, flare=0.06, folds=8, fold_depth=0.006, n=40, rows=6, tile=rb, offset=0.016, back_drop=0.08),
           ("tagfn", lambda co: "torso"))
    cb.build_hands()
    _shoes(cb, "#2A1418", accent=GOLD, sole="#1A0A0E", seed=177)
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.32, temple=0.15, ear=0.06, back=-0.28)
    hb.volume(mask, thick=0.03, top_boost=0.1, back_boost=0.1, step=2)
    hb.lobe((0, 0.42, 0.0), (0.18, 0.12, 0.15))
    for s in (1, -1):  # coiled side buns
        hb.lobe((s * 0.34, 0.2, 0.12), (0.12, 0.12, 0.12))
    vol = hb.build_volume(faces=2200)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair)
    cb.add(vol, "head")
    pet, ctr = marigold_tiles(A)
    pink = _blossom_tile(A, "#F27AA8", "#D9467A")
    for k, (pos, nrm) in enumerate([((0.36, 0.06, 0.24), (1, -0.3, 0.6)), ((-0.36, 0.06, 0.24), (-1, -0.3, 0.6)), ((0.0, 0.5, 0.1), (0, 1, 0.4))]):
        cb.add(gm.blossom(body.hc + Vector(pos) * H, nrm, 0.04, pet if k < 2 else pink, ctr, "marigold" if k < 2 else "daisy", "HairFlower%d" % k), "head")
    rib = A.alloc(64, 16, rough=0.5)
    rib.rect(0, 0, 1, 1, hex_rgb(TEAL))
    rib.finish()
    for s in (1, -1):
        mb = ins.MB()
        c = body.hc + Vector((s * 0.36 * H, 0.22 * H, 0.0))
        for k, dz in enumerate((0.0, 0.01)):
            mb.box(c + Vector((s * 0.004 * k, 0.01 * k, -0.07 - dz)), (0.004, 0.012, 0.13), rib.uv(0.5, 0.5))
        cb.add(mb.obj("HairRibbon", smooth=False), "head")
    _hoops(cb, sw, r=0.02, z=-0.21)
    return cb, standard_clips(p, play=lambda sk: am.dance(p, sk))


DESIGNS4 = {"rosalba": rosalba, "severo": severo, "celestina": celestina, "amalia": amalia, "spirit_stout": spirit_stout, "spirit_dancer": spirit_dancer}
