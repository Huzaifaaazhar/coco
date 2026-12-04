"""
Character designs. Each function builds one character through CharacterBuild.

The cast is original to this game. Costumes borrow the general vocabulary of
festival dress (embroidery, woven sashes, shawls, papel-picado colour) without
reproducing any specific costume, film character or real person.
"""

from __future__ import annotations

import math

from mathutils import Matrix, Quaternion, Vector

from . import anatomy as an
from . import anim as am
from . import garments as gm
from . import hair as hr
from . import instruments as ins
from . import textiles as tx
from .character import CharacterBuild, standard_clips
from .kit import hex_rgb, shade

D = math.radians


def basis(origin, along, out):
    """4x4 placing a canonical prop frame (X along, -Y out, Z across) at origin."""
    A = Vector(along).normalized()
    O = Vector(out)
    O = (O - A * O.dot(A)).normalized()
    Z = O.cross(A).normalized()
    m = Matrix((A, -O, Z)).transposed().to_4x4()
    return Matrix.Translation(Vector(origin)) @ m


def paint_skin(cb: CharacterBuild, t, base, blush, freckles=0, seed=1, under="#000000", lid_shadow=0.18, age=0.0):
    """Face tile: base tone, warm blush, eyelid shading, optional freckles / age lines."""
    f = cb.f
    t.rect(0, 0, 1, 1, hex_rgb(base), 128)
    t.noise(3, 1, seed)
    for s in (1, -1):
        u, v = cb.fp(s * f.cheek_pos[0] * 1.05, f.cheek_pos[2] + 0.03)
        t.soft(u, v, 0.08, 0.06, blush, 0.45, 10)
        # eyelid / socket shading
        u, v = cb.fp(s * f.eye_x, f.eye_z + 0.02)
        t.soft(u, v, 0.11, 0.07, shade(base, 0.72), lid_shadow, 8)
        # ears warmer
        u, v = cb.fp(s * 0.42, -0.05)
        t.soft(u, v, 0.05, 0.1, blush, 0.3, 6)
    u, v = cb.fp(0, f.nose_z - 0.02)
    t.soft(u, v, 0.035, 0.04, blush, 0.35, 5)
    import random

    r = random.Random(seed)
    for k in range(freckles):
        x = (r.random() - 0.5) * 0.42
        z = f.nose_z + 0.04 + (r.random() - 0.5) * 0.12 - abs(x) * 0.25
        if abs(x) < 0.05 and z > f.nose_z + 0.05:
            continue
        u, v = cb.fp(x, z)
        rr = 0.003 + r.random() * 0.004
        t.ellipse(u, v, rr, rr, shade(base, 0.7))
    if age > 0:
        for s in (1, -1):
            for k in range(3):
                u, v = cb.fp(s * (f.eye_x + f.eye_r * 1.15), f.eye_z - 0.02 + k * 0.025)
                t.line([(u, v), (u + s * 0.04, v + (k - 1) * 0.012)], shade(base, 0.8), 1.2 * age, 100)
            u, v = cb.fp(s * 0.13, f.mouth_z + 0.05)
            t.line([(u, v + 0.06), (u + s * 0.02, v - 0.02)], shade(base, 0.82), 1.6 * age, 100)
        for k in range(3):
            u0, v0 = cb.fp(-0.17, 0.27 + k * 0.035)
            u1, v1 = cb.fp(0.17, 0.27 + k * 0.035)
            t.line([(u0, v0), ((u0 + u1) / 2, v0 + 0.006), (u1, v1)], shade(base, 0.85), 1.1 * age, 100)


def std_swatches(A):
    return dict(
        dark=A.patch("#2B1A14", rough=0.5),
        metal=A.patch("#C9A55C", rough=0.3, metal=1.0),
        silver=A.patch("#D9D9E0", rough=0.25, metal=1.0),
        pearl=A.patch("#F4EAD8", rough=0.25),
        string=A.patch("#E8E2D0", rough=0.3, metal=1.0),
        peg=A.patch("#F2E6CC", rough=0.35),
        ivory=A.patch("#F4EEDC", rough=0.35),
        cork=A.patch("#9A6A3E", rough=0.7),
        flame=A.patch("#FFD27A", rough=1.0),
    )


# ===========================================================================
# Nico Altamar — the player
# ===========================================================================


def nico():
    body = an.Body(
        1.38, 0.32, leg=0.43, shoulder=0.142, hip=0.066, arm=0.41, neck=0.026,
        chest=(0.122, 0.088, 0.11), waist=(0.104, 0.078), pelvis=(0.112, 0.082),
        r_uarm=(0.033, 0.027), r_farm=(0.028, 0.022), r_thigh=(0.054, 0.04), r_shin=(0.039, 0.028), r_neck=0.035, hand=0.16, foot=0.17,
    )
    face = an.Face(
        iris="#5B3519", brow_col="#2A170F", lip_col="#A55B4C", nose="button", nose_size=0.92, smile=0.12,
        brow_w=0.036, brow_arch=0.04, brow_tilt=5, eye_tilt=3, cheek_r=0.1, eye_r=0.096, lid_open=-31, lid_low=44,
    )
    p = am.Persona(energy=1.15, tempo=1.1, stride=1.1, bounce=1.35, sway=0.9, arm_swing=1.2, spread=6, idle="fidget", talk="big", gait="skip", tilt=3, elbow_bend=14)
    cb = CharacterBuild("nico", body, face, p, atlas=2048, density=760)
    cb.skin_col = "#B47552"
    A = cb.A
    sw = std_swatches(A)
    H = body.head

    # --- hair tile + head -------------------------------------------------
    hair_t = A.alloc(512, 256, 0.04, rough=0.45)
    hr.paint_hair(hair_t, hex_rgb("#2A1810"), light=hex_rgb("#8C5E3C"), seed=3)
    cb.build_head(lambda t: paint_skin(cb, t, "#B47552", "#D27A62", freckles=26, seed=5), hair_uv=hair_t.uv(0.5, 0.3))

    # --- body form + costume tiles ---------------------------------------
    cb.build_body(faces=3400)
    sc = cb.body_sculpt
    shirt = cb.tile_for(0.72, 0.5)
    tx.fabric(shirt, "#EFE4CC", grain=6, scale=2, seed=1)
    for k in range(40):
        u = k / 40
        shirt.line([(u, 0), (u, 1)], hex_rgb("#C9D3E6"), 1.0, 140)
    shirt.finish()
    sleeve = cb.tile_for(0.24, 0.32)
    tx.fabric(sleeve, "#EFE4CC", grain=6, scale=2, seed=2)
    for k in range(14):
        sleeve.line([(k / 14, 0), (k / 14, 1)], hex_rgb("#C9D3E6"), 1.0, 140)
    sleeve.finish()
    trousers = cb.tile_for(0.36, 0.55)
    tx.fabric(trousers, "#2D4E6A", grain=8, scale=2, seed=3)
    for k in range(60):
        trousers.line([(k / 60, 0), (k / 60 + 0.05, 1)], hex_rgb("#35597A"), 1.0, 150)
    trousers.finish()
    seat = cb.tile_for(0.7, 0.16)
    tx.fabric(seat, "#2D4E6A", grain=8, scale=2, seed=3)
    seat.finish()
    socks = cb.tile_for(0.22, 0.2)
    tx.fabric(socks, "#F3E6CF", grain=4, scale=2, seed=4)
    tx.stripes(socks, [(0.12 + k * 0.16, 0.2 + k * 0.16, "#D6453A" if k % 2 else "#F2B134") for k in range(5)])
    socks.finish()
    skin_tile = A.alloc(64, 64, rough=0.55)
    skin_tile.rect(0, 0, 1, 1, hex_rgb("#B47552"), 128)
    skin_tile.noise(3, 1, 9)
    skin_tile.finish()

    hz, cz, nz = body.hip_z, body.chest_z, body.neck_base
    sh_r = body.shoulder_j(-1)

    def t_along(bone, co):
        return cb.rig.seg_dist(bone, co)[1]

    rules = [
        gm.Rule(["torso"], shirt, ((0, 0, hz - 0.05), (0, 0, nz + 0.02))),
        gm.Rule(["pelvis"], seat, ((0, 0, hz - 0.12), (0, 0, hz + 0.06))),
        gm.Rule(["neck"], skin_tile, ((0, 0, nz - 0.04), (0, 0, body.head_base))),
    ]
    for s, x in ((1, ".L"), (-1, ".R")):
        rules += [
            gm.Rule(["uarm" + x], sleeve, (body.shoulder_j(s), body.elbow_j(s))),
            gm.Rule(["farm" + x], sleeve, (body.elbow_j(s), body.wrist_j(s)), when=lambda tag, c, x=x: t_along("forearm" + x, c) < 0.3),
            gm.Rule(["farm" + x], skin_tile, (body.elbow_j(s), body.wrist_j(s))),
            gm.Rule(["thigh" + x], trousers, (body.hip_j(s), body.knee_j(s))),
            gm.Rule(["shin" + x], trousers, (body.knee_j(s), body.ankle_j(s)), when=lambda tag, c, x=x: t_along("shin" + x, c) < 0.55),
            gm.Rule(["shin" + x], socks, (body.knee_j(s), body.ankle_j(s)), v_range=(0.4, 1.0)),
        ]
    tags = gm.regions(cb.body, sc, rules)

    # --- vest: quilted marigold cotton, embroidered edges, back motif -----
    vest_t = cb.tile_for(0.82, 0.36, pad=0.06)
    tx.fabric(vest_t, "#E9952A", grain=7, scale=2, seed=6)
    for k in range(18):  # quilting diamonds
        u = k / 18
        vest_t.line([(u, 0), (u + 0.25, 1)], shade("#E9952A", 0.8), 1.0, 90)
        vest_t.line([(u, 0), (u - 0.25, 1)], shade("#E9952A", 0.8), 1.0, 90)
    gap_u = 0.028 / 0.82
    teal, rose, cream, leafg = "#1F6F6E", "#D9467A", "#F6E7C8", "#2E8C5A"
    vest_t.rect(0, 0, 1, 0.2, hex_rgb(teal), 140)
    tx.vine(vest_t, 0.1, 0.035, cream, leafg, n_waves=9, leaf_size=0.06, aspect=0.82 / 0.36, flowers=[(rose, "#FFD24A", cream), ("#F2B134", "#B0452E", cream), (cream, rose, teal)], fsize=0.07)
    tx.band_dots(vest_t, 0.215, 0.012, cream, n=60, aspect=0.82 / 0.36)
    for sgn in (1, -1):
        u0 = 0.5 + sgn * gap_u
        u1 = u0 + sgn * 0.07
        vest_t.rect(min(u0, u1), 0, max(u0, u1), 1, hex_rgb(teal), 140)
        for k in range(6):
            tx.flower(vest_t, (u0 + u1) / 2, 0.15 + k * 0.15, 0.045, (rose if k % 2 else "#F2B134", "#FFD24A", cream), aspect=0.82 / 0.36, rot=k)
    for uc in (0.0, 1.0):
        tx.flower(vest_t, uc, 0.6, 0.2, ("#F2B134", "#B0452E", "#FFD24A"), aspect=0.82 / 0.36, kind="marigold")
        for k in range(4):
            a = math.pi * (0.15 + 0.23 * k)
            tx.leaf(vest_t, uc + math.cos(a) * 0.055, 0.6 + math.sin(a) * 0.24 - 0.1, 0.12, a - math.pi / 2, leafg, aspect=0.82 / 0.36)
    vest_t.finish()
    vest = gm.shell(
        cb.body, sc, tags, lambda tag, c: tag == "torso" and c.z > hz + 0.035, "Vest", offset=0.009, thickness=0.004,
        open_front=0.028, tile=vest_t, axis=((0, 0, hz + 0.035), (0, 0, nz + 0.03)), flare=0.15, flare_from=hz + 0.12,
    )
    cb.add(vest, ("tagfn", lambda co: "torso"))

    # --- collar, cuffs, rolled trousers, sash, bracelet -------------------
    trim = A.alloc(256, 48, rough=0.8)
    tx.fabric(trim, cream, grain=5, scale=2, seed=8)
    tx.band_zigzag(trim, 0.5, 0.5, "#2D5E9A", n=20, w=2.2)
    trim.finish()
    bv = cb.body_bvh
    collar = gm.hug_ring(bv, (0, 0.008, nz + 0.024), (0, 0.15, 1), "Collar", width=0.026, thick=0.006, offset=0.002, tile=trim, droop=0.012)
    cb.add(collar, ("fn", lambda co: {"chest": 0.6, "neck": 0.4}))
    for s, x in ((1, ".L"), (-1, ".R")):
        e, w = body.elbow_j(s), body.wrist_j(s)
        c = e.lerp(w, 0.3)
        roll = gm.hug_ring(bv, c, w - e, "Roll" + x, width=0.03, thick=0.007, offset=0.002, roll=0.8, tile=sleeve, n=20)
        cb.add(roll, ("tagfn", lambda co, x=x: "farm" + x))
        k, a = body.knee_j(s), body.ankle_j(s)
        c = k.lerp(a, 0.55)
        cuff = gm.hug_ring(bv, c, k - a, "Cuff" + x, width=0.035, thick=0.008, offset=0.002, roll=0.9, tile=trousers, n=20)
        cb.add(cuff, ("tagfn", lambda co, x=x: "shin" + x))
    sash_t = A.alloc(512, 64, rough=0.85)
    tx.fabric(sash_t, "#B0352E", grain=6, scale=2, seed=10)
    tx.stripes(sash_t, [(0.1, 0.2, "#F2B134"), (0.3, 0.36, "#1F6F6E"), (0.45, 0.55, cream), (0.64, 0.7, "#1F6F6E"), (0.8, 0.9, "#F2B134")])
    sash_t.finish()
    sash = gm.hug_ring(bv, (0, 0.0, hz + 0.045), (0, 0, 1), "Sash", width=0.045, thick=0.008, offset=0.004, tile=sash_t, n=40)
    cb.add(sash, ("tagfn", lambda co: "pelvis"))
    knot_c = Vector((body.waist[0] * 0.85, -body.waist[1] * 0.55, hz + 0.04))
    knot = gm.stud(knot_c, (0.7, -0.6, 0), 0.022, sash_t, "Knot", flat=0.7)
    cb.add(knot, "hips")
    for k, dx in enumerate((0.0, 0.025)):
        tail = gm.ribbon_on_surface(bv, [knot_c + Vector((dx, 0, -0.01)), knot_c + Vector((dx + 0.015, -0.01, -0.09)), knot_c + Vector((dx + 0.01, -0.015, -0.16 - 0.03 * k))], "SashTail%d" % k, width=0.04, thick=0.004, offset=0.01, tile=sash_t)
        cb.add(tail, ("fn", lambda co: {"hips": 0.75, "thigh.L": 0.25}))
    w = body.wrist_j(-1).lerp(body.elbow_j(-1), 0.1)
    brace_t = A.alloc(128, 24, rough=0.8)
    tx.stripes(brace_t, [(0, 0.33, "#D9467A"), (0.33, 0.66, "#F2B134"), (0.66, 1, "#1F6F6E")])
    brace_t.finish()
    br = gm.hug_ring(bv, w, body.elbow_j(-1) - body.wrist_j(-1), "Bracelet", width=0.012, thick=0.005, offset=0.003, tile=brace_t, n=16)
    cb.add(br, "forearm.R")

    # --- strap across the chest + paper marigold pin ----------------------
    strap_t = A.alloc(256, 32, rough=0.85)
    tx.fabric(strap_t, "#5A3420", grain=8, scale=1, seed=11)
    tx.band_diamonds(strap_t, 0.5, 0.7, ["#F2B134", "#D9467A", cream], n=12, aspect=8)
    strap_t.finish()
    chest_ry = body.chest[1]
    strap = gm.ribbon_on_surface(
        bv,
        [(0.11, -0.02, nz - 0.0), (0.05, -chest_ry, cz + 0.02), (-0.05, -chest_ry, hz + 0.12), (-0.11, -0.03, hz + 0.05)],
        "Strap", width=0.034, thick=0.004, offset=0.016, tile=strap_t, centre=(0, 0.005, 0),
    )
    cb.add(strap, ("tagfn", lambda co: "torso"))
    pet = A.alloc(32, 32, rough=0.9)
    pet.rect(0, 0, 0.5, 1, hex_rgb("#F2A21E"))
    pet.rect(0.5, 0, 1, 1, hex_rgb("#E5781B"))
    pet.finish()
    ctr = A.alloc(16, 16)
    ctr.rect(0, 0, 1, 1, hex_rgb("#8A3B12"))
    pin_c = Vector((0.075, -(chest_ry + 0.024), cz + 0.03))
    hit = bv.ray_cast(Vector((0.075, -0.5, cz + 0.03)), Vector((0, 1, 0)))
    if hit[0] is not None:
        pin_c = hit[0] + Vector((0, -0.014, 0))
    pin = gm.blossom(pin_c, (0.1, -1, 0.15), 0.026, pet, ctr, "marigold", "Pin")
    cb.add(pin, "chest")

    # --- hands, shoes -------------------------------------------------------
    cb.build_hands()

    def paint_shoe(t):
        t.rect(0, 0, 1, 1, hex_rgb("#C8362E"), 128)
        t.noise(6, 1, 12)
        t.rect(0, 0, 1, 0.16, hex_rgb("#F1E8D8"), 150)
        tx.flower(t, 0.42, 0.52, 0.16, ("#F2B134", "#8A3B12", "#FFD24A"), aspect=1.6, kind="marigold")
        tx.leaf(t, 0.6, 0.45, 0.14, 0.3, "#2E8C5A", aspect=1.6)
        for k in range(5):
            t.line([(0.62 + k * 0.05, 0.58), (0.66 + k * 0.05, 0.75)], hex_rgb("#F6EFE0"), 2.0, 200)

    cb.build_shoes(paint_shoe, sole="#F1E8D8")

    # --- hair ---------------------------------------------------------------
    hb = hr.HairBuilder(body, cb.head)
    mask = hr.hairline_mask(body, front=0.33, temple=0.17, ear=0.08, back=-0.3)
    hb.volume(mask, thick=0.05, top_boost=0.6, back_boost=0.2, step=2)
    hb.lobe((-0.06, -0.24, 0.5), (0.26, 0.16, 0.12))  # front swoop mass
    hb.lobe((0.06, 0.2, 0.55), (0.24, 0.22, 0.12))
    vol = hb.build_volume(faces=2400)
    hr.uv_hair_volume(vol, body.hc + Vector((0, 0, 0.1 * H)), hair_t)
    cb.add(vol, "head")
    # lifted, side-swept fringe: rises off the hairline, then falls to his right above the brows
    for i, x0 in enumerate([0.26, 0.15, 0.05, -0.05, -0.15]):
        drop = (0.0, 0.05, 0.02, 0.06, 0.03)[i]
        hb.clump([(x0, -0.28, 0.48), (x0 - 0.04, -0.45, 0.52 - drop * 0.3), (x0 - 0.13, -0.5, 0.41 - drop), (x0 - 0.2, -0.47, 0.3 - drop)], 0.095, root=0.85, belly=0.35)
    hb.clump([(-0.2, -0.26, 0.44), (-0.31, -0.38, 0.38), (-0.37, -0.36, 0.26), (-0.38, -0.3, 0.16)], 0.08, root=0.85)
    # sides swept back over the ears (ears stay visible)
    for s_ in (1, -1):
        for k in range(3):
            z = 0.36 - k * 0.09
            hb.clump([(s_ * 0.34, -0.14 + k * 0.08, z), (s_ * 0.43, 0.04 + k * 0.08, z - 0.05), (s_ * 0.42, 0.2 + k * 0.06, z - 0.13)], 0.085, root=0.8)
    # nape: short pointed locks
    for x in (-0.2, -0.07, 0.07, 0.2):
        hb.clump([(x, 0.36, 0.14), (x * 1.1, 0.47, -0.06), (x * 1.15, 0.42, -0.22)], 0.095, root=0.85)
    # crown cowlick: three tufts flicking up and back
    for dx, up in ((0.0, 0.1), (0.08, 0.06), (-0.07, 0.05)):
        hb.clump([(0.04 + dx, 0.16, 0.58), (0.07 + dx * 1.5, 0.3, 0.66 + up), (0.12 + dx * 2, 0.42, 0.68 + up)], 0.06, root=0.9, belly=0.25)
    for x in (-0.2, 0.0, 0.2):
        hb.clump([(x, -0.16, 0.6), (x * 1.05, 0.1, 0.66), (x, 0.34, 0.56)], 0.11, root=0.9, belly=0.45)
    clumps = hb.build_clumps(hair_t)
    cb.add(clumps, "head")

    # --- the guitarrita: slung on the back, and in playing position ---------
    top_t = A.alloc(512, 320, rough=0.4)
    ins.paint_guitar_top(top_t, "#D9A766", "#B0352E", "#1F6F6E")
    wood_t = A.alloc(256, 256, rough=0.45)
    tx.wood(wood_t, "#8A4E2A", seed=14)
    wood_t.finish()
    gscale = 0.82
    tiles = dict(top=top_t, wood=wood_t)
    back_M = basis((0.025, chest_ry + 0.12, cz - 0.07), (-0.42, 0.05, 0.9), (0, 1, 0))
    gb, facts = ins.guitar(tiles, sw, gscale, "Prop_GuitarBack", back_M)
    cb.add(gb, "chest")
    along = Vector((math.cos(D(22)), 0.12, math.sin(D(22))))
    out = Vector((0, -1, 0.25))
    origin = Vector((-0.045, -(chest_ry + 0.085), cz - 0.085))
    play_M = basis(origin, along, out)
    gp, facts = ins.guitar(tiles, sw, gscale, "Prop_GuitarPlay", play_M)
    cb.add(gp, "chest")
    A_ = along.normalized()
    O_ = (out - A_ * out.dot(A_)).normalized()
    grip = am.Grip("chest", origin, A_, O_)
    neck_len = facts["neck_end"] - facts["neck_start"]

    def play(sk):
        return am.play_guitar(p, sk, grip, neck_len=neck_len * 0.8, strum_at=facts["soundhole"] + 0.02, neck_start=facts["neck_start"])

    return cb, standard_clips(p, play=play)


DESIGNS = {"nico": nico}
