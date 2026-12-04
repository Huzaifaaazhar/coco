"""
Extras with their own designs, so festival crowds and bands are never
re-coloured copies of the named cast.

    spirit_brass   Remembered: lanky young trumpeter in a straw boater
    spirit_elder   Remembered: hunched old accordionist in a striped poncho
    pilar          living: Nico's neighbour, headscarf over curlers, polka dots
    band_trumpet   living: street-band trumpeter, neckerchief, curly hair
    band_drum      living: street-band drummer, embroidered tunic, ponytail
    street_dancer  living: dancer with ribboned braids and a ruffled skirt
"""

from __future__ import annotations

import math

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
from .cast4 import _blossom_tile
from .character import CharacterBuild, standard_clips
from .designs import paint_skin, std_swatches
from .kit import bvh_of, hex_rgb

D = math.radians


def _living_head(cb, skin, blush, hair_uv, seed, **kw):
    cb.build_head(lambda t: paint_skin(cb, t, skin, blush, seed=seed, **kw), hair_uv=hair_uv)


def _simple_hair(cb, tile, front=0.3, temple=0.12, ear=0.02, back=-0.3, thick=0.03, top=0.0, backb=0.1, faces=1500):
    b = cb.b
    hb = hr.HairBuilder(b, cb.head)
    hb.volume(hr.hairline_mask(b, front=front, temple=temple, ear=ear, back=back), thick=thick, top_boost=top, back_boost=backb, step=2)
    return hb


def _finish_volume(cb, hb, tile, faces=1500):
    vol = hb.build_volume(faces=faces)
    hr.uv_hair_volume(vol, cb.b.hc + Vector((0, 0, 0.1 * cb.b.head)), tile)
    cb.add(vol, "head")
    return vol


# ===========================================================================


def spirit_brass():
    body = an.Body(
        1.82, 0.27, leg=0.49, shoulder=0.15, hip=0.072, arm=0.42, neck=0.05,
        chest=(0.12, 0.085, 0.12), waist=(0.095, 0.072), pelvis=(0.105, 0.078),
        r_uarm=(0.029, 0.024), r_farm=(0.025, 0.02), r_thigh=(0.05, 0.04), r_shin=(0.034, 0.026), r_neck=0.032, hand=0.17, foot=0.16,
    )
    face = an.Face(
        face=(0.28, 0.3, 0.38), jaw=(0.17, 0.15, 0.13), chin_z=-0.42, iris="#2A1A10", eye_r=0.088, lid_open=-32, lid_low=44, eye_tilt=4,
        brow_col="#140C0A", brow_w=0.036, brow_arch=0.06, brow_tilt=-2, nose="long", nose_size=1.0, mouth_w=0.11, smile=0.12, ears=1.25, ear_out=0.5,
        lip_col="#9A5A50",
    )
    p = am.Persona(energy=1.2, tempo=1.15, stride=1.15, bounce=1.2, sway=0.7, arm_swing=1.2, elbow_bend=14, idle="fidget", talk="big", gait="skip", tilt=4)
    cb = CharacterBuild("spirit_brass", body, face, p, atlas=2048, density=560)
    skin = "#8E5E40"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#B6FF7A", paint="#F2FFE6", inner=0.09)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#140C0A", light="#4A3A2A", seed=181)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):
            fp.petal(t, s * (f.eye_x + 0.1), f.eye_z, 0 if s > 0 else math.pi, 0.08, 0.026)
            fp.petal(t, s * (f.eye_x + 0.08), f.eye_z + 0.06, 0.6 if s > 0 else math.pi - 0.6, 0.06, 0.02)
            fp.petal(t, s * (f.eye_x + 0.08), f.eye_z - 0.06, -0.6 if s > 0 else math.pi + 0.6, 0.06, 0.02)
        fp.dots_arc(t, 0, 0.22, 0.14, 0.06, 0.3, math.pi - 0.3, 7, 0.007)

    _head(cb, skin, "#B0604E", motifs, hair.uv(0.5, 0.3), seed=182)
    cb.build_body(faces=3000)
    shirt = of.cloth(cb, 0.75, 0.42, "#7AB0D8", seed=183)
    for k in range(8):  # pleats down the front and back
        for uc in (0.5, 0.0, 1.0):
            u = uc - 0.12 + k * 0.035
            if 0 <= u <= 1:
                shirt.line([(u, 0), (u, 1)], hex_rgb("#5A90B8"), 1.6, 160)
    shirt.finish()
    legs = of.cloth(cb, 0.32, 0.9, "#E8DCC4", seed=184)
    legs.finish()
    tags = of.dress(cb, shirt, shirt, legs, upper=0.6, lower=0.0)
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.shoulder_j(s), body.elbow_j(s), 0.6, shirt, "Sleeve" + x, width=0.025, thick=0.006, tag="uarm" + x)
    br = A.alloc(128, 16, rough=0.6)
    br.rect(0, 0, 1, 1, hex_rgb("#8E2442"))
    br.finish()
    for s in (1, -1):
        cb.add(gm.ribbon_on_surface(cb.body_bvh, [(s * 0.065, -0.2, hz + 0.02), (s * 0.07, -0.2, cz), (s * 0.075, 0, nz + 0.005), (s * 0.05, 0.2, cz), (s * 0.04, 0.2, hz + 0.02)],
                                    "Brace", width=0.018, thick=0.004, offset=0.008, tile=br, centre=(0, 0.0, 0)), ("tagfn", lambda co: "torso"))
    cb.build_hands()
    _shoes(cb, "#6A3A22", accent=CREAM, sole="#EFE6D6", seed=185)
    hb = _simple_hair(cb, hair, front=0.3, thick=0.04, top=0.15)
    _finish_volume(cb, hb, hair)
    st = A.alloc(256, 256, rough=0.85)
    straw(st, "#E2C680", band=[(0.0, 0.3, "#1E2A4A"), (0.1, 0.18, "#B6FF7A")])
    sb = A.alloc(384, 128, rough=0.85)
    straw(sb, "#E2C680")
    of.hat_brim(cb, "Boater", 0.46, 0.18, 0.8, st, sb, z=0.36, y=0.02, taper=0.0, tilt=(-10, -8), thick=0.008)
    play = of.rig_trumpet(cb, sw, scale=1.0, rest_side=-1)
    return cb, standard_clips(p, play=play)


def spirit_elder():
    body = an.Body(
        1.56, 0.28, leg=0.43, shoulder=0.15, hip=0.075, arm=0.41, neck=0.02,
        chest=(0.13, 0.1, 0.12), waist=(0.115, 0.09), pelvis=(0.115, 0.088),
        r_uarm=(0.033, 0.028), r_farm=(0.027, 0.022), r_thigh=(0.052, 0.042), r_shin=(0.035, 0.027), r_neck=0.036, hand=0.17, foot=0.15,
    )
    face = an.Face(
        face=(0.3, 0.3, 0.36), cheek_r=0.09, jaw=(0.19, 0.16, 0.12), iris="#3A2A1A", eye_r=0.074, lid_open=-18, lid_low=40, eye_tilt=-8,
        brow_col="#E8E2DA", brow_w=0.05, brow_arch=0.04, brow_tilt=16, nose="hook", nose_size=1.2, mouth_w=0.11, smile=0.1, ears=1.3, lip_col="#8A5A50",
    )
    p = am.Persona(energy=0.7, tempo=0.75, slouch=16, head_fwd=8, stride=0.7, bounce=0.4, sway=0.8, arm_swing=0.5, elbow_bend=24, spread=8,
                   idle="hands_back", talk="gentle", gait="shuffle", lean_walk=9, tilt=5)
    cb = CharacterBuild("spirit_elder", body, face, p, atlas=2048, density=560)
    skin = "#7A5038"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FFD27A", paint="#FFF4DC", inner=0.09)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#D8D2CA", light="#FFFFFF", dark="#9A948C", seed=191)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):
            fp.dots_arc(t, s * f.eye_x, f.eye_z, 0.12, 0.11, 0.3, 2.8, 6, 0.008)
        fp.blossom(t, 0, 0.26, 0.055, petals=5)
        fp.stroke(t, [(-0.14, 0.18), (0, 0.2), (0.14, 0.18)], 2.2)

    _head(cb, skin, "#A0584A", motifs, hair.uv(0.5, 0.3), seed=192, age=1.0)
    cb.build_body(faces=3000)
    shirt = of.cloth(cb, 0.8, 0.42, "#EDE4D0", seed=193)
    shirt.finish()
    legs = of.cloth(cb, 0.34, 0.9, "#4A3A2E", seed=194)
    legs.finish()
    tags = of.dress(cb, shirt, shirt, legs, upper=1.0, lower=1.0)
    po = cb.tile_for(1.0, 0.4, rough=0.9)
    tx.fabric(po, "#5A2E1E", grain=6, scale=2, seed=195)
    cols = [MARIG, CREAM, "#2E6A8A", WINE, "#F2D16B"]
    for k in range(14):
        v = 0.12 + k * 0.06
        po.rect(0, v, 1, v + 0.02, hex_rgb(cols[k % 5]), 140)
    tx.band_diamonds(po, 0.5, 0.06, [MARIG, CREAM], n=14, aspect=2.5)
    for k in range(240):
        po.line([(k / 240, 0.0), (k / 240, 0.08)], hex_rgb(cols[k % 5]), 0.9, 150)
    po.finish()
    cb.add(gm.drape(cb.body_bvh, nz + 0.0, "Poncho", front_open=0.0, length=0.3, flare=0.035, folds=12, fold_depth=0.01, n=64, rows=14, tile=po, offset=0.014, back_drop=0.06),
           ("tagfn", lambda co: "torso"))
    cb.build_hands()
    _shoes(cb, "#3A2418", sole="#1A100A", seed=196)
    hb = _simple_hair(cb, hair, front=0.2, temple=0.08, back=-0.3, thick=0.03)
    _finish_volume(cb, hb, hair)
    of.moustache(cb, "walrus", hair)
    of.beard(cb, "goatee", hair)
    cap = A.alloc(256, 64, rough=0.85)
    tx.fabric(cap, "#3A3A44", grain=5, scale=1, seed=197)
    cap.finish()
    of.peaked_cap(cb, cap, cap.uv(0.5, 0.5), A.patch("#2A2A30", rough=0.7), z=0.26, r=0.45, top_r=0.55, tilt=(-14, 0), name="Cap")
    play = of.rig_accordion(cb, sw, scale=0.9, body="#2E6A8A", trim=CREAM, bellows=WINE, on_back=False)
    return cb, standard_clips(p, play=play)


# ===========================================================================
# the living street
# ===========================================================================


def pilar():
    body = an.Body(
        1.58, 0.29, leg=0.43, shoulder=0.15, hip=0.082, arm=0.4, neck=0.025,
        chest=(0.14, 0.105, 0.12), waist=(0.13, 0.1), pelvis=(0.155, 0.115), belly=0.3, bust=0.55, feminine=True,
        r_uarm=(0.04, 0.034), r_farm=(0.03, 0.025), r_thigh=(0.066, 0.052), r_shin=(0.042, 0.032), r_neck=0.038, hand=0.15, foot=0.14,
    )
    face = an.Face(
        face=(0.31, 0.3, 0.35), cheek_r=0.11, jaw=(0.2, 0.17, 0.12), iris="#3A2010", eye_r=0.086, lid_open=-28, lid_low=44, eye_tilt=0,
        brow_col="#2A1A12", brow_w=0.034, brow_arch=0.08, brow_tilt=-4, nose="broad", nose_size=1.0, mouth_w=0.12, smile=0.06, lip_col="#B04A4A",
    )
    p = am.Persona(energy=1.1, tempo=1.0, stride=0.9, bounce=0.8, sway=1.2, arm_swing=0.9, elbow_bend=18, spread=10, idle="hands_hips", talk="big", gait="normal", feminine=True, tilt=-4)
    cb = CharacterBuild("pilar", body, face, p, atlas=2048, density=600)
    skin = "#B07A54"
    cb.skin_col = skin
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#2A1A12", light="#6A4A3A", seed=201)
    _living_head(cb, skin, "#C46A5A", hair.uv(0.5, 0.3), 202, lid_shadow=0.2, age=0.35)
    cb.build_body(faces=3200)
    dot = cb.tile_for(0.95, 0.42)
    tx.fabric(dot, "#2E5A9A", grain=5, scale=2, seed=203)
    for j in range(10):
        tx.band_dots(dot, 0.05 + j * 0.1, 0.012, CREAM, n=26, aspect=0.95 / 0.42)
    dot.finish()
    tags = of.dress(cb, dot, dot, None, upper=0.5, lower=0.0, pelvis=(seat := of.cloth(cb, 0.6, 0.3, "#2E5A9A", seed=204)), thigh=seat)
    sk = cb.tile_for(1.0, 0.5)
    tx.fabric(sk, "#2E5A9A", grain=5, scale=2, seed=205)
    for j in range(14):
        tx.band_dots(sk, 0.04 + j * 0.07, 0.01, CREAM, n=34, aspect=2)
    sk.finish()
    hem = body.knee_j(1).z - 0.12
    skirt = gm.skirt(cb.body_bvh, hz + 0.06, hem, "Skirt", hem_r=0.22, folds=12, fold_depth=0.012, n=64, rows=12, tile=sk, ry=1.0, offset=0.012, turns=2)
    cb.add(skirt, ("fn", of.long_weights(cb, hz + 0.06, hem, follow=0.7)))
    ap = cb.tile_for(0.36, 0.45, rough=0.85)
    tx.fabric(ap, "#F2E6D0", grain=5, scale=2, seed=206)
    tx.band_scallop(ap, 0.04, 0.05, ROSE, n=8, down=False)
    tx.flower(ap, 0.5, 0.6, 0.12, (ROSE, "#FFD24A", CREAM), aspect=0.8)
    ap.finish()
    apron = gm.panel(bvh_of(skirt), "Apron", hz + 0.06, hem + 0.06, 0.15, tile=ap, offset=0.008, flare=0.2, n=12, rows=10)
    cb.add(apron, ("fn", of.long_weights(cb, hz + 0.06, hem, follow=0.6)))
    cb.build_hands()
    _shoes(cb, "#7A1E2C", sole="#3A1A12", seed=207)
    hb = _simple_hair(cb, hair, front=0.3, temple=0.14, ear=0.06, back=-0.3, thick=0.03)
    vol = _finish_volume(cb, hb, hair)
    sc = A.alloc(256, 64, rough=0.8)
    tx.fabric(sc, MARIG, grain=5, scale=1, seed=208)
    tx.band_dots(sc, 0.5, 0.1, "#B0352E", n=18, aspect=4)
    sc.finish()
    hv = bvh_of(vol)
    cb.add(gm.hug_ring(hv, body.hc + Vector((0, 0.04 * H, 0.3 * H)), Vector((0, 0.35, 1)), "Headscarf", width=0.1, thick=0.01, offset=0.012, tile=sc, n=40, bulge=1.0, outside=True), "head")
    mb = ins.MB()
    for k in range(4):  # curlers peeking out in front
        x = -0.12 + k * 0.08
        c = body.hc + Vector((x * H, -0.36 * H, 0.38 * H))
        mb.cylinder(c + Vector((-0.02, 0, 0)), c + Vector((0.02, 0, 0)), 0.014, 0.014, 10, A.patch(("#F27AA8", "#7AB0D8")[k % 2], rough=0.5))
    cb.add(mb.obj("Curlers"), "head")
    knot = body.hc + Vector((0, -0.42 * H, 0.52 * H))
    cb.add(gm.stud(knot, (0, -0.6, 1), 0.028, sc, "ScarfKnot", flat=0.6), "head")
    _hoops(cb, sw, r=0.018)
    return cb, standard_clips(p)


def band_trumpet():
    body = an.Body(
        1.74, 0.28, leg=0.47, shoulder=0.16, hip=0.075, arm=0.41, neck=0.036,
        chest=(0.13, 0.095, 0.12), waist=(0.105, 0.08), pelvis=(0.11, 0.082),
        r_uarm=(0.036, 0.03), r_farm=(0.03, 0.024), r_thigh=(0.056, 0.044), r_shin=(0.038, 0.029), r_neck=0.038, hand=0.16, foot=0.16,
    )
    face = an.Face(
        face=(0.3, 0.3, 0.36), jaw=(0.2, 0.17, 0.13), jaw_corners=0.4, iris="#3A2010", eye_r=0.088, lid_open=-30, lid_low=45, eye_tilt=3,
        brow_col="#140C0A", brow_w=0.044, brow_arch=0.03, brow_tilt=2, nose="button", nose_size=1.05, mouth_w=0.115, smile=0.12, lip_col="#9A5048",
    )
    p = am.Persona(energy=1.15, tempo=1.1, stride=1.05, bounce=1.0, sway=0.8, arm_swing=1.0, idle="plain", talk="big", gait="normal", tilt=3, chin_up=3)
    cb = CharacterBuild("band_trumpet", body, face, p, atlas=2048, density=580)
    skin = "#6E4630"
    cb.skin_col = skin
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#140C0A", light="#4A3020", seed=211, streaks=140)
    _living_head(cb, skin, "#9A5048", hair.uv(0.5, 0.3), 212, freckles=0)
    cb.build_body(faces=3000)
    shirt = of.cloth(cb, 0.8, 0.42, "#2E8A8A", seed=213)
    for k in range(24):  # plaid
        shirt.rect(k / 24, 0, k / 24 + 0.012, 1, hex_rgb("#F2D16B" if k % 3 == 0 else "#1E6A6A"), 150)
        shirt.rect(0, k / 24, 1, k / 24 + 0.012, hex_rgb("#F2D16B" if k % 3 == 0 else "#1E6A6A"), 150)
    shirt.finish()
    legs = of.cloth(cb, 0.34, 0.9, "#2A3A5A", seed=214)
    legs.finish()
    tags = of.dress(cb, shirt, shirt, legs, upper=1.0, lower=0.5)
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.5, shirt, "Roll" + x, width=0.035, thick=0.009, tag="farm" + x)
    nk = A.alloc(128, 48, rough=0.8)
    tx.fabric(nk, "#B0352E", grain=4, scale=1, seed=215)
    tx.band_dots(nk, 0.5, 0.08, CREAM, n=10, aspect=2.6)
    nk.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0.0, nz + 0.012), (0, 0.35, 1), "Neckerchief", width=0.024, thick=0.012, offset=0.008, tile=nk, n=36, droop=0.02, bulge=1.0),
           ("fn", lambda co: {"chest": 0.7, "neck": 0.3}))
    knot = of.front_point(cb, 0, nz - 0.03, 0.012)
    mb = ins.MB()  # the knot and the two loose ends
    mb.sphere(knot, 1.0, nk.uv(0.3, 0.5), segs=10, scale=(0.02, 0.014, 0.018))
    for sg in (1, -1):
        mb.sphere(knot + Vector((sg * 0.016, -0.004, -0.04)), 1.0, nk.uv(0.6, 0.5), segs=10, scale=(0.016, 0.006, 0.04))
    cb.add(mb.obj("NeckerchiefKnot"), "chest")
    sash = A.alloc(256, 48, rough=0.8)
    tx.fabric(sash, "#2E6A3A", grain=5, scale=1, seed=216)
    tx.band_zigzag(sash, 0.5, 0.5, MARIG, n=20)
    sash.finish()
    cb.add(gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.03), (0, 0, 1), "Sash", width=0.05, thick=0.008, offset=0.012, tile=sash, n=40), ("tagfn", lambda co: "pelvis"))
    cb.build_hands()
    _shoes(cb, "#2A1A12", sole="#EFE6D6", seed=217)
    hb = _simple_hair(cb, hair, front=0.32, thick=0.04, top=0.2)
    import random

    rr = random.Random(218)
    for k in range(30):  # loose curls on top
        a = rr.random() * 2 * math.pi
        rad = 0.25 * rr.random()
        hb.lobe((math.cos(a) * rad, -0.05 + math.sin(a) * rad, 0.5 + 0.06 * rr.random()), (0.09, 0.09, 0.08))
    _finish_volume(cb, hb, hair, faces=2200)
    play = of.rig_trumpet(cb, sw, scale=1.0, rest_side=-1)
    return cb, standard_clips(p, play=play)


def band_drum():
    body = an.Body(
        1.6, 0.285, leg=0.44, shoulder=0.155, hip=0.08, arm=0.4, neck=0.028,
        chest=(0.13, 0.095, 0.115), waist=(0.115, 0.088), pelvis=(0.14, 0.1), bust=0.35, feminine=True,
        r_uarm=(0.037, 0.031), r_farm=(0.03, 0.024), r_thigh=(0.062, 0.049), r_shin=(0.04, 0.031), r_neck=0.034, hand=0.15, foot=0.15,
    )
    face = an.Face(
        face=(0.31, 0.3, 0.34), cheek_r=0.11, cheek_pos=(0.17, -0.26, -0.11), jaw=(0.21, 0.17, 0.11), iris="#2A1A10", eye_r=0.09, lid_open=-30, lid_low=45,
        eye_tilt=5, brow_col="#140C0A", brow_w=0.042, brow_arch=0.04, brow_tilt=-6, nose="broad", nose_size=0.95, mouth_w=0.115, smile=0.14, lip_col="#A04848",
    )
    p = am.Persona(energy=1.2, tempo=1.1, stride=1.0, bounce=1.0, sway=1.1, arm_swing=1.0, spread=10, idle="hands_hips", talk="big", gait="normal", feminine=True, tilt=2)
    cb = CharacterBuild("band_drum", body, face, p, atlas=2048, density=600)
    skin = "#5E3A28"
    cb.skin_col = skin
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#0E0806", light="#3A2A20", seed=221, streaks=140)
    _living_head(cb, skin, "#8E4440", hair.uv(0.5, 0.3), 222)
    cb.build_body(faces=3000)
    tun = cb.tile_for(0.9, 0.42)
    tx.fabric(tun, CREAM, grain=5, scale=2, seed=223)
    for uc in (0.5, 0.0, 1.0):
        tun.rect(uc - 0.16, 0.55, uc + 0.16, 1.0, hex_rgb("#8E2442"), 140)
        for row in range(2):
            for k in range(6):
                tx.flower(tun, uc - 0.125 + k * 0.05, 0.66 + row * 0.16, 0.045, ((MARIG, TEAL, "#FFD24A")[(k + row) % 3], CREAM, "#FFD24A"), aspect=0.9 / 0.42)
    tx.band_steps(tun, 0.04, 0.06, "#8E2442", n=18)
    tun.finish()
    legs = of.cloth(cb, 0.36, 0.9, "#1E1E2A", seed=224)
    legs.finish()
    tags = of.dress(cb, tun, tun, legs, upper=0.45, lower=0.0)
    hemt = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag == "torso" and c.z > hz - 0.02, "Tunic", offset=0.008, thickness=0.004, tile=tun,
                    axis=((0, 0, hz - 0.08), (0, 0, nz + 0.02)), flare=0.14, flare_from=hz + 0.1)
    cb.add(hemt, ("tagfn", lambda co: "torso"))
    cb.build_hands()
    _shoes(cb, "#EFE6D6", accent="#8E2442", sole="#EFE6D6", seed=225)
    hb = _simple_hair(cb, hair, front=0.32, temple=0.16, ear=0.05, back=-0.25, thick=0.03, top=0.05)
    hb.lobe((0, 0.42, 0.25), (0.11, 0.1, 0.1))
    vol = _finish_volume(cb, hb, hair, faces=1800)
    hb.clump([(0, 0.46, 0.26), (0.0, 0.58, 0.05), (0.02, 0.56, -0.3), (0.0, 0.5, -0.55)], 0.16, root=0.7, belly=0.5, tip=0.1, thick_ratio=0.6)
    cb.add(hb.build_clumps(hair), "head")
    tie = A.alloc(64, 16, rough=0.5)
    tie.rect(0, 0, 1, 1, hex_rgb(MARIG))
    tie.finish()
    mb = ins.MB()
    mb.torus(body.hc + Vector((0, 0.47 * H, 0.24 * H)), (0, 0.6, -1), 0.024, 0.008, tie.uv(0.5, 0.5), segs=12, sides=5)
    cb.add(mb.obj("HairTie"), "head")
    _hoops(cb, sw, r=0.02)
    play = of.rig_drum(cb, sw, shell=TEAL, rope=MARIG, scale=0.95)
    strap = A.alloc(128, 16, rough=0.7)
    strap.rect(0, 0, 1, 1, hex_rgb("#8E2442"))
    tx.band_zigzag(strap, 0.5, 0.6, MARIG, n=16, w=1.2)
    strap.finish()
    cb.add(gm.ribbon_on_surface(cb.body_bvh, [(-body.shoulder_j(1).x * 0.6, 0.0, nz + 0.01), (-0.03, -body.chest[1], cz), (0.06, -0.08, hz + 0.08), (0.03, -0.14, hz + 0.06)],
                                "DrumStrap", width=0.03, thick=0.004, offset=0.014, tile=strap, centre=(0, 0.0, 0)), ("tagfn", lambda co: "torso"))
    return cb, standard_clips(p, play=play)


def street_dancer():
    body = an.Body(
        1.56, 0.285, leg=0.48, shoulder=0.13, hip=0.07, arm=0.41, neck=0.038,
        chest=(0.105, 0.078, 0.105), waist=(0.082, 0.064), pelvis=(0.112, 0.082), bust=0.2, feminine=True,
        r_uarm=(0.026, 0.022), r_farm=(0.021, 0.017), r_thigh=(0.05, 0.039), r_shin=(0.034, 0.025), r_neck=0.028, hand=0.16, foot=0.15,
    )
    face = an.Face(
        face=(0.28, 0.3, 0.34), jaw=(0.17, 0.15, 0.1), chin_z=-0.38, iris="#3A2010", iris_size=0.6, eye_r=0.098, eye_tilt=7, lid_open=-36, lid_low=46,
        brow_col="#1A100C", brow_w=0.034, brow_arch=0.06, nose="snub", nose_size=0.85, mouth_w=0.105, smile=0.16, lip_col="#C0405A",
    )
    p = am.Persona(energy=1.35, tempo=1.25, stride=1.05, bounce=1.3, sway=1.6, arm_swing=1.2, spread=8, idle="fidget", talk="big", gait="skip", feminine=True, tilt=7, chin_up=4)
    cb = CharacterBuild("street_dancer", body, face, p, atlas=2048, density=640)
    skin = "#A06A48"
    cb.skin_col = skin
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#2A160E", light="#7A4A2A", seed=231)
    _living_head(cb, skin, "#D06070", hair.uv(0.5, 0.3), 232, freckles=18)
    cb.build_body(faces=2800)
    bl = cb.tile_for(0.72, 0.36)
    tx.fabric(bl, "#FBF4E6", grain=5, scale=2, seed=233)
    for uc in (0.5, 0.0, 1.0):
        tx.vine(bl, 0.86, 0.03, ROSE, LEAF, n_waves=4, leaf_size=0.03, aspect=2, u0=uc - 0.15, u1=uc + 0.15, flowers=[(ROSE, "#FFD24A", CREAM)], fsize=0.05)
    bl.finish()
    tags = of.dress(cb, bl, bl, None, upper=0.35, lower=0.0, pelvis=(seat := of.cloth(cb, 0.6, 0.3, "#F2A21E", seed=234)), thigh=seat)
    for k, (col, trim, z0, z1, hr_) in enumerate((("#F2A21E", "#B0352E", hz + 0.05, 0.36, 0.34), ("#2E8A6A", "#FFD24A", 0.4, 0.24, 0.4))):
        t = cb.tile_for(1.1, 0.4)
        tx.fabric(t, col, grain=6, scale=2, seed=235 + k)
        t.rect(0, 0, 1, 0.1, hex_rgb(trim), 150)
        tx.band_scallop(t, 0.1, 0.05, trim, n=26, down=False)
        t.finish()
        top = hz + 0.05 if k == 0 else 0.42
        sk = gm.skirt(cb.body_bvh, top, z1, "Skirt%d" % k, hem_r=hr_, folds=16, fold_depth=0.025, n=72, rows=10, tile=t, ry=1.0, offset=0.012 + 0.008 * k, ruffle=0.006, turns=2,
                      waist_r=None if k == 0 else 0.27)
        cb.add(sk, ("fn", of.long_weights(cb, hz + 0.05, z1, follow=0.85)))
    cb.build_hands()
    _shoes(cb, "#B0352E", sole="#3A1A12", seed=237)
    hb = _simple_hair(cb, hair, front=0.32, temple=0.15, ear=0.05, back=-0.3, thick=0.03, top=0.08)
    hb.carve((0, -0.3, 0.55), (0.012, 0.25, 0.06))
    for s in (1, -1):
        hr.braid(hb, [(s * 0.36, 0.1, -0.05), (s * 0.4, 0.06, -0.3), (s * 0.36, 0.0, -0.55), (s * 0.3, -0.04, -0.75)], 0.1, lobes=12)
    _finish_volume(cb, hb, hair, faces=2400)
    rib = A.alloc(64, 16, rough=0.5)
    rib.rect(0, 0, 1, 1, hex_rgb(ROSE))
    rib.finish()
    mb = ins.MB()
    for s in (1, -1):
        c = body.hc + Vector((s * 0.3 * H, -0.04 * H, -0.76 * H))
        mb.box(c + Vector((s * 0.008, 0, -0.04)), (0.012, 0.004, 0.08), rib.uv(0.5, 0.5))
        mb.sphere(c, 1.0, rib.uv(0.5, 0.5), segs=8, scale=(0.018, 0.01, 0.012))
    cb.add(mb.obj("Ribbons"), "head")
    pet, ctr = marigold_tiles(A)
    cb.add(gm.blossom(body.hc + Vector((0.3 * H, -0.12 * H, 0.38 * H)), (0.7, -0.5, 0.6), 0.04, pet, ctr, "marigold", "HairFlower"), "head")
    _hoops(cb, sw, r=0.014)
    return cb, standard_clips(p, play=lambda sk: am.dance(p, sk))


def quica():
    """Doña Quica, Remembered market cook: very short, very wide, loops of braid, a striped shawl."""
    body = an.Body(
        1.38, 0.3, leg=0.39, shoulder=0.15, hip=0.085, arm=0.38, neck=0.015,
        chest=(0.155, 0.12, 0.12), waist=(0.15, 0.12), pelvis=(0.17, 0.13), belly=0.6, bust=0.6, feminine=True,
        r_uarm=(0.046, 0.04), r_farm=(0.036, 0.03), r_thigh=(0.07, 0.058), r_shin=(0.045, 0.036), r_neck=0.045, hand=0.15, foot=0.13,
    )
    face = an.Face(
        face=(0.33, 0.3, 0.33), cheek_r=0.125, cheek_pos=(0.18, -0.24, -0.16), jaw=(0.23, 0.18, 0.12), iris="#2E1C10", eye_r=0.078, lid_open=-24,
        lid_low=40, eye_tilt=-4, brow_col="#6A625A", brow_w=0.034, brow_arch=0.05, brow_tilt=8, nose="broad", nose_size=1.1, mouth_w=0.12, smile=0.18,
        lip_col="#9A4A4A", ears=1.1,
    )
    p = am.Persona(energy=1.0, tempo=0.95, slouch=6, stride=0.75, bounce=0.7, sway=1.5, arm_swing=0.8, elbow_bend=22, spread=14,
                   idle="hands_front", talk="big", gait="waddle", feminine=True, tilt=4)
    cb = CharacterBuild("quica", body, face, p, atlas=2048, density=600)
    skin = "#8A5638"
    cb.skin_col = skin
    cb.fp_painter = of.remembered(cb, "#FF9A5A", paint="#FFEEDC", inner=0.09)
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    hair = hair_tile(A, "#4A4440", light="#B0A89E", seed=241)

    def motifs(fp, t):
        f = fp.cb.f
        for s in (1, -1):
            fp.blossom(t, s * 0.22, -0.15, 0.055, petals=6, col="#FFD8B0")
            fp.dots_arc(t, s * f.eye_x, f.eye_z, 0.11, 0.1, 0.4, 2.7, 5, 0.007)
        fp.stroke(t, [(-0.1, 0.27), (0, 0.3), (0.1, 0.27)], 2.4)
        fp.dot(t, 0, -0.33, 0.013)

    _head(cb, skin, "#B85A48", motifs, hair.uv(0.5, 0.3), seed=242, age=0.85)
    cb.build_body(faces=3200)
    bl = of.cloth(cb, 1.0, 0.4, "#F2E6D0", seed=243)
    tx.band_zigzag(bl, 0.9, 0.05, WINE, n=20)
    bl.finish()
    seat = of.cloth(cb, 0.6, 0.3, "#2E4A6A", seed=244)
    seat.finish()
    tags = of.dress(cb, bl, bl, None, upper=0.7, lower=0.0, pelvis=seat, thigh=seat)
    sk = cb.tile_for(1.1, 0.5)
    tx.fabric(sk, "#2E4A6A", grain=6, scale=2, seed=245)
    for k in range(6):
        sk.rect(0, 0.05 + k * 0.05, 1, 0.07 + k * 0.05, hex_rgb((MARIG, CREAM, ROSE)[k % 3]), 140)
    sk.finish()
    hem = 0.06
    skirt = gm.skirt(cb.body_bvh, hz + 0.13, hem, "Skirt", hem_r=0.28, folds=14, fold_depth=0.014, n=64, rows=12, tile=sk, ry=1.0, offset=0.012, turns=2)
    cb.add(skirt, ("fn", of.long_weights(cb, hz + 0.13, hem, follow=0.75)))
    ap = cb.tile_for(0.4, 0.4, rough=0.85)
    tx.fabric(ap, "#F2E6D0", grain=5, scale=2, seed=246)
    tx.band_steps(ap, 0.06, 0.06, "#B0352E", n=8)
    tx.flower(ap, 0.5, 0.55, 0.14, (MARIG, "#8A3B12", "#FFD24A"), aspect=1, kind="marigold")
    ap.finish()
    cb.add(gm.panel(bvh_of(skirt), "Apron", hz + 0.12, hz - 0.3, 0.17, tile=ap, offset=0.008, flare=0.2, n=12, rows=10), ("fn", of.long_weights(cb, hz + 0.12, hz - 0.3, follow=0.6)))
    sh = cb.tile_for(0.95, 0.34, rough=0.9)
    tx.fabric(sh, "#B0352E", grain=6, scale=2, seed=247)
    for k in range(16):
        sh.rect(0, 0.12 + k * 0.05, 1, 0.12 + k * 0.05 + 0.014, hex_rgb((MARIG, "#2E4A6A", CREAM, LEAF)[k % 4]), 140)
    for k in range(220):
        sh.line([(k / 220, 0.0), (k / 220, 0.1)], hex_rgb((MARIG, CREAM)[k % 2]), 0.9, 150)
    sh.finish()
    cb.add(gm.drape(cb.body_bvh, nz - 0.01, "Shawl", front_open=0.32, length=0.2, flare=0.08, folds=10, fold_depth=0.008, n=56, rows=10, tile=sh, offset=0.02, back_drop=0.12, point_back=0.04),
           ("tagfn", lambda co: "torso"))
    cb.build_hands()
    _shoes(cb, "#2A1A16", sole="#1A100A", seed=248, r_scale=1.05)
    hb = _simple_hair(cb, hair, front=0.3, temple=0.15, ear=0.06, back=-0.3, thick=0.03, top=0.1)
    hb.carve((0, -0.3, 0.55), (0.012, 0.25, 0.06))
    for s in (1, -1):  # braids looped up behind the ears
        hr.braid(hb, [(s * 0.32, 0.18, 0.0), (s * 0.4, 0.2, -0.25), (s * 0.34, 0.3, -0.38), (s * 0.24, 0.38, -0.2), (s * 0.18, 0.4, 0.05)], 0.1, lobes=12)
    _finish_volume(cb, hb, hair, faces=2400)
    pet, ctr = marigold_tiles(A)
    for s in (1, -1):
        cb.add(gm.blossom(body.hc + Vector((s * 0.3 * H, 0.38 * H, 0.06 * H)), (s, 0.6, 0.4), 0.032, pet, ctr, "marigold", "BraidFlower"), "head")
    _hoops(cb, sw, r=0.02)
    return cb, standard_clips(p)


DESIGNS5 = {"quica": quica, "spirit_brass": spirit_brass, "spirit_elder": spirit_elder, "pilar": pilar, "band_trumpet": band_trumpet, "band_drum": band_drum, "street_dancer": street_dancer}
