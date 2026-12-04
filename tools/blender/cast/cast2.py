"""
The rest of the cast. Same kit, same material and lighting rules as Nico and
Abuela Inés, but every character gets their own proportions, face, hair,
silhouette, costume and way of moving.
"""

from __future__ import annotations

import math

from mathutils import Matrix, Vector

from . import anatomy as an
from . import anim as am
from . import garments as gm
from . import hair as hr
from . import instruments as ins
from . import outfits as of
from . import textiles as tx
from .character import CharacterBuild, standard_clips
from .designs import paint_skin, std_swatches
from .kit import bvh_of, hex_rgb, join, shade

D = math.radians
CREAM, MARIG, TEAL, ROSE, LEAF, WINE, PLUM, GOLD = "#F4EBDC", "#F2A21E", "#1F6F6E", "#D9467A", "#2E7D4F", "#8E2442", "#5B2A6E", "#E8B04A"


def marigold_tiles(A):
    pet = A.alloc(32, 32, rough=0.9)
    pet.rect(0, 0, 0.5, 1, hex_rgb("#F2A21E"))
    pet.rect(0.5, 0, 1, 1, hex_rgb("#E5781B"))
    pet.finish()
    ctr = A.alloc(16, 16)
    ctr.rect(0, 0, 1, 1, hex_rgb("#8A3B12"))
    return pet, ctr


def hair_tile(A, base, light=None, dark=None, seed=1, streaks=90):
    t = A.alloc(512, 256, 0.04, rough=0.5)
    hr.paint_hair(t, hex_rgb(base), light=hex_rgb(light) if light else None, dark=hex_rgb(dark) if dark else None, seed=seed, streaks=streaks)
    return t


def straw(t, base="#D8B56A", band=None):
    t.rect(0, 0, 1, 1, hex_rgb(base), 128)
    for k in range(60):
        u = k / 60
        t.line([(u, 0), (u + 0.03, 1)], shade(base, 0.82), 1.0, 110)
        t.line([(u, 0), (u - 0.03, 1)], shade(base, 1.12), 1.0, 150)
    for k in range(24):
        v = k / 24
        t.line([(0, v), (1, v)], shade(base, 0.9), 0.8, 120)
    if band:
        for v0, v1, c in band:
            t.rect(0, v0, 1, v1, hex_rgb(c), 140)
    t.finish()


# ===========================================================================
# Don Teo — tall, gentle street accordionist
# ===========================================================================


def don_teo():
    body = an.Body(
        1.86, 0.27, leg=0.48, shoulder=0.165, hip=0.08, arm=0.42, neck=0.035,
        chest=(0.14, 0.1, 0.13), waist=(0.12, 0.09), pelvis=(0.125, 0.09),
        r_uarm=(0.036, 0.03), r_farm=(0.03, 0.024), r_thigh=(0.058, 0.045), r_shin=(0.04, 0.03), r_neck=0.04, hand=0.16, foot=0.15,
    )
    face = an.Face(
        face=(0.29, 0.3, 0.4), jaw=(0.19, 0.16, 0.14), jaw_z=-0.3, chin_r=0.06, chin_z=-0.42, chin_y=-0.27,
        iris="#4A2E1A", eye_r=0.085, lid_open=-27, lid_low=45, eye_tilt=-3, brow_col="#8E8780", brow_w=0.046, brow_arch=0.03,
        brow_tilt=12, nose="long", nose_size=1.1, mouth_w=0.12, smile=0.1, ears=1.15, lip_col="#94574A",
    )
    p = am.Persona(energy=0.85, tempo=0.85, slouch=6, head_fwd=4, stride=1.05, bounce=0.7, sway=0.6, arm_swing=0.8, elbow_bend=16, idle="hands_back", talk="gentle", gait="stride", tilt=2)
    cb = CharacterBuild("don_teo", body, face, p, atlas=2048, density=560)
    skin = "#A66B4B"
    cb.skin_col = skin
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    grey = hair_tile(A, "#9C958E", light="#E2DDD6", dark="#5E5852", seed=31)
    cb.build_head(lambda t: paint_skin(cb, t, skin, "#C0705C", seed=32, lid_shadow=0.2, age=0.75), hair_uv=grey.uv(0.5, 0.3))
    cb.build_body(faces=3400)

    shirt = of.cloth(cb, 0.8, 0.5, "#F1E9DA", seed=33)
    for k in range(30):
        shirt.line([(k / 30, 0), (k / 30, 1)], hex_rgb("#E2D6C2"), 1.0, 120)
    shirt.finish()
    sleeve = of.cloth(cb, 0.24, 0.55, "#F1E9DA", seed=34)
    sleeve.finish()
    trousers = of.cloth(cb, 0.36, 0.95, "#2C2A33", seed=35)
    for k in range(40):
        trousers.line([(k / 40, 0), (k / 40, 1)], hex_rgb("#34323D"), 1.0, 130)
    trousers.finish()
    tags = of.dress(cb, shirt, sleeve, trousers, upper=1.0, lower=0.55)

    # waistcoat: charcoal wool, silver buttons, piped edges
    vest_t = cb.tile_for(0.8, 0.42, pad=0.06)
    tx.fabric(vest_t, "#3A3540", grain=7, scale=2, seed=36)
    for k in range(80):
        vest_t.line([(k / 80, 0), (k / 80, 1)], hex_rgb("#433E4A"), 1.0, 130)
    gap = 0.03 / 0.8
    for sgn in (1, -1):
        u0 = 0.5 + sgn * gap
        vest_t.rect(min(u0, u0 + sgn * 0.012), 0, max(u0, u0 + sgn * 0.012), 1, hex_rgb("#C9A55C"), 150)
    vest_t.rect(0, 0, 1, 0.03, hex_rgb("#C9A55C"), 150)
    vest_t.finish()
    vest = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag == "torso" and c.z > hz + 0.02, "Waistcoat", offset=0.008, thickness=0.004,
                    open_front=0.03, tile=vest_t, axis=((0, 0, hz + 0.02), (0, 0, nz + 0.03)), flare=0.05, flare_from=hz + 0.1)
    cb.add(vest, ("tagfn", lambda co: "torso"))
    vb = bvh_of(vest)
    of.buttons(cb, [(-0.04, hz + 0.08 + k * 0.06) for k in range(5)], sw["silver"], r=0.009, over=vb)
    # woven sash
    sash_t = A.alloc(512, 64, rough=0.85)
    tx.fabric(sash_t, "#A8322D", grain=6, scale=2, seed=37)
    tx.stripes(sash_t, [(0.12, 0.2, TEAL), (0.4, 0.6, "#F2D16B"), (0.8, 0.88, TEAL)])
    sash_t.finish()
    sash = gm.hug_ring(cb.body_bvh, (0, 0, hz + 0.02), (0, 0, 1), "Sash", width=0.07, thick=0.01, offset=0.012, tile=sash_t, n=40)
    cb.add(sash, ("tagfn", lambda co: "pelvis"))
    # sarape over the left shoulder, diagonally across front and back
    sar = cb.tile_for(0.2, 1.4, rough=0.9)
    tx.fabric(sar, "#2B3B6E", grain=6, scale=2, seed=38)
    cols = [WINE, MARIG, "#F6E7C8", TEAL, ROSE, "#F2D16B"]
    for k in range(28):
        v = k / 28
        sar.rect(0, v, 1, v + 0.012 + 0.012 * (k % 3), hex_rgb(cols[k % len(cols)]), 140)
    tx.band_diamonds(sar, 0.5, 0.06, [MARIG, "#F6E7C8", ROSE], n=3, aspect=0.2 / 1.4 * 8)
    for k in range(40):
        sar.line([(k / 40, 0.0), (k / 40, 0.03)], hex_rgb("#F6E7C8"), 1.0, 150)
        sar.line([(k / 40, 0.97), (k / 40, 1.0)], hex_rgb("#F6E7C8"), 1.0, 150)
    sar.finish()
    shL = body.shoulder_j(1)
    path = [(0.02, 0.16, hz - 0.12), (-0.08, 0.13, hz + 0.08), (0.05, 0.1, cz + 0.05), (shL.x * 0.75, 0.0, nz + 0.03), (0.04, -0.12, cz + 0.06), (-0.08, -0.13, hz + 0.1), (-0.14, -0.08, hz - 0.1)]
    sarape = gm.ribbon_on_surface(cb.body_bvh, path, "Sarape", width=0.15, thick=0.006, offset=0.03, tile=sar, centre=(0, 0.0, 0), segs=40)
    cb.add(sarape, ("tagfn", lambda co: "torso" if co.z > hz + 0.04 else "pelvis"))
    # rolled sleeves
    for s, x in ((1, ".L"), (-1, ".R")):
        of.cuff(cb, body.elbow_j(s), body.wrist_j(s), 0.55, sleeve, "Roll" + x, width=0.035, thick=0.008, tag="farm" + x)
    cb.build_hands()

    def boot(t):
        t.rect(0, 0, 1, 1, hex_rgb("#4A2B1C"), 128)
        t.noise(6, 1, 39)
        for k in range(6):
            t.line([(0.1 + k * 0.14, 0.75), (0.16 + k * 0.14, 0.95)], hex_rgb("#7A4A2A"), 1.5, 160)

    cb.build_shoes(boot, kind="boot", sole="#2A1A12")

    # hair: short grey sides under the hat
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.32, temple=0.12, ear=0.0, back=-0.32)
    hb.volume(mask, thick=0.03, top_boost=0.0, back_boost=0.1, step=2)
    vol = hb.build_volume(faces=1600)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), grey)
    cb.add(vol, "head")
    of.moustache(cb, "walrus", grey)
    # palm hat: pinched crown, brim curling up at the sides
    st = A.alloc(256, 256, rough=0.85)
    straw(st, band=[(0.0, 0.18, "#7A1E2C"), (0.06, 0.1, MARIG)])
    sb = A.alloc(384, 128, rough=0.85)
    straw(sb)
    of.hat_brim(cb, "Hat", 0.5, 0.36, 1.18, st, sb, z=0.25, y=0.02, dent=0.45, upturn=0.16, front_dip=0.06, tilt=(-5, 4), taper=0.14)

    play = of.rig_accordion(cb, sw, scale=1.0, body="#7A1E2C", trim=GOLD, bellows=TEAL)
    return cb, standard_clips(p, play=play)


# ===========================================================================
# Paloma — teen marigold vendor, quick wit, sharp ear
# ===========================================================================


def paloma():
    body = an.Body(
        1.58, 0.29, leg=0.46, shoulder=0.135, hip=0.074, arm=0.4, neck=0.032,
        chest=(0.115, 0.085, 0.11), waist=(0.095, 0.072), pelvis=(0.122, 0.088), bust=0.2, feminine=True,
        r_uarm=(0.03, 0.025), r_farm=(0.025, 0.02), r_thigh=(0.056, 0.043), r_shin=(0.038, 0.028), r_neck=0.032, hand=0.15, foot=0.15,
    )
    face = an.Face(
        jaw=(0.17, 0.15, 0.11), chin_r=0.05, chin_z=-0.39, cheek_pos=(0.16, -0.27, -0.1), cheek_r=0.1,
        iris="#6B4A1E", iris_size=0.58, eye_r=0.098, eye_tilt=9, lid_open=-33, lid_low=46, brow_col="#1C120E", brow_w=0.04,
        brow_arch=0.06, brow_tilt=-6, nose="snub", nose_size=0.9, mouth_w=0.105, smile=0.07, lip_col="#B4505A",
    )
    p = am.Persona(energy=1.2, tempo=1.15, stride=1.0, bounce=1.1, sway=1.3, arm_swing=1.0, elbow_bend=15, spread=6, idle="hands_hips", talk="big", gait="normal", feminine=True, tilt=6, chin_up=4)
    cb = CharacterBuild("paloma", body, face, p, atlas=2048, density=700)
    skin = "#8E5A3C"
    cb.skin_col = skin
    A = cb.A
    sw = std_swatches(A)
    H = body.head
    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    ht = hair_tile(A, "#1E1410", light="#6A4630", seed=41, streaks=140)

    def face_paint(t):
        paint_skin(cb, t, skin, "#B85A4E", seed=42, lid_shadow=0.22)
        u, v = cb.fp(0.17, -0.2)
        t.ellipse(u, v, 0.006, 0.006, hex_rgb("#3A2218"))  # beauty mark

    cb.build_head(face_paint, hair_uv=ht.uv(0.5, 0.3))
    cb.build_body(faces=3200)

    tunic = cb.tile_for(0.75, 0.36, pad=0.06)
    tx.fabric(tunic, TEAL, grain=6, scale=2, seed=43)
    for uc in (0.5, 0.0, 1.0):
        tunic.rect(uc - 0.12, 0.66, uc + 0.12, 1.0, hex_rgb("#17595A"), 140)
        for k in range(5):
            tx.flower(tunic, uc - 0.09 + k * 0.045, 0.83, 0.05, (MARIG if k % 2 else ROSE, "#FFD24A", CREAM), aspect=0.75 / 0.36, kind="marigold" if k % 2 else "daisy")
        tx.band_dots(tunic, 0.67, 0.008, CREAM, n=40, aspect=0.75 / 0.36)
    tx.band_steps(tunic, 0.04, 0.06, MARIG, n=16)
    tunic.finish()
    legs = of.cloth(cb, 0.34, 0.9, "#4A2A2E", seed=44)
    legs.finish()
    seat = of.cloth(cb, 0.5, 0.3, "#C2306E", seed=44)
    seat.finish()
    tags = of.dress(cb, tunic, tunic, legs, upper=0.35, lower=0.0, pelvis=seat)
    # tunic hem flares over the skirt top
    hem = gm.shell(cb.body, cb.body_sculpt, tags, lambda tag, c: tag == "torso" and c.z > hz - 0.0, "Tunic", offset=0.007, thickness=0.004,
                   tile=tunic, axis=((0, 0, hz - 0.02), (0, 0, nz + 0.02)), flare=0.18, flare_from=hz + 0.12)
    cb.add(hem, ("tagfn", lambda co: "torso"))
    # skirt: magenta with marigold print and a black scalloped hem
    sk_t = cb.tile_for(0.9, 0.58)
    tx.fabric(sk_t, "#C2306E", grain=6, scale=2, seed=45)
    import random

    r = random.Random(46)
    for k in range(70):
        tx.flower(sk_t, r.random(), 0.22 + r.random() * 0.75, 0.035 + r.random() * 0.02, (MARIG, "#8A3B12", "#FFD24A"), aspect=0.9 / 0.58, kind="marigold", rot=r.random() * 6)
    sk_t.rect(0, 0, 1, 0.16, hex_rgb("#1E1418"), 140)
    tx.band_scallop(sk_t, 0.16, 0.03, "#1E1418", n=22, down=False, aspect=0.9 / 0.58)
    tx.vine(sk_t, 0.08, 0.025, MARIG, LEAF, n_waves=7, leaf_size=0.05, aspect=0.9 / 0.58)
    sk_t.finish()
    hem_z = 0.3
    skirt = gm.skirt(cb.body_bvh, hz + 0.05, hem_z, "Skirt", hem_r=0.3, folds=13, fold_depth=0.02, n=64, rows=14, tile=sk_t, turns=2, ry=1.0, offset=0.014)
    cb.add(skirt, ("fn", of.long_weights(cb, hz + 0.05, hem_z, follow=0.8)))
    # bracelets
    br_t = A.alloc(128, 24, rough=0.4, metal=0.6)
    tx.stripes(br_t, [(0, 0.5, GOLD), (0.5, 1, "#C9A55C")])
    br_t.finish()
    for s, x in ((1, ".L"), (-1, ".R")):
        for k in range(3 if s < 0 else 2):
            of.cuff(cb, body.wrist_j(s), body.elbow_j(s), 0.06 + k * 0.05, br_t, "Bangle%s%d" % (x, k), width=0.008, thick=0.006, roll=0.0, tag="farm" + x)
    cb.build_hands()

    def sandal(t):
        t.rect(0, 0, 1, 1, hex_rgb("#C48A4A"), 128)
        t.noise(6, 1, 47)
        for k in range(8):
            t.line([(0.05 + k * 0.12, 0.2), (0.05 + k * 0.12, 0.9)], hex_rgb("#8A5A2E"), 2.0, 170)
        t.line([(0, 0.5), (1, 0.5)], hex_rgb("#F2D16B"), 2.0, 170)

    cb.build_shoes(sandal, sole="#5A3A22")

    # hair: tight curls drawn up into a high puff, a marigold headband
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.33, temple=0.16, ear=0.08, back=-0.24)
    hb.volume(mask, thick=0.045, top_boost=0.2, back_boost=0.1, step=2)
    import random as _r

    rr = _r.Random(48)
    for k in range(70):
        a = rr.random() * 2 * math.pi
        e = rr.random() * 0.9
        cx, cy, cz2 = 0.0, 0.12, 0.66
        rad = 0.26 * (0.6 + 0.4 * rr.random())
        hb.lobe((cx + math.cos(a) * rad * math.cos(e * 1.2), cy + math.sin(a) * rad * 0.9, cz2 + math.sin(e) * 0.2 - 0.02), (0.085, 0.085, 0.085))
    hb.lobe((0, 0.12, 0.66), (0.24, 0.22, 0.17))
    vol = hb.build_volume(faces=3200)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), ht)
    cb.add(vol, "head")
    for x in (-0.3, 0.3):  # two loose curls at the temples
        hb.clump([(x, -0.22, 0.2), (x * 1.15, -0.3, 0.05), (x * 1.05, -0.28, -0.08), (x * 1.15, -0.25, -0.16)], 0.05, root=0.8, belly=0.4, thick_ratio=0.7)
    cb.add(hb.build_clumps(ht), "head")
    band_t = A.alloc(256, 32, rough=0.8)
    tx.fabric(band_t, MARIG, grain=5, scale=1, seed=49)
    tx.band_zigzag(band_t, 0.5, 0.6, "#B0452E", n=20, w=1.5)
    band_t.finish()
    hv = bvh_of(vol)
    band = gm.hug_ring(hv, body.hc + Vector((0, 0.02 * H, 0.36 * H)), Vector((0, 0.42, 1)), "Headband", width=0.022, thick=0.006, offset=0.002, tile=band_t, n=36, outside=True)
    cb.add(band, "head")
    pet, ctr = marigold_tiles(A)
    fl = gm.blossom(body.hc + Vector((0.36 * H, -0.06 * H, 0.34 * H)), (1, -0.4, 0.4), 0.04, pet, ctr, "marigold", "HairFlower")
    cb.add(fl, "head")
    # hoops
    mb = ins.MB()
    for sgn in (1, -1):
        mb.torus(body.hc + Vector((sgn * 0.42 * H, -0.02 * H, -0.2 * H)), (1, 0, 0), 0.02, 0.0025, sw["metal"], segs=16, sides=4)
    cb.add(mb.obj("Hoops"), "head")
    # marigold basket on the hip, on a woven strap
    wv = A.alloc(256, 96, rough=0.8)
    straw(wv, "#C99A55", band=[(0.85, 0.95, "#B0352E")])
    mb = ins.MB()
    bc = Vector((-(body.pelvis[0] + 0.07), -0.02, hz - 0.02))
    mb.cylinder(bc + Vector((0, 0, -0.07)), bc + Vector((0, 0, 0.06)), 0.08, 0.1, 16, None, caps=False, tile=wv)
    mb.cylinder(bc + Vector((0, 0, -0.072)), bc + Vector((0, 0, -0.07)), 0.08, 0.08, 16, sw["cork"])
    mb.torus(bc + Vector((0, 0, 0.06)), (0, 0, 1), 0.1, 0.008, sw["cork"], segs=20, sides=5)
    basket = mb.obj("Basket")
    flowers = [gm.blossom(bc + Vector((math.cos(a) * rr2, math.sin(a) * rr2, 0.07)), (math.cos(a) * 0.4, math.sin(a) * 0.4, 1), 0.032, pet, ctr, "marigold", "BF")
               for a, rr2 in [(k * 1.3, 0.02 + 0.055 * ((k * 7) % 5) / 4) for k in range(9)]]
    basket = join([basket] + flowers, "Basket")
    cb.add(basket, "hips")
    strap = gm.ribbon_on_surface(cb.body_bvh, [(body.shoulder_j(1).x * 0.6, 0.0, nz + 0.02), (0.05, -body.chest[1], cz), (-0.12, -0.05, hz + 0.05), bc + Vector((0.05, 0, 0.06))], "Strap",
                                 width=0.025, thick=0.004, offset=0.012, tile=band_t, centre=(0, 0.0, 0))
    cb.add(strap, ("tagfn", lambda co: "torso"))
    return cb, standard_clips(p)


DESIGNS2 = {"don_teo": don_teo, "paloma": paloma}
