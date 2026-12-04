"""
Reusable recipes on top of the kit: dressing the body form, hats, facial
hair, the Remembered's luminous face paint, and instruments rigged for their
playing clips. Each design still chooses its own shapes, proportions and
patterns; these only remove the boilerplate.
"""

from __future__ import annotations

import math
import random

import bmesh
from mathutils import Matrix, Quaternion, Vector

from . import anim as am
from . import garments as gm
from . import instruments as ins
from . import textiles as tx
from .kit import Em, Sculpt, em_fill, hex_rgb, join, mesh_obj, shade, shade_smooth, uv_layer, uv_planar

D = math.radians


# ---------------------------------------------------------------------------
# tiles + regions
# ---------------------------------------------------------------------------


def skin_tile(cb, col=None):
    t = cb.A.alloc(64, 64, rough=0.55)
    t.rect(0, 0, 1, 1, hex_rgb(col or cb.skin_col), 128)
    t.noise(3, 1, 7)
    t.finish()
    if getattr(cb, "skin_glow", None):
        em_fill(t, cb.skin_glow)
    return t


def cloth(cb, circ, length, base, seed=0, grain=6, rough=0.85, pad=0.06):
    t = cb.tile_for(circ, length, pad=pad, rough=rough)
    tx.fabric(t, base, grain=grain, scale=2, seed=seed)
    return t


def dress(cb, torso, sleeve=None, legs=None, *, upper=1.0, lower=1.0, trouser=1.0, sock=None, pelvis=None, neck=None, leg_skin=None, thigh=None):
    """UV regions for the body form. `upper` / `lower`: fraction of the upper
    arm / forearm the sleeve covers (from the shoulder / elbow); `trouser`:
    fraction of the shin the legs tile covers (the rest is `sock` or skin)."""
    b = cb.b
    hz, nz = b.hip_z, b.neck_base
    sk = skin_tile(cb)

    def ta(bone, co):
        return cb.rig.seg_dist(bone, co)[1]

    rules = [
        gm.Rule(["torso"], torso, ((0, 0, hz - 0.05), (0, 0, nz + 0.02))),
        gm.Rule(["pelvis"], pelvis or legs or torso, ((0, 0, hz - 0.12), (0, 0, hz + 0.06))),
        gm.Rule(["neck"], neck or sk, ((0, 0, nz - 0.04), (0, 0, b.head_base))),
    ]
    for s, x in ((1, ".L"), (-1, ".R")):
        if sleeve is not None and upper > 0:
            rules.append(gm.Rule(["uarm" + x], sleeve, (b.shoulder_j(s), b.elbow_j(s)), when=(lambda tag, c, x=x, u=upper: ta("upper_arm" + x, c) < u) if upper < 1 else None))
        rules.append(gm.Rule(["uarm" + x], sk, (b.shoulder_j(s), b.elbow_j(s))))
        if sleeve is not None and lower > 0:
            rules.append(gm.Rule(["farm" + x], sleeve, (b.elbow_j(s), b.wrist_j(s)), when=(lambda tag, c, x=x, l=lower: ta("forearm" + x, c) < l) if lower < 1 else None))
        rules.append(gm.Rule(["farm" + x], sk, (b.elbow_j(s), b.wrist_j(s))))
        if legs is not None:
            rules.append(gm.Rule(["thigh" + x], legs, (b.hip_j(s), b.knee_j(s))))
            rules.append(gm.Rule(["shin" + x], legs, (b.knee_j(s), b.ankle_j(s)), when=(lambda tag, c, x=x, tr=trouser: ta("shin" + x, c) < tr) if trouser < 1 else None))
        rules.append(gm.Rule(["thigh" + x], thigh or leg_skin or sk, (b.hip_j(s), b.knee_j(s))))
        rules.append(gm.Rule(["shin" + x], sock or leg_skin or sk, (b.knee_j(s), b.ankle_j(s))))
    return gm.regions(cb.body, cb.body_sculpt, rules)


def long_weights(cb, top_z, hem_z, follow=0.7):
    """Skirts, robes, coat tails: hips at the top, blending toward the thighs lower down."""

    def fn(co):
        t = max(0.0, min(1.0, (top_z - co.z) / max(1e-3, top_z - hem_z)))
        side = max(-1.0, min(1.0, co.x / 0.07))
        f = follow * t ** 0.8
        return {"hips": 1 - f + 1e-3, "thigh.L": (0.5 + 0.5 * side) * f + 1e-4, "thigh.R": (0.5 - 0.5 * side) * f + 1e-4}

    return fn


def cuff(cb, bone_a, bone_b, at, tile, name, width=0.03, thick=0.007, roll=0.8, tag=None, scallop=0.0, droop=0.0):
    """A ring around a limb at fraction `at` between two joints (rolled cuffs, ruffles, bracelets)."""
    bv = cb.body_bvh
    c = bone_a.lerp(bone_b, at)
    o = gm.hug_ring(bv, c, bone_b - bone_a, name, width=width, thick=thick, offset=0.002, roll=roll, tile=tile, n=20, scallop=scallop, droop=droop)
    cb.add(o, ("tagfn", lambda co, t=tag: t) if tag else ("body", cb.body_sculpt))
    return o


def front_point(cb, x, z, push=0.0):
    """Point on the front of the body form at (x, z), pushed outward by `push`."""
    hit = cb.body_bvh.ray_cast(Vector((x, -0.8, z)), Vector((0, 1, 0)))
    p = hit[0] if hit[0] is not None else Vector((x, -cb.b.chest[1], z))
    return p + Vector((0, -push, 0))


def back_point(cb, x, z, push=0.0):
    hit = cb.body_bvh.ray_cast(Vector((x, 0.8, z)), Vector((0, -1, 0)))
    p = hit[0] if hit[0] is not None else Vector((x, cb.b.chest[1], z))
    return p + Vector((0, push, 0))


def buttons(cb, xs_zs, uv, r=0.008, bone="chest", push=0.012, name="Buttons", over=None):
    """Round studs on the front surface (over = a garment bvh to sit on instead of the body)."""
    from .kit import bvh_of

    mb = ins.MB()
    bv = over or cb.body_bvh
    for x, z in xs_zs:
        hit = bv.ray_cast(Vector((x, -0.8, z)), Vector((0, 1, 0)))
        p = (hit[0] if hit[0] is not None else Vector((x, -0.1, z))) + Vector((0, -push * 0.5, 0))
        mb.sphere(p, r, uv, segs=8, scale=(1, 0.5, 1))
    o = mb.obj(name)
    cb.add(o, bone)
    return o


# ---------------------------------------------------------------------------
# hats
# ---------------------------------------------------------------------------


def _solidify(o, t):
    import bpy

    from .kit import activate

    sol = o.modifiers.new("sol", "SOLIDIFY")
    sol.thickness = t
    sol.offset = 0
    activate(o)
    bpy.ops.object.modifier_apply(modifier=sol.name)
    shade_smooth(o)
    return o


def hat_brim(cb, name, crown_r, crown_h, brim_r, crown_tile, brim_tile, z=0.3, y=0.02, taper=0.12, dent=0.0, upturn=0.0, front_dip=0.0,
             tilt=(0.0, 0.0), oval=0.92, thick=0.006, n=40):
    """Brimmed hat in head units: tapered crown with an optional pinched top
    (`dent`), a disc brim that can roll up at the edge (`upturn`) or dip at
    the front (`front_dip`); `tilt` = (pitch, roll) degrees about the head."""
    H = cb.b.head
    base = cb.b.hc + Vector((0, y * H, z * H))
    bm = bmesh.new()
    uvl = uv_layer(bm)
    rows_b = 8
    grid = []
    for j in range(rows_b + 1):
        t = j / rows_b
        r = (crown_r * 0.98 + (brim_r - crown_r * 0.98) * t) * H
        row = []
        for i in range(n):
            a = 2 * math.pi * i / n
            d = Vector((math.sin(a), -math.cos(a) * oval, 0))
            zz = upturn * H * t ** 2.6 - front_dip * H * t * max(0.0, math.cos(a)) ** 2
            row.append(bm.verts.new(base + d * r + Vector((0, 0, zz))))
        grid.append(row)
    for j in range(rows_b):
        for i in range(n):
            f = bm.faces.new((grid[j][i], grid[j][(i + 1) % n], grid[j + 1][(i + 1) % n], grid[j + 1][i]))
            for lp, (u, v) in zip(f.loops, [(i / n, j / rows_b), ((i + 1) / n, j / rows_b), ((i + 1) / n, (j + 1) / rows_b), (i / n, (j + 1) / rows_b)]):
                lp[uvl].uv = brim_tile.uv(u, v)
    rows_c = 9
    crown = []
    for j in range(rows_c + 1):
        s = j / rows_c
        if s < 0.75:
            r = crown_r * (1 - taper * s / 0.75)
            zz = crown_h * s / 0.75
        else:
            k = (s - 0.75) / 0.25
            r = crown_r * (1 - taper) * math.cos(k * math.pi / 2) * 0.999 + 1e-4
            zz = crown_h + crown_h * 0.22 * math.sin(k * math.pi / 2) - dent * crown_h * k ** 2
        row = []
        for i in range(n):
            a = 2 * math.pi * i / n
            d = Vector((math.sin(a), -math.cos(a) * oval, 0))
            pinch = 1 - dent * 0.25 * max(0.0, math.cos(a)) * (s > 0.5)
            row.append(bm.verts.new(base + d * r * H * pinch + Vector((0, 0, zz * H))))
        crown.append(row)
    for j in range(rows_c):
        for i in range(n):
            f = bm.faces.new((crown[j][i], crown[j][(i + 1) % n], crown[j + 1][(i + 1) % n], crown[j + 1][i]))
            for lp, (u, v) in zip(f.loops, [(i / n, j / rows_c), ((i + 1) / n, j / rows_c), ((i + 1) / n, (j + 1) / rows_c), (i / n, (j + 1) / rows_c)]):
                lp[uvl].uv = crown_tile.uv(u, v)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    R = (Matrix.Rotation(D(tilt[0]), 4, "X") @ Matrix.Rotation(D(tilt[1]), 4, "Y"))
    c = cb.b.hc
    bm.transform(Matrix.Translation(c) @ R @ Matrix.Translation(-c))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm)
    _solidify(o, thick)
    cb.add(o, "head")
    return o


def sculpt_hat(cb, name, parts, tile, faces=900, tilt=(0.0, 0.0), project="top"):
    """Organic headwear from ellipsoids in head units: parts = [(centre, semi, neg?)]."""
    H = cb.b.head
    sc = Sculpt(name, res=H * 0.02)
    for c, semi, *rest in parts:
        neg = rest[0] if rest else False
        sc.ellipsoid(cb.b.hc + Vector(c) * H, tuple(s * H for s in semi), "hat", neg=neg)
    o = sc.build(faces=faces, symmetric=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    c = cb.b.hc
    R = Matrix.Rotation(D(tilt[0]), 4, "X") @ Matrix.Rotation(D(tilt[1]), 4, "Y")
    bm.transform(Matrix.Translation(c) @ R @ Matrix.Translation(-c))
    if project == "top":
        uv_planar(bm, bm.faces, c, (1, 0, 0), (0, -1, 0), tile, H * 1.3, H * 1.3)
    else:
        uv_planar(bm, bm.faces, c, (1, 0, 0), (0, 0, 1), tile, H * 1.3, H * 1.3)
    bm.to_mesh(o.data)
    bm.free()
    cb.add(o, "head")
    return o


# ---------------------------------------------------------------------------
# facial hair
# ---------------------------------------------------------------------------


def _on_face(cb, x, z, push):
    H = cb.b.head
    c = cb.b.hc
    hit = cb.hp.bvh.ray_cast(c + Vector((x * H, -1.5 * H, z * H)), Vector((0, 1, 0)))
    p = hit[0] if hit[0] is not None else c + Vector((x * H, -0.45 * H, z * H))
    return p + Vector((0, -push * H, 0))


def moustache(cb, kind, tile, faces=700):
    """walrus | handlebar | pencil | chevron — sculpted over the upper lip (head units)."""
    f, H = cb.f, cb.b.head
    mz = f.mouth_z
    sc = Sculpt("Moustache", res=H * 0.01)
    if kind == "walrus":
        pts = [(x, mz + 0.06 - 0.09 * (abs(x) / 0.19) ** 1.6) for x in [i * 0.038 for i in range(-5, 6)]]
        for x, z in pts:
            sc.ellipsoid(_on_face(cb, x, z, 0.02), (0.05 * H, 0.032 * H, 0.04 * H), "m")
    elif kind == "handlebar":
        for i in range(-6, 7):
            x = i * 0.034
            ax = abs(x)
            z = mz + 0.05 - 0.02 * (ax / 0.2) + (0.08 * ((ax - 0.15) / 0.06) ** 2 if ax > 0.15 else 0)
            sc.ellipsoid(_on_face(cb, x, z, 0.012), (0.03 * H, 0.02 * H, 0.022 * H * (1 - ax * 1.8)), "m")
    elif kind == "chevron":
        for i in range(-4, 5):
            x = i * 0.036
            sc.ellipsoid(_on_face(cb, x, mz + 0.055 - 0.02 * abs(x) / 0.14, 0.016), (0.034 * H, 0.025 * H, 0.03 * H), "m")
    else:  # pencil
        for i in range(-4, 5):
            x = i * 0.03
            sc.ellipsoid(_on_face(cb, x, mz + 0.045 - 0.01 * abs(x) / 0.12, 0.006), (0.024 * H, 0.012 * H, 0.009 * H), "m")
    o = sc.build(faces=faces, symmetric=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv_planar(bm, bm.faces, cb.b.hc, (1, 0, 0), (0, 0, 1), tile, H * 0.6, H * 0.6)
    bm.to_mesh(o.data)
    bm.free()
    cb.add(o, "head")
    return o


def beard(cb, kind, tile, faces=1100):
    """full | goatee | stubble-free chin puff: masses along the jaw, the mouth left clear."""
    f, H = cb.f, cb.b.head
    mz = f.mouth_z
    sc = Sculpt("Beard", res=H * 0.014)
    if kind == "full":
        for i in range(-7, 8):
            a = i / 7 * 1.15
            x = math.sin(a) * 0.3
            z = -0.32 - 0.1 * math.cos(a) + 0.18 * (abs(i) / 7) ** 2
            sc.ellipsoid(_on_face(cb, x, z, 0.03), (0.07 * H, 0.07 * H, 0.09 * H), "b")
        for x in (-0.1, 0.0, 0.1):
            sc.ellipsoid(_on_face(cb, x, -0.47, 0.02), (0.09 * H, 0.08 * H, 0.1 * H), "b")
        sc.ellipsoid(_on_face(cb, 0, mz - 0.02, -0.04), (0.09 * H, 0.2 * H, 0.04 * H), "cut", neg=True)
    elif kind == "box":
        # one broad mass hanging from the jaw, cheeks feathered in, mouth carved clear
        for i in range(-9, 10):
            a = i / 9 * 1.25
            x = math.sin(a) * 0.31
            z = -0.3 - 0.12 * math.cos(a) + 0.2 * (abs(i) / 9) ** 2.2
            sc.ellipsoid(_on_face(cb, x, z, 0.035 * math.cos(a * 0.6)), (0.08 * H, 0.08 * H, 0.1 * H), "b")
        sc.ellipsoid(_on_face(cb, 0, -0.47, 0.03), (0.2 * H, 0.13 * H, 0.13 * H), "b")
        for x in (-0.12, 0.12):
            sc.ellipsoid(_on_face(cb, x, -0.5, 0.02), (0.1 * H, 0.1 * H, 0.1 * H), "b")
        sc.ellipsoid(_on_face(cb, 0, mz - 0.025, -0.05), (0.08 * H, 0.22 * H, 0.035 * H), "cut", neg=True)
    else:  # goatee
        for x, z in ((0, -0.38), (0, -0.46), (-0.05, -0.4), (0.05, -0.4)):
            sc.ellipsoid(_on_face(cb, x, z, 0.02), (0.05 * H, 0.05 * H, 0.06 * H), "b")
    o = sc.build(faces=faces, symmetric=True)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    uv_planar(bm, bm.faces, cb.b.hc, (1, 0, 0), (0, 0, 1), tile, H * 0.9, H * 0.9)
    bm.to_mesh(o.data)
    bm.free()
    cb.add(o, "head")
    return o


# ---------------------------------------------------------------------------
# the Remembered: luminous festival face paint and a soft inner glow
# ---------------------------------------------------------------------------


def remembered(cb, glow, paint="#F7E6C4", inner=0.1):
    """Mark a character as one of the Remembered: glowing irises and a faint
    glow in the skin. Returns a painter for their face-paint motifs."""
    cb.eye_glow = glow
    g = hex_rgb(glow)
    cb.skin_glow = tuple(int(v * inner) for v in g)
    return FacePaint(cb, glow, paint)


class FacePaint:
    """Motifs painted on the face tile in head units (x right, z up), each
    stroke laid down twice: as light paint in colour and as light on the
    emissive layer, so the pattern glows and blooms at night."""

    def __init__(self, cb, glow, paint):
        self.cb, self.glow, self.paint = cb, glow, paint

    def base(self, t):
        if getattr(self.cb, "skin_glow", None):
            em_fill(t, self.cb.skin_glow)

    def _uv(self, x, z):
        return self.cb.fp(x, z)

    def dot(self, t, x, z, r, col=None):
        u, v = self._uv(x, z)
        t.ellipse(u, v, r, r, hex_rgb(col or self.paint), 140)
        Em(t).ellipse(u, v, r, r, self.glow)

    def stroke(self, t, pts, w, col=None):
        uv = [self._uv(x, z) for x, z in pts]
        t.line(uv, hex_rgb(col or self.paint), w, 140)
        Em(t).line(uv, self.glow, w * 0.8)

    def petal(self, t, x, z, ang, length, width, col=None):
        pts = []
        for k in range(10):
            a = 2 * math.pi * k / 10
            px = math.cos(a) * length * 0.5 + length * 0.5
            py = math.sin(a) * width * 0.5
            pts.append((x + px * math.cos(ang) - py * math.sin(ang), z + px * math.sin(ang) + py * math.cos(ang)))
        uv = [self._uv(px, pz) for px, pz in pts]
        t.poly(uv, hex_rgb(col or self.paint), 140)
        Em(t).poly(uv, self.glow)

    def eye_ring(self, t, n=10, r=1.55, length=0.045, width=0.022, skip_low=True):
        f = self.cb.f
        for s in (1, -1):
            for k in range(n):
                a = 2 * math.pi * k / n + 0.2
                if skip_low and math.sin(a) < -0.55:
                    continue
                cx, cz = s * f.eye_x + math.cos(a) * f.eye_r * r, f.eye_z + math.sin(a) * f.eye_r * r
                self.petal(t, cx, cz, a, length, width)

    def blossom(self, t, x, z, size, petals=6, col=None, centre=None):
        for k in range(petals):
            a = 2 * math.pi * k / petals + math.pi / 2
            self.petal(t, x, z, a, size, size * 0.55, col)
        self.dot(t, x, z, size * 0.18 / 1.05, centre or self.glow)

    def dots_arc(self, t, cx, cz, rx, rz, a0, a1, n, r):
        for k in range(n):
            a = a0 + (a1 - a0) * k / max(1, n - 1)
            self.dot(t, cx + math.cos(a) * rx, cz + math.sin(a) * rz, r)


# ---------------------------------------------------------------------------
# instruments, rigged for their clips
# ---------------------------------------------------------------------------


def frame(origin, fwd, up):
    """4x4 whose canonical -Y points along `fwd` and +Z toward `up`."""
    Y = -Vector(fwd).normalized()
    Z = Vector(up)
    Z = (Z - Y * Z.dot(Y)).normalized()
    X = Y.cross(Z).normalized()
    return Matrix.Translation(Vector(origin)) @ Matrix((X, Y, Z)).transposed().to_4x4()


def hand_rest(cb, side):
    """Rest-pose palm centre and finger direction for side +1 (.L) / -1 (.R)."""
    b = cb.b
    w = b.wrist_j(side)
    d = b.arm_dir(side)
    return w + d * b.hand_len * 0.42, d


def rig_accordion(cb, sw, scale=1.0, body="#7A1E2C", trim="#F2B134", bellows="#1F6F6E", z_off=0.0, on_back=True):
    """Accordion held across the chest; its two ends ride on helper bones the
    Play clip moves with the hands, so the bellows really open and close."""
    A, b = cb.A, cb.b
    g = A.alloc(160, 160, rough=0.4)
    bl = A.alloc(256, 64, rough=0.7)
    ins.paint_accordion(g, bl, body, trim, bellows)
    uvs = dict(sw, body=A.patch(body, rough=0.35), ivory=sw["ivory"])
    cz = b.chest_z + z_off
    centre = front_point(cb, 0, cz - 0.02, 0.0) + Vector((0, -0.11 * scale - 0.02, 0))
    L, bel, R, facts = ins.accordion(dict(grille=g, bellows=bl), uvs, scale)
    M = Matrix.Translation(centre)
    for o in (L, bel, R):
        o.data.transform(M)
    half = facts["half"]
    inner = facts["inner"]
    cb.bone("prop_acc.L", centre + Vector((half, 0, 0)), centre + Vector((half, 0, 0.06)), "chest")
    cb.bone("prop_acc.R", centre + Vector((-half, 0, 0)), centre + Vector((-half, 0, 0.06)), "chest")
    play = join([L, bel, R], "Prop_AccordionPlay")

    def wfn(co):
        k = max(0.0, min(1.0, (co.x - centre.x + inner) / (2 * inner)))
        return {"prop_acc.L": k + 1e-4, "prop_acc.R": 1 - k + 1e-4}

    cb.add(play, ("fn", wfn))
    if on_back:
        L2, bel2, R2, _ = ins.accordion(dict(grille=g, bellows=bl), uvs, scale * 0.72)
        back = join([L2, bel2, R2], "Prop_AccordionBack")
        Mb = Matrix.Translation(back_point(cb, 0, cz - 0.02, 0.0) + Vector((0, 0.1 * scale, 0))) @ Matrix.Rotation(D(90), 4, "Y")
        back.data.transform(Mb)
        cb.add(back, "chest")

    def clip(sk):
        return am.play_accordion(cb.p, sk, centre, half_w=half * 0.92)

    return clip


def rig_trumpet(cb, sw, scale=1.0, rest_side=-1):
    """Trumpet at the lips for Play (riding on the head), carried in the hand otherwise."""
    b, f, H = cb.b, cb.f, cb.b.head
    mouth = _on_face(cb, 0, f.mouth_z - 0.01, 0.0)
    fwd = Vector((0, -1, -0.32)).normalized()
    M = frame(mouth + Vector((0, -0.012, 0)), fwd, (0, 0, 1))
    tp, facts = ins.trumpet(sw, scale, "Prop_TrumpetPlay", M)
    cb.add(tp, "head")
    p, d = hand_rest(cb, rest_side)
    Mr = frame(p + Vector((0, -0.03, 0)) + d * 0.02, Vector((0, -0.25, -1)), Vector((rest_side, 0, 0)))
    tr, _ = ins.trumpet(sw, scale, "Prop_TrumpetRest", Mr @ Matrix.Translation((0, 0.144 * scale, 0)))
    cb.add(tr, "hand" + (".L" if rest_side > 0 else ".R"))
    valves = M @ facts["valves"]
    up = (M.to_3x3() @ Vector((0, 0, 1))).normalized()
    grip = am.Grip("head", valves, fwd, up)

    def clip(sk):
        return am.play_trumpet(cb.p, sk, grip)

    return clip


def rig_drum(cb, sw, shell="#B0352E", rope="#F2B134", head_col="#EFE3C8", scale=1.0, name="Prop_Drum"):
    A, b = cb.A, cb.b
    t = A.alloc(256, 96, rough=0.6)
    ins.paint_drum(t, shell, rope, "#F6E7C8")
    uvs = dict(sw, hoop=A.patch("#5A3420", rough=0.6), head=A.patch(head_col, rough=0.7))
    z = b.hip_z + 0.06
    c = front_point(cb, 0, z, 0.0) + Vector((0, -0.17 * scale - 0.02, 0))
    out = Vector((0, -0.45, 1)).normalized()
    M = Matrix.Translation(c) @ (Vector((0, 0, 1)).rotation_difference(out)).to_matrix().to_4x4()
    dr = ins.drum(dict(shell=t), uvs, scale, name, M)
    cb.add(dr, "hips")
    top = c + out * 0.1 * scale
    grip = am.Grip("hips", top, Vector((1, 0, 0)), out)

    def clip(sk):
        return am.play_drum(cb.p, sk, grip)

    return clip


def rig_lantern(cb, sw, glow="#FFC66E", side=1, scale=1.0):
    A = cb.A
    t = A.alloc(128, 96, rough=0.5, metal=0.6)
    ins.paint_tin(t, "#B98E4A", glow)
    p, d = hand_rest(cb, side)
    M = Matrix.Translation(p + d * 0.05 + Vector((0, -0.01, 0)))
    o = ins.lantern(dict(tin=t), dict(sw, flame=A.patch("#FFE7A0", rough=1.0, glow="#FFD27A")), scale, "Prop_Lantern", M)
    cb.add(o, "hand" + (".L" if side > 0 else ".R"))
    return o


def rig_baton(cb, sw, side=-1):
    p, d = hand_rest(cb, side)
    fwd = (d + Vector((0, -0.6, 0))).normalized()
    M = frame(p + d * 0.02, Vector((0, 0, 1)), fwd)  # canonical -Z → baton tip
    M = Matrix.Translation(p + d * 0.03) @ (Vector((0, 0, -1)).rotation_difference(fwd)).to_matrix().to_4x4()
    o = ins.baton(sw, 0.36, "Prop_Baton", M)
    cb.add(o, "hand" + (".L" if side > 0 else ".R"))
    return o


def basis(origin, along, out):
    """4x4 placing a canonical prop frame (X along, -Y out, Z across) at origin."""
    A = Vector(along).normalized()
    O = Vector(out)
    O = (O - A * O.dot(A)).normalized()
    Z = O.cross(A).normalized()
    return Matrix.Translation(Vector(origin)) @ Matrix((A, -O, Z)).transposed().to_4x4()


def rig_guitar(cb, sw, scale=1.0, wood="#D9A766", rosette="#B0352E", accent="#1F6F6E", back_wood="#8A4E2A", ornate=False, on_back=True, tempo=1.0, angle=22):
    """Guitar slung on the back (Prop_GuitarBack) and held for playing (Prop_GuitarPlay), with the IK grip."""
    A, b = cb.A, cb.b
    top_t = A.alloc(512, 320, rough=0.4)
    ins.paint_guitar_top(top_t, wood, rosette, accent)
    wood_t = A.alloc(256, 256, rough=0.45)
    tx.wood(wood_t, back_wood, seed=14)
    wood_t.finish()
    tiles = dict(top=top_t, wood=wood_t)
    cz = b.chest_z
    cy = b.chest[1]
    if on_back:
        back_M = basis((0.03, cy + 0.13 * scale, cz - 0.07 * scale), (-0.42, 0.05, 0.9), (0, 1, 0))
        gb, _ = ins.guitar(tiles, sw, scale, "Prop_GuitarBack", back_M, ornate=ornate)
        cb.add(gb, "chest")
    along = Vector((math.cos(D(angle)), 0.12, math.sin(D(angle))))
    out = Vector((0, -1, 0.25))
    origin = Vector((-0.055 * scale, -(cy + 0.1 * scale), cz - 0.1 * scale))
    gp, facts = ins.guitar(tiles, sw, scale, "Prop_GuitarPlay", basis(origin, along, out), ornate=ornate)
    cb.add(gp, "chest")
    A_ = along.normalized()
    O_ = (out - A_ * out.dot(A_)).normalized()
    grip = am.Grip("chest", origin, A_, O_)
    neck_len = facts["neck_end"] - facts["neck_start"]

    def clip(sk):
        return am.play_guitar(cb.p, sk, grip, neck_len=neck_len * 0.8, strum_at=facts["soundhole"] + 0.02, neck_start=facts["neck_start"], tempo=tempo)

    return clip


def trouser_leg(cb, side, tile, hem_r=0.09, offset=0.006, rows=12, n=20, name=None):
    """A loose trouser leg: a tube around the hip→ankle axis that hugs the thigh and flares to `hem_r`."""
    b = cb.b
    a = b.hip_j(side) + Vector((side * 0.012, 0, 0.06))
    e = b.ankle_j(side) + Vector((0, 0, 0.02))
    axis = (e - a).normalized()
    ref = Vector((0, -1, 0))
    ref = (ref - axis * ref.dot(axis)).normalized()
    side_v = axis.cross(ref).normalized()
    bm = bmesh.new()
    uvl = uv_layer(bm)
    grid = []
    for j in range(rows + 1):
        t = j / rows
        c = a.lerp(e, t)
        row = []
        for i in range(n):
            ang = 2 * math.pi * i / n
            d = ref * math.cos(ang) + side_v * math.sin(ang)
            br = gm.surface_radius(cb.body_bvh, c, axis, ang, ref, 0.05)
            r = max(br + offset, br + offset + (hem_r - br) * t ** 1.4)
            row.append(bm.verts.new(c + d * r))
        grid.append(row)
    for j in range(rows):
        for i in range(n):
            f = bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][(i + 1) % n], grid[j][(i + 1) % n]))
            for lp, (u, v) in zip(f.loops, [(i / n, 1 - j / rows), (i / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - j / rows)]):
                lp[uvl].uv = tile.uv(u, v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name or ("TrouserLeg" + (".L" if side > 0 else ".R")), bm)
    _solidify(o, 0.004)
    x = ".L" if side > 0 else ".R"
    cb.add(o, ("tagfn", lambda co, x=x: "thigh" + x if co.z > b.knee_j(1).z else "shin" + x))
    return o


def peaked_cap(cb, band_tile, top_uv, visor_uv, z=0.3, r=0.47, top_r=0.56, tilt=(0.0, 0.0), name="Cap"):
    """Uniform cap: banded crown, a wide soft top and a glossy visor."""
    H, c = cb.b.head, cb.b.hc
    mb = ins.MB()
    base = c + Vector((0, 0.02 * H, z * H))
    mb.cylinder(base, base + Vector((0, 0, 0.17 * H)), r * H, r * H * 1.03, 24, None, caps=False, tile=band_tile)
    mb.sphere(base + Vector((0, 0.03 * H, 0.2 * H)), 1.0, top_uv, segs=20, scale=(top_r * H, top_r * H * 1.04, 0.1 * H))
    mb.sphere(base + Vector((0, -r * H * 0.95, 0.0)), 1.0, visor_uv, segs=16, scale=(0.34 * H, 0.22 * H, 0.025 * H))
    o = mb.obj(name)
    R = Matrix.Rotation(D(tilt[0]), 4, "X") @ Matrix.Rotation(D(tilt[1]), 4, "Y")
    o.data.transform(Matrix.Translation(c) @ R @ Matrix.Translation(-c))
    cb.add(o, "head")
    return o
