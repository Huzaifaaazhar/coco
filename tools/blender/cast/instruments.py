"""
Instruments and hand props, modelled in a canonical frame and placed with a
4x4 matrix. Canonical frames:

* guitar:    body centre at origin, neck along +X, soundboard facing -Y.
* accordion: centre at origin, ends along ±X, keyboard side facing -Y.
* trumpet:   mouthpiece at origin, bell along -Y (away from the player), valves up +Z.
* drum:      centre at origin, heads facing ±Z (played from above).
* lantern:   hanging ring at origin, body below (-Z).

Painted parts (wood grain, rosettes, punched tin, embroidery-like inlay) go
into tiles of the character atlas; metal parts use metal swatches.
"""

from __future__ import annotations

import math

import bmesh
from mathutils import Matrix, Vector

from .kit import Tile, mesh_obj, shade_smooth, uv_layer
from . import textiles as tx

D = math.radians


class MB:
    """Tiny mesh builder with per-face UVs."""

    def __init__(self):
        self.bm = bmesh.new()
        self.uvl = uv_layer(self.bm)

    def face(self, pts, uvs):
        vs = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vs)
        for lp, uv in zip(f.loops, uvs):
            lp[self.uvl].uv = uv
        return f

    def spot(self, faces, uv):
        for f in faces:
            for lp in f.loops:
                lp[self.uvl].uv = uv

    def cylinder(self, a, b, r0, r1=None, segs=12, uv=None, caps=True, tile: Tile | None = None):
        a, b = Vector(a), Vector(b)
        r1 = r0 if r1 is None else r1
        ax = (b - a).normalized()
        ref = Vector((0, 0, 1)) if abs(ax.z) < 0.9 else Vector((1, 0, 0))
        u = ax.cross(ref).normalized()
        v = ax.cross(u)
        ra, rb = [], []
        for i in range(segs):
            t = 2 * math.pi * i / segs
            d = u * math.cos(t) + v * math.sin(t)
            ra.append(self.bm.verts.new(a + d * r0))
            rb.append(self.bm.verts.new(b + d * r1))
        faces = []
        for i in range(segs):
            f = self.bm.faces.new((ra[i], ra[(i + 1) % segs], rb[(i + 1) % segs], rb[i]))
            faces.append(f)
            if tile:
                for lp, (uu, vv) in zip(f.loops, [(i / segs, 0), ((i + 1) / segs, 0), ((i + 1) / segs, 1), (i / segs, 1)]):
                    lp[self.uvl].uv = tile.uv(uu, vv)
        if caps:
            faces.append(self.bm.faces.new(ra[::-1]))
            faces.append(self.bm.faces.new(rb))
            if tile:
                self.spot(faces[-2:], tile.uv(0.5, 0.5))
        if uv is not None:
            self.spot(faces, uv)
        return faces

    def box(self, c, size, uv, rot: Matrix | None = None):
        c = Vector(c)
        sx, sy, sz = (s / 2 for s in size)
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        for v in res["verts"]:
            p = Vector((v.co.x * sx * 2, v.co.y * sy * 2, v.co.z * sz * 2))
            v.co = c + (rot @ p if rot else p)
        faces = {f for v in res["verts"] for f in v.link_faces}
        self.spot(faces, uv)
        return list(faces)

    def sphere(self, c, r, uv, segs=10, scale=(1, 1, 1)):
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=segs, v_segments=max(4, segs // 2), radius=r)
        for v in res["verts"]:
            v.co = Vector(c) + Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
        faces = {f for v in res["verts"] for f in v.link_faces}
        self.spot(faces, uv)
        return list(faces)

    def torus(self, c, axis, R, r, uv, segs=24, sides=6):
        c, axis = Vector(c), Vector(axis).normalized()
        ref = Vector((0, 0, 1)) if abs(axis.z) < 0.9 else Vector((1, 0, 0))
        u = axis.cross(ref).normalized()
        v = axis.cross(u)
        rings = []
        for i in range(segs):
            t = 2 * math.pi * i / segs
            d = u * math.cos(t) + v * math.sin(t)
            ring = []
            for k in range(sides):
                s = 2 * math.pi * k / sides
                ring.append(self.bm.verts.new(c + d * (R + r * math.cos(s)) + axis * r * math.sin(s)))
            rings.append(ring)
        faces = []
        for i in range(segs):
            for k in range(sides):
                faces.append(self.bm.faces.new((rings[i][k], rings[(i + 1) % segs][k], rings[(i + 1) % segs][(k + 1) % sides], rings[i][(k + 1) % sides])))
        self.spot(faces, uv)
        return faces

    def obj(self, name, M: Matrix | None = None, smooth=True):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        if M is not None:
            self.bm.transform(M)
        o = mesh_obj(name, self.bm)
        if smooth:
            shade_smooth(o)
        return o


# ---------------------------------------------------------------------------
# guitars
# ---------------------------------------------------------------------------


def _outline(L, lower, upper, waist, n=40):
    """Figure-eight body: half-widths along x in [-L/2, L/2]."""
    cl, cu = -L * 0.2, L * 0.24
    pts = []
    for i in range(n + 1):
        x = -L / 2 + L * i / n
        wl = math.sqrt(max(0.0, lower ** 2 - (x - cl) ** 2)) if abs(x - cl) < lower else 0.0
        wu = math.sqrt(max(0.0, upper ** 2 - (x - cu) ** 2)) if abs(x - cu) < upper else 0.0
        w = (wl ** 6 + wu ** 6) ** (1 / 6)
        w = max(w, waist * math.sin(math.pi * i / n) ** 0.6)
        pts.append((x, w))
    return pts


def paint_guitar_top(t: Tile, wood, rosette, accent, flowers=True):
    tx.wood(t, wood, n=26, seed=11, u_dir=True)
    # rosette ring around the soundhole (soundhole sits at u≈0.62)
    cu, cv = 0.63, 0.5
    for k, (r, col) in enumerate(((0.2, rosette), (0.17, accent), (0.145, rosette))):
        t.ellipse(cu, cv, r * 0.62, r, tx.C(col), 200)
    for k in range(16):
        a = 2 * math.pi * k / 16
        t.ellipse(cu + math.cos(a) * 0.105, cv + math.sin(a) * 0.17, 0.012, 0.02, tx.C(accent if k % 2 else "#F6E7C8"), 220)
    t.ellipse(cu, cv, 0.08, 0.13, (22, 14, 12), 60)
    if flowers:
        # painted vine around the lower bout
        for k in range(7):
            a = math.pi * (0.55 + k * 0.13)
            u = 0.3 + math.cos(a) * 0.22
            v = 0.5 + math.sin(a) * 0.4
            tx.flower(t, u, v, 0.05, (accent, "#FFD24A", rosette), aspect=0.62, rot=k)
            tx.leaf(t, u + 0.03, v - 0.03, 0.04, a, "#2E8C5A", aspect=0.62)
        for k in range(7):
            a = -math.pi * (0.55 + k * 0.13)
            u = 0.3 + math.cos(a) * 0.22
            v = 0.5 + math.sin(a) * 0.4
            tx.flower(t, u, v, 0.045, (rosette, "#FFD24A", accent), aspect=0.62, rot=k)
    t.ellipse(0.2, 0.5, 0.012, 0.16, tx.C("#3A2414"), 150)  # bridge shadow line
    t.finish()


def guitar(tiles, uvs, scale=1.0, name="Guitar", M=None, ornate=False):
    """tiles: dict(top=Tile, wood=Tile); uvs: dict(dark, metal, pearl, string, peg).
    Returns the object and grip facts in the canonical frame."""
    s = scale
    L, lower, upper, waist = 0.34 * s, 0.135 * s, 0.105 * s, 0.085 * s
    depth = 0.07 * s
    mb = MB()
    out = _outline(L, lower, upper, waist)
    top_t, wood_t = tiles["top"], tiles["wood"]
    # top + back plates as fans, side band
    for face_y, tile in ((-depth / 2, top_t), (depth / 2, wood_t)):
        ring = [(x, w) for x, w in out] + [(x, -w) for x, w in reversed(out[1:-1])]
        pts = [Vector((x, face_y, z)) for x, z in ring]
        uvs_ = [tile.uv(0.5 + x / L, 0.5 + z / (2 * lower)) for x, z in ring]
        f = mb.face(pts if face_y < 0 else pts[::-1], uvs_ if face_y < 0 else uvs_[::-1])
    ring = [(x, w) for x, w in out] + [(x, -w) for x, w in reversed(out[1:-1])]
    n = len(ring)
    for i in range(n):
        x0, z0 = ring[i]
        x1, z1 = ring[(i + 1) % n]
        mb.face(
            [Vector((x0, -depth / 2, z0)), Vector((x0, depth / 2, z0)), Vector((x1, depth / 2, z1)), Vector((x1, -depth / 2, z1))],
            [wood_t.uv(i / n, 0.1), wood_t.uv(i / n, 0.9), wood_t.uv((i + 1) / n, 0.9), wood_t.uv((i + 1) / n, 0.1)],
        )
    # binding (decorative edge) on the top
    for i in range(n):
        x0, z0 = ring[i]
        x1, z1 = ring[(i + 1) % n]
        c0 = Vector((x0, -depth / 2 - 0.0015, z0))
        c1 = Vector((x1, -depth / 2 - 0.0015, z1))
        k0 = Vector((x0 * 0.965, -depth / 2 - 0.0015, z0 * 0.94))
        k1 = Vector((x1 * 0.965, -depth / 2 - 0.0015, z1 * 0.94))
        mb.face([c0, c1, k1, k0], [uvs["pearl"]] * 4)
    # neck, fretboard, frets, headstock
    neck_len = 0.26 * s
    x0 = L / 2 - 0.01 * s
    x1 = x0 + neck_len
    nw0, nw1 = 0.026 * s, 0.022 * s
    mb.face([Vector((x0, -depth / 2 + 0.004, -nw0)), Vector((x1, -depth / 2 + 0.006, -nw1)), Vector((x1, -depth / 2 + 0.006, nw1)), Vector((x0, -depth / 2 + 0.004, nw0))], [uvs["dark"]] * 4)
    for (y0, y1) in ((-depth / 2 + 0.004, depth / 2 - 0.02 * s),):
        for z in (-1, 1):
            mb.face(
                [Vector((x0, y0, z * nw0)), Vector((x0, y1, z * nw0 * 0.8)), Vector((x1, y1 * 0.6, z * nw1 * 0.8)), Vector((x1, y0, z * nw1))][:: (1 if z > 0 else -1)],
                [wood_t.uv(0.2, 0.2), wood_t.uv(0.2, 0.8), wood_t.uv(0.8, 0.8), wood_t.uv(0.8, 0.2)],
            )
        mb.face([Vector((x0, y1, -nw0 * 0.8)), Vector((x1, y1 * 0.6, -nw1 * 0.8)), Vector((x1, y1 * 0.6, nw1 * 0.8)), Vector((x0, y1, nw0 * 0.8))][::-1], [wood_t.uv(0.3, 0.3)] * 4)
    fb_y = -depth / 2 - 0.004 * s
    mb.box(((x0 + x1) / 2 - 0.02 * s, fb_y, 0), (neck_len + 0.04 * s, 0.006 * s, nw0 * 1.95), uvs["dark"])
    for k in range(9):
        fx = x1 - neck_len * (1 - 0.5 ** ((k + 1) / 3.0)) * 1.6
        if fx < x0 - 0.02 * s:
            break
        mb.box((fx, fb_y - 0.0035 * s, 0), (0.0018 * s, 0.002 * s, nw0 * 1.9), uvs["metal"])
    for k in (3, 5, 7):
        fx = x1 - neck_len * (1 - 0.5 ** ((k + 0.5) / 3.0)) * 1.6
        mb.sphere((fx, fb_y - 0.0034 * s, 0), 0.003 * s, uvs["pearl"], segs=6, scale=(1, 0.4, 1))
    # headstock (flared, tipped back) with crest and pegs
    hx0 = x1
    hl = 0.11 * s
    tip = Matrix.Rotation(D(-12), 3, "Z")
    hs = [Vector((0, 0, -0.026 * s)), Vector((hl * 0.85, 0, -0.034 * s)), Vector((hl, 0, -0.018 * s)), Vector((hl * 1.08, 0, 0)), Vector((hl, 0, 0.018 * s)), Vector((hl * 0.85, 0, 0.034 * s)), Vector((0, 0, 0.026 * s))]
    for y in (-0.006 * s, 0.008 * s):
        pts = [Vector((hx0, -depth / 2 + 0.004 + y, 0)) + tip @ p for p in hs]
        mb.face(pts if y < 0 else pts[::-1], [wood_t.uv(0.5 + p.x / (hl * 2.2), 0.5 + p.z / 0.08) for p in (hs if y < 0 else hs[::-1])])
    for k in range(len(hs)):
        a, b = hs[k], hs[(k + 1) % len(hs)]
        pa = Vector((hx0, -depth / 2 + 0.004, 0)) + tip @ a
        pb = Vector((hx0, -depth / 2 + 0.004, 0)) + tip @ b
        mb.face([pa + Vector((0, -0.006 * s, 0)), pb + Vector((0, -0.006 * s, 0)), pb + Vector((0, 0.008 * s, 0)), pa + Vector((0, 0.008 * s, 0))], [uvs["dark"]] * 4)
    for k in range(3):
        for z in (-1, 1):
            px = hx0 + (0.025 + 0.03 * k) * s
            c = Vector((px, -depth / 2 + 0.004, 0)) + tip @ Vector((0.025 * s + 0.03 * k * s - (px - hx0), 0, 0)) * 0
            base = Vector((hx0, -depth / 2 + 0.006, 0)) + tip @ Vector(((0.025 + 0.03 * k) * s, 0, z * 0.024 * s))
            mb.cylinder(base, base + tip @ Vector((0, 0, z * 0.028 * s)), 0.004 * s, 0.004 * s, 6, uvs["metal"])
            mb.sphere(base + tip @ Vector((0, 0, z * 0.034 * s)), 0.008 * s, uvs["peg"], segs=8, scale=(1, 0.45, 0.8))
    if ornate:
        crest = Vector((hx0, -depth / 2 + 0.004, 0)) + tip @ Vector((hl * 1.1, 0, 0))
        mb.sphere(crest, 0.013 * s, uvs["pearl"], segs=10, scale=(0.7, 0.5, 1.2))
    # bridge + strings
    bx = -L * 0.2
    mb.box((bx, -depth / 2 - 0.004 * s, 0), (0.016 * s, 0.008 * s, 0.09 * s), uvs["dark"])
    nut_x = x1
    for k in range(5):
        z = (-0.012 + 0.006 * k) * s
        mb.cylinder((bx, -depth / 2 - 0.009 * s, z * 1.6), (nut_x, fb_y - 0.0045 * s, z), 0.0007 * s, 0.0007 * s, 4, uvs["string"], caps=False)
    if ornate:
        # inlaid border flowers on the lower bout edge (raised studs)
        for k in range(12):
            a = math.pi * (0.62 + 0.065 * k)
            x = -L * 0.2 + math.cos(a) * lower * 0.86
            z = math.sin(a) * lower * 0.86
            mb.sphere((x, -depth / 2 - 0.002, z), 0.0045 * s, uvs["pearl"], segs=6, scale=(1, 0.35, 1))
            mb.sphere((x, -depth / 2 - 0.002, -z), 0.0045 * s, uvs["pearl"], segs=6, scale=(1, 0.35, 1))
    o = mb.obj(name, M)
    facts = dict(neck_start=x0, neck_end=x1, soundhole=L * 0.13, bridge=bx, depth=depth, length=x1 + hl)
    return o, facts


# ---------------------------------------------------------------------------
# accordion (three parts so the bellows can stretch between two bones)
# ---------------------------------------------------------------------------


def paint_accordion(t_grille: Tile, t_bellows: Tile, body, trim, bellows):
    t = t_grille
    t.rect(0, 0, 1, 1, tx.C(body), 140)
    for k in range(6):
        for j in range(4):
            t.ellipse(0.15 + k * 0.14, 0.2 + j * 0.2, 0.035, 0.05, tx.C("#2A1A16"), 60)
    tx.band_steps(t, 0.93, 0.08, trim, n=6)
    tx.band_steps(t, 0.07, 0.08, trim, n=6)
    tx.flower(t, 0.5, 0.5, 0.18, (trim, "#FFD24A", "#F6E7C8"), aspect=1.0, kind="rose")
    t.finish()
    b = t_bellows
    b.rect(0, 0, 1, 1, tx.C(bellows), 128)
    for k in range(14):
        u = k / 14
        b.rect(u, 0, u + 1 / 28, 1, tx.C(tx.shade(bellows, 0.7)), 90)
        b.rect(u + 1 / 28 - 0.004, 0, u + 1 / 28 + 0.004, 1, tx.C("#F6E7C8"), 200)
    b.finish()


def accordion(tiles, uvs, scale=1.0):
    """Returns (left_end, bellows, right_end) objects in the canonical frame."""
    s = scale
    w, h, d = 0.06 * s, 0.3 * s, 0.17 * s
    half = 0.16 * s
    parts = []
    for side in (1, -1):
        mb = MB()
        cx = side * (half - w / 2 + 0.03 * s)
        f = mb.box((cx, 0, 0), (w, d, h), uvs["body"])
        # front grille
        mb.face(
            [Vector((cx - w / 2, -d / 2 - 0.002, -h / 2 + 0.02)), Vector((cx + w / 2, -d / 2 - 0.002, -h / 2 + 0.02)), Vector((cx + w / 2, -d / 2 - 0.002, h / 2 - 0.02)), Vector((cx - w / 2, -d / 2 - 0.002, h / 2 - 0.02))],
            [tiles["grille"].uv(0, 0), tiles["grille"].uv(1, 0), tiles["grille"].uv(1, 1), tiles["grille"].uv(0, 1)],
        )
        # keys (treble side) / buttons (bass side)
        if side < 0:
            for k in range(9):
                mb.box((cx - w / 2 - 0.008 * s, -d * 0.1, -h / 2 + 0.03 * s + k * 0.027 * s), (0.012 * s, d * 0.55, 0.02 * s), uvs["ivory"])
        else:
            for k in range(5):
                for j in range(3):
                    mb.sphere((cx + w / 2 + 0.003, -d * 0.25 + j * 0.03 * s, -h / 2 + 0.06 * s + k * 0.04 * s), 0.007 * s, uvs["ivory"], segs=6)
        for zc in (-h / 2, h / 2):
            mb.box((cx, 0, zc), (w * 1.04, d * 1.04, 0.008 * s), uvs["metal"])
        parts.append(mb.obj("Acc_End_" + ("L" if side > 0 else "R")))
    mb = MB()
    folds = 9
    rings = []
    inner = half - w + 0.03 * s
    for k in range(folds * 2 + 1):
        x = -inner + 2 * inner * k / (folds * 2)
        g = 0.92 if k % 2 else 1.0
        rings.append([Vector((x, yy * g, zz * g)) for yy, zz in ((-d / 2, -h / 2), (d / 2, -h / 2), (d / 2, h / 2), (-d / 2, h / 2))])
    for k in range(len(rings) - 1):
        for e in range(4):
            a, b = rings[k][e], rings[k][(e + 1) % 4]
            c, dd = rings[k + 1][(e + 1) % 4], rings[k + 1][e]
            u0, u1 = k / (len(rings) - 1), (k + 1) / (len(rings) - 1)
            mb.face([a, dd, c, b], [tiles["bellows"].uv(u0, 0.1), tiles["bellows"].uv(u1, 0.1), tiles["bellows"].uv(u1, 0.9), tiles["bellows"].uv(u0, 0.9)])
    bel = mb.obj("Acc_Bellows", smooth=False)
    return parts[0], bel, parts[1], dict(inner=inner, half=half)


# ---------------------------------------------------------------------------
# trumpet, drum, lantern, baton, spectacles
# ---------------------------------------------------------------------------


def trumpet(uvs, scale=1.0, name="Trumpet", M=None):
    s = scale
    mb = MB()
    brass, dark = uvs["metal"], uvs["dark"]
    mb.cylinder((0, 0, 0), (0, -0.02 * s, 0), 0.008 * s, 0.006 * s, 10, brass)  # mouthpiece cup
    mb.cylinder((0, -0.02 * s, 0), (0, -0.16 * s, -0.01 * s), 0.005 * s, 0.006 * s, 10, brass)
    # valve block
    for k in range(3):
        y = -0.12 * s - k * 0.024 * s
        mb.cylinder((0, y, -0.045 * s), (0, y, 0.03 * s), 0.009 * s, 0.009 * s, 10, brass)
        mb.cylinder((0, y, 0.03 * s), (0, y, 0.045 * s), 0.004 * s, 0.004 * s, 8, brass)
        mb.sphere((0, y, 0.05 * s), 0.008 * s, uvs["pearl"], segs=8, scale=(1, 1, 0.45))
    # lead pipe loop under the valves and the bell pipe forward
    mb.cylinder((0, -0.16 * s, -0.01 * s), (0, -0.23 * s, -0.035 * s), 0.006 * s, 0.006 * s, 10, brass)
    mb.cylinder((0, -0.23 * s, -0.035 * s), (0, -0.1 * s, -0.06 * s), 0.006 * s, 0.006 * s, 10, brass)
    mb.cylinder((0, -0.1 * s, -0.06 * s), (0, -0.07 * s, -0.035 * s), 0.006 * s, 0.006 * s, 10, brass)
    mb.cylinder((0, -0.16 * s, 0.0), (0, -0.30 * s, 0.0), 0.007 * s, 0.012 * s, 12, brass)
    mb.cylinder((0, -0.30 * s, 0.0), (0, -0.37 * s, 0.0), 0.012 * s, 0.035 * s, 16, brass, caps=False)
    mb.cylinder((0, -0.37 * s, 0.0), (0, -0.385 * s, 0.0), 0.035 * s, 0.06 * s, 16, brass, caps=False)
    mb.cylinder((0, -0.384 * s, 0.0), (0, -0.37 * s, 0.0), 0.058 * s, 0.02 * s, 16, dark, caps=False)
    return mb.obj(name, M), dict(valves=Vector((0, -0.144 * s, 0.0)))


def paint_drum(t: Tile, shell, rope, head):
    t.rect(0, 0, 1, 1, tx.C(shell), 128)
    t.noise(6, 2, 7)
    # rope tension zig-zag between hoops
    tx.band_zigzag(t, 0.5, 0.78, rope, n=10, w=3.5)
    tx.band_dots(t, 0.94, 0.03, "#F6E7C8", n=20)
    tx.band_dots(t, 0.06, 0.03, "#F6E7C8", n=20)
    t.finish()


def drum(tiles, uvs, scale=1.0, name="Drum", M=None):
    s = scale
    mb = MB()
    r, h = 0.17 * s, 0.2 * s
    mb.cylinder((0, 0, -h / 2), (0, 0, h / 2), r, r, 24, None, caps=False, tile=tiles["shell"])
    for z in (-h / 2, h / 2):
        mb.torus((0, 0, z), (0, 0, 1), r + 0.004 * s, 0.009 * s, uvs["hoop"], segs=24, sides=6)
    head_faces = []
    for z, sgn in ((h / 2 - 0.004, 1), (-h / 2 + 0.004, -1)):
        pts = [Vector((math.cos(2 * math.pi * i / 24) * r, math.sin(2 * math.pi * i / 24) * r, z)) for i in range(24)]
        mb.face(pts if sgn > 0 else pts[::-1], [uvs["head"]] * 24)
    return mb.obj(name, M)


def paint_tin(t: Tile, tin, glow):
    t.rect(0, 0, 1, 1, tx.C(tin), 140)
    t.noise(5, 1, 3)
    em = t.a.emissive_layer()
    from PIL import ImageDraw

    d = ImageDraw.Draw(em)
    # punched star + flower pattern lets the candle light through
    for j in range(6):
        for k in range(10):
            u = (k + 0.5 + (0.5 if j % 2 else 0)) / 10
            v = 0.12 + j * 0.15
            r = 0.012
            t.ellipse(u, v, r, r * 1.6, tx.C(glow), 60)
            box = [t.X(u - r), t.Y(v + r * 1.6), t.X(u + r), t.Y(v - r * 1.6)]
            d.ellipse(box, fill=tx.C(glow))
    t.finish()


def lantern(tiles, uvs, scale=1.0, name="Lantern", M=None):
    s = scale
    mb = MB()
    mb.torus((0, 0, 0), (1, 0, 0), 0.02 * s, 0.003 * s, uvs["metal"], segs=12, sides=4)
    mb.cylinder((0, 0, -0.02 * s), (0, 0, -0.06 * s), 0.01 * s, 0.07 * s, 8, uvs["metal"])  # roof cone
    mb.cylinder((0, 0, -0.06 * s), (0, 0, -0.2 * s), 0.06 * s, 0.06 * s, 8, None, caps=False, tile=tiles["tin"])
    mb.cylinder((0, 0, -0.2 * s), (0, 0, -0.215 * s), 0.065 * s, 0.065 * s, 8, uvs["metal"])
    mb.sphere((0, 0, -0.13 * s), 0.03 * s, uvs["flame"], segs=8, scale=(0.8, 0.8, 1.3))
    return mb.obj(name, M)


def baton(uvs, length=0.38, name="Baton", M=None):
    mb = MB()
    mb.cylinder((0, 0, 0), (0, 0, -0.06), 0.009, 0.007, 8, uvs["cork"])
    mb.cylinder((0, 0, -0.06), (0, 0, -length), 0.0035, 0.0015, 6, uvs["ivory"])
    return mb.obj(name, M)


def spectacles(uvs, centre, eye_dx, r, name="Specs", round_=True, chain=False, M=None):
    mb = MB()
    c = Vector(centre)
    for sgn in (1, -1):
        mb.torus(c + Vector((sgn * eye_dx, 0, 0)), (0, 1, 0), r, r * 0.09, uvs["metal"], segs=20, sides=4)
        mb.cylinder(c + Vector((sgn * (eye_dx + r), 0, 0)), c + Vector((sgn * (eye_dx + r * 1.4), r * 3.2, 0.004)), r * 0.07, r * 0.07, 4, uvs["metal"], caps=False)
    mb.cylinder(c + Vector((eye_dx - r, 0, 0.003)), c + Vector((-eye_dx + r, 0, 0.003)), r * 0.07, r * 0.07, 4, uvs["metal"], caps=False)
    return mb.obj(name, M)
