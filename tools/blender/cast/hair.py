"""
Stylised hair: a sculpted volume that hugs the scalp (metaballs sampled from
the head surface inside a hairline, plus style lobes), and tapered, pointed
strand clumps for the silhouette (fringe, cowlicks, wisps, braids).

UVs run along the strands: the volume uses a spherical projection from the
crown (u = around, v = down), clumps use u = around their section, v = along
their length, both into a streaked hair tile.
"""

from __future__ import annotations

import math

import bmesh
from mathutils import Matrix, Vector

from .kit import Sculpt, Tile, mesh_obj, rng, shade, uv_layer

D = math.radians


def hairline_mask(b, front=0.2, temple=0.06, ear=0.02, back=-0.3, part=None):
    """Returns f(p)->bool: is this head-surface point under the hair?
    Lines are heights (in head units) at azimuths 0 (front), 60, 100, 180 deg."""
    H = b.head
    c = b.hc
    keys = [(0, front), (60, temple), (100, ear), (140, back * 0.6), (180, back)]

    def zline(deg):
        deg = abs(deg)
        for (a0, z0), (a1, z1) in zip(keys, keys[1:]):
            if a0 <= deg <= a1:
                t = (deg - a0) / (a1 - a0)
                t = t * t * (3 - 2 * t)
                return z0 + (z1 - z0) * t
        return keys[-1][1]

    def inside(p):
        q = p - c
        az = math.degrees(math.atan2(q.x, -q.y))  # 0 front, ±180 back
        return q.z / H > zline(az)

    return inside


def scalp_samples(head_obj, mask, step=1):
    pts = []
    me = head_obj.data
    for i, v in enumerate(me.vertices):
        if i % step:
            continue
        p = head_obj.matrix_world @ v.co
        if mask(p):
            pts.append((p, (head_obj.matrix_world.to_3x3() @ v.normal).normalized()))
    return pts


class HairBuilder:
    def __init__(self, b, head_obj, name="Hair", res=None):
        self.b = b
        self.H = b.head
        self.c = b.hc
        self.head = head_obj
        self.sc = Sculpt(name, res=res or self.H * 0.025)
        self.clumps: list = []

    # ---- volume --------------------------------------------------------
    def volume(self, mask, thick=0.05, top_boost=0.5, back_boost=0.2, step=2, inset=0.35):
        """Balls centred slightly inside the scalp so the outer surface sits `thick` (H) above it."""
        H = self.H
        for p, n in scalp_samples(self.head, mask, step):
            q = (p - self.c) / H
            t = thick * (1 + top_boost * max(0.0, q.z) * 2 + back_boost * max(0.0, q.y) * 2)
            r = t * H * (1 + inset)
            self.sc.ball(p - n * (r * inset * 0.9), r, "vol")
        return self

    def lobe(self, centre, semi, rot=None):
        H = self.H
        self.sc.ellipsoid(self.c + Vector(centre) * H, tuple(s * H for s in semi), "vol", rot=rot)
        return self

    def carve(self, centre, semi):
        H = self.H
        self.sc.ellipsoid(self.c + Vector(centre) * H, tuple(s * H for s in semi), "cut", neg=True)
        return self

    def build_volume(self, faces=2200):
        return self.sc.build(faces=faces, symmetric=False)

    # ---- clumps --------------------------------------------------------
    def clump(self, pts, width, thick_ratio=0.45, root=0.6, tip=0.0, belly=0.3, curl=None, flat_up=None, segs=10, sides=6):
        """A tapered lens-section lock along a Catmull-Rom path (points in head units around the head centre)."""
        P = [self.c + Vector(p) * self.H for p in pts]
        self.clumps.append((P, width * self.H, thick_ratio, root, tip, belly, flat_up, segs, sides))
        return self

    def build_clumps(self, tile: Tile, name="HairClumps"):
        bm = bmesh.new()
        uvl = uv_layer(bm)
        for P, w, tr, root, tip, belly, flat_up, segs, sides in self.clumps:
            path = _catmull(P, segs)
            n = len(path)
            frames = _frames(path, self.c, flat_up)
            rings = []
            for i, (p, (tan, nrm, side)) in enumerate(zip(path, frames)):
                t = i / (n - 1)
                prof = root + (1 - root) * min(1.0, t / max(1e-3, belly))
                prof = prof if t <= belly else (1 - (t - belly) / (1 - belly)) ** 0.8 * (1 - tip) + tip
                r = w * prof
                if i == n - 1 and tip <= 0:
                    rings.append([bm.verts.new(p)])
                    continue
                ring = []
                for k in range(sides):
                    a = 2 * math.pi * k / sides
                    ring.append(bm.verts.new(p + side * (math.cos(a) * r) + nrm * (math.sin(a) * r * tr)))
                rings.append(ring)
            for i in range(n - 1):
                A, B = rings[i], rings[i + 1]
                for k in range(sides):
                    if len(B) == 1:
                        f = bm.faces.new((A[k], A[(k + 1) % sides], B[0]))
                    else:
                        f = bm.faces.new((A[k], A[(k + 1) % sides], B[(k + 1) % sides], B[k]))
                    for lp, (uu, vv) in zip(
                        f.loops,
                        [(k / sides, i / (n - 1)), ((k + 1) / sides, i / (n - 1)), ((k + 1) / sides, (i + 1) / (n - 1)), (k / sides, (i + 1) / (n - 1))],
                    ):
                        lp[uvl].uv = tile.uv(uu, 1 - vv)
            if len(rings[0]) > 2:
                cap = bm.faces.new(rings[0][::-1])
                for lp in cap.loops:
                    lp[uvl].uv = tile.uv(0.5, 0.95)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        o = mesh_obj(name, bm)
        from .kit import shade_smooth

        shade_smooth(o)
        return o


def uv_hair_volume(obj, centre, tile: Tile, turns=3.0):
    """Spherical projection from the crown: u around (repeated), v from crown down."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uvl = uv_layer(bm)
    for f in bm.faces:
        us = []
        for lp in f.loops:
            q = lp.vert.co - centre
            az = math.atan2(q.x, -q.y)
            pol = math.acos(max(-1, min(1, q.z / max(1e-6, q.length))))
            us.append([(az / (2 * math.pi) + 0.5) * turns, pol / math.pi])
        if max(u for u, _ in us) - min(u for u, _ in us) > turns * 0.5:
            for uv in us:
                if uv[0] < turns * 0.5:
                    uv[0] += turns
        for lp, (u, v) in zip(f.loops, us):
            lp[uvl].uv = tile.uv((u % turns) / turns if u < turns else min(1.06, u / turns), 1 - min(1, v * 1.4))
    bm.to_mesh(obj.data)
    bm.free()


def paint_hair(t: Tile, base, light=None, dark=None, seed=4, streaks=90):
    """Long streaks: dark roots, warm mid highlight band, slight tip lift."""
    r = rng(seed)
    base_c = base
    light = light or shade(base, 1.6)
    dark = dark or shade(base, 0.55)
    t.rect(0, 0, 1, 1, base_c if isinstance(base_c, tuple) else _c(base_c), 128)
    for i in range(streaks):
        u = r.random()
        col = shade(base, 0.65 + r.random() * 0.7)
        w = 0.6 + r.random() * 1.8
        pts = []
        for k in range(12):
            v = k / 11
            pts.append((u + 0.01 * math.sin(v * 5 + i), v))
        t.line(pts, col, w, 100 + int(r.random() * 80))
    # highlight band (anisotropic sheen)
    for i in range(60):
        u = r.random()
        v0 = 0.55 + 0.08 * math.sin(u * 18)
        t.line([(u, v0 - 0.06), (u + 0.004, v0 + 0.06)], light, 0.8 + r.random(), 170)
    # darker roots at the top (v=1 is the root end for clumps; volume maps crown to v=1 as well)
    for k in range(10):
        v = 1 - k * 0.012
        t.rect(0, v - 0.012, 1, v, shade(base, 0.55 + k * 0.04), None)
    t.finish()


def _c(h):
    from .kit import hex_rgb

    return hex_rgb(h)


def _catmull(P, segs):
    if len(P) == 2:
        return [P[0].lerp(P[1], i / segs) for i in range(segs + 1)]
    pts = [P[0] * 2 - P[1]] + list(P) + [P[-1] * 2 - P[-2]]
    out = []
    per = max(2, segs // (len(P) - 1))
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for k in range(per):
            t = k / per
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-1])
    return out


def _frames(path, centre, flat_up=None):
    out = []
    for i, p in enumerate(path):
        tan = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        up = Vector(flat_up) if flat_up else (p - centre).normalized()
        nrm = (up - tan * up.dot(tan))
        if nrm.length < 1e-4:
            nrm = Vector((0, 0, 1)) - tan * tan.z
        nrm.normalize()
        side = tan.cross(nrm).normalized()
        out.append((tan, nrm, side))
    return out


def braid(hb: HairBuilder, pts, width, lobes=10, ribbon=None, centre=None):
    """Three-strand braid: alternating tilted lobes along a path (head units)."""
    P = _catmull([hb.c + Vector(p) * hb.H for p in pts], lobes * 2)
    n = len(P)
    for i in range(0, n - 1, 2):
        t = i / (n - 1)
        a, b2 = P[i], P[min(i + 2, n - 1)]
        mid = (a + b2) / 2
        tan = (b2 - a).normalized()
        # lobes alternate across the braid while lying on the scalp (never sticking up off it)
        out = (mid - (centre if centre is not None else hb.c)).normalized()
        side = tan.cross(out)
        if side.length < 0.1:
            side = Vector((1, 0, 0))
        side.normalize()
        w = width * hb.H * (1 - 0.55 * t)
        off = side * (w * 0.35 * (1 if (i // 2) % 2 else -1))
        ax = (tan + side * (0.6 if (i // 2) % 2 else -0.6)).normalized()
        q = Matrix((ax, out.cross(ax).normalized(), out)).transposed().to_quaternion() if abs(ax.dot(out)) < 0.95 else Vector((1, 0, 0)).rotation_difference(ax)
        hb.sc.ellipsoid(mid + off, ((b2 - a).length * 0.75, w * 0.5, w * 0.36), "vol", rot=q)
    return P[-1]
