"""
Hand-painted textile library for the cast atlases: woven grounds, embroidered
flowers with satin-stitch direction, vines, stepped and zig-zag bands, dotted
and scalloped trims, woven stripes, knit ribs, lace edges, leather and wood.

Every motif writes colour *and* height (threads are raised), so the normal map
generated from the height makes embroidery catch the light in game.
Motifs are generic folk-craft vocabulary composed for this game; none is a
copy of a specific garment, brand or film costume.
"""

from __future__ import annotations

import math

from .kit import Tile, hex_rgb, mix, shade

RAISED = 215
SUNK = 95


def C(c):
    return hex_rgb(c) if isinstance(c, str) else c


def fabric(t: Tile, base, grain=7, scale=3, seed=0):
    t.rect(0, 0, 1, 1, C(base), 128)
    t.noise(grain, scale, seed)


def stripes(t: Tile, bands, u_dir=False):
    """bands: [(v0, v1, colour)] horizontal (or vertical if u_dir) woven stripes."""
    for v0, v1, col in bands:
        if u_dir:
            t.rect(v0, 0, v1, 1, C(col), 140)
        else:
            t.rect(0, v0, 1, v1, C(col), 140)


def _ellipse_chords(cx, cy, a, b, ang, n):
    """Parallel chords across a rotated ellipse (satin stitches)."""
    ca, sa = math.cos(ang), math.sin(ang)
    out = []
    for i in range(n):
        x = -a + (2 * a) * (i + 0.5) / n
        h = b * math.sqrt(max(0.0, 1 - (x / a) ** 2))
        p1 = (x, -h)
        p2 = (x, h)
        out.append([(cx + p[0] * ca - p[1] * sa, cy + p[0] * sa + p[1] * ca) for p in (p1, p2)])
    return out


def petal(t: Tile, u, v, length, width, ang, col, aspect=1.0, stitch=True):
    """One satin-stitched petal pointing along `ang` from (u,v). aspect = tile w/h in metres."""
    cx = u + math.cos(ang) * length * 0.5 / aspect
    cy = v + math.sin(ang) * length * 0.5
    pts = []
    for k in range(18):
        th = 2 * math.pi * k / 18
        x = math.cos(th) * length * 0.5
        y = math.sin(th) * width * 0.5 * (1 - 0.25 * math.cos(th))
        pts.append((cx + (x * math.cos(ang) - y * math.sin(ang)) / aspect, cy + x * math.sin(ang) + y * math.cos(ang)))
    t.poly(pts, C(col), RAISED)
    if stitch:
        light = shade(col, 1.18)
        dark = shade(col, 0.82)
        for i, (p1, p2) in enumerate(_ellipse_chords(0, 0, length * 0.46, width * 0.44, 0, 7)):
            q = []
            for x, y in (p1, p2):
                q.append((cx + (x * math.cos(ang) - y * math.sin(ang)) / aspect, cy + x * math.sin(ang) + y * math.cos(ang)))
            t.line(q, light if i % 2 else dark, 1.0, RAISED + (12 if i % 2 else -12))


def flower(t: Tile, u, v, size, cols, petals=6, aspect=1.0, rot=0.0, kind="daisy"):
    """Embroidered flower. cols = (petal, inner/centre, accent)."""
    pc, cc, ac = cols[0], cols[1], cols[2] if len(cols) > 2 else cols[1]
    if kind == "marigold":
        # ruffled pompom: three rings of short petals
        for ring, (n, L, col) in enumerate(((14, size, pc), (10, size * 0.72, mix(C(pc), C(ac), 0.4)), (7, size * 0.45, ac))):
            for k in range(n):
                a = rot + 2 * math.pi * k / n + ring * 0.3
                petal(t, u, v, L, L * 0.55, a, col, aspect, stitch=ring == 0)
        t.ellipse(u, v, size * 0.16 / aspect, size * 0.16, C(cc), RAISED + 20)
        return
    if kind == "bell":
        for k in (-1, 0, 1):
            petal(t, u, v, size, size * 0.55, rot + math.pi / 2 + k * 0.5, pc, aspect)
        t.ellipse(u, v, size * 0.14 / aspect, size * 0.14, C(cc), RAISED)
        return
    for k in range(petals):
        a = rot + 2 * math.pi * k / petals
        petal(t, u, v, size, size * (0.62 if kind == "daisy" else 0.85), a, pc, aspect)
    if kind == "rose":
        for k in range(petals):
            a = rot + 2 * math.pi * (k + 0.5) / petals
            petal(t, u, v, size * 0.6, size * 0.5, a, ac, aspect)
    t.ellipse(u, v, size * 0.2 / aspect, size * 0.2, C(cc), RAISED + 20)
    for k in range(6):
        a = 2 * math.pi * k / 6
        t.ellipse(u + math.cos(a) * size * 0.1 / aspect, v + math.sin(a) * size * 0.1, size * 0.035 / aspect, size * 0.035, C(ac), RAISED + 30)


def leaf(t: Tile, u, v, size, ang, col, aspect=1.0):
    petal(t, u, v, size, size * 0.42, ang, col, aspect)
    t.line(
        [(u, v), (u + math.cos(ang) * size * 0.9 / aspect, v + math.sin(ang) * size * 0.9)],
        shade(col, 0.7),
        1.2,
        RAISED + 10,
    )


def vine(t: Tile, v, amp, col, leaf_col, n_waves=6, leaf_size=0.05, aspect=1.0, flowers=None, fsize=0.06, phase=0.0, u0=0.0, u1=1.0):
    """A wavy embroidered stem across the tile with leaves and optional flowers."""
    pts = []
    N = 120
    for i in range(N + 1):
        u = u0 + (u1 - u0) * i / N
        pts.append((u, v + amp * math.sin(2 * math.pi * n_waves * (u - u0) / (u1 - u0) + phase)))
    t.line(pts, C(col), 2.2, RAISED)
    for i in range(n_waves * 2):
        u = u0 + (u1 - u0) * (i + 0.25) / (n_waves * 2)
        y = v + amp * math.sin(2 * math.pi * n_waves * (u - u0) / (u1 - u0) + phase)
        ang = math.pi / 2 + (0.7 if i % 2 else -0.7) + (math.pi if i % 2 else 0)
        leaf(t, u, y, leaf_size, ang, leaf_col, aspect)
    if flowers:
        for i in range(n_waves):
            u = u0 + (u1 - u0) * (i + 0.75) / n_waves
            y = v + amp * math.sin(2 * math.pi * n_waves * (u - u0) / (u1 - u0) + phase)
            flower(t, u, y, fsize, flowers[i % len(flowers)], aspect=aspect, rot=i * 0.4, kind=("daisy", "rose", "marigold")[i % 3] if len(flowers) > 2 else "daisy")


def band_zigzag(t: Tile, v, h, col, n=24, w=2.5, ground=None):
    if ground:
        t.rect(0, v - h * 0.75, 1, v + h * 0.75, C(ground), 150)
    pts = [(i / (2 * n), v + (h * 0.5 if i % 2 else -h * 0.5)) for i in range(2 * n + 1)]
    t.line(pts, C(col), w, RAISED)


def band_dots(t: Tile, v, r, col, n=30, aspect=1.0, alt=None):
    for i in range(n):
        u = (i + 0.5) / n
        t.ellipse(u, v, r / aspect, r, C(alt if (alt and i % 2) else col), RAISED + 10)


def band_diamonds(t: Tile, v, h, cols, n=16, aspect=1.0, ground=None):
    if ground:
        t.rect(0, v - h * 0.6, 1, v + h * 0.6, C(ground), 150)
    for i in range(n):
        u = (i + 0.5) / n
        w = 0.5 / n
        col = cols[i % len(cols)]
        t.poly([(u - w, v), (u, v + h * 0.5), (u + w, v), (u, v - h * 0.5)], C(col), RAISED)
        t.poly([(u - w * 0.4, v), (u, v + h * 0.2), (u + w * 0.4, v), (u, v - h * 0.2)], C(shade(col, 1.35)), RAISED + 20)


def band_steps(t: Tile, v, h, col, n=12, ground=None):
    """Stepped fret band (generic interlocking step pattern)."""
    if ground:
        t.rect(0, v - h * 0.6, 1, v + h * 0.6, C(ground), 150)
    for i in range(n):
        u0 = i / n
        w = 1 / n
        s = h / 4
        pts = [
            (u0, v - h / 2),
            (u0 + w * 0.25, v - h / 2),
            (u0 + w * 0.25, v - h / 2 + s),
            (u0 + w * 0.5, v - h / 2 + s),
            (u0 + w * 0.5, v - h / 2 + 2 * s),
            (u0 + w * 0.75, v - h / 2 + 2 * s),
            (u0 + w * 0.75, v + h / 2),
            (u0 + w * 0.6, v + h / 2),
            (u0 + w * 0.6, v + h / 2 - s),
            (u0 + w * 0.35, v + h / 2 - s),
            (u0 + w * 0.35, v - h / 2 + 3 * s),
            (u0 + w * 0.1, v - h / 2 + 3 * s),
            (u0 + w * 0.1, v - h / 2 + s * 1.6),
            (u0, v - h / 2 + s * 1.6),
        ]
        t.poly(pts, C(col), RAISED)


def band_scallop(t: Tile, v, h, col, n=20, down=True, aspect=1.0, holes=None):
    """Scalloped lace/crochet edge."""
    for i in range(n):
        u = (i + 0.5) / n
        t.ellipse(u, v, 0.5 / n, h, C(col), RAISED)
        if holes:
            t.ellipse(u, v + (-h * 0.3 if down else h * 0.3), 0.18 / n, h * 0.3, C(holes), SUNK)
    t.rect(0, v, 1, v + (h if down else -h) * 0.0 + h * 0.4, C(col), RAISED)


def cross_stitch(t: Tile, u, v, cells, pattern, cols, cell_v=0.01, aspect=1.0):
    """pattern: list of strings; '.' empty, digits index cols."""
    cu = cell_v / aspect
    rows = len(pattern)
    for r, row in enumerate(pattern):
        for c, ch in enumerate(row):
            if ch == ".":
                continue
            x = u + (c - len(row) / 2) * cu
            y = v + (rows / 2 - r) * cell_v
            col = C(cols[int(ch)])
            t.line([(x, y), (x + cu, y + cell_v)], col, 1.2, RAISED)
            t.line([(x, y + cell_v), (x + cu, y)], col, 1.2, RAISED)


ROSETTE = [
    "...1...",
    "..101..",
    ".10201.",
    "1022201",
    ".10201.",
    "..101..",
    "...1...",
]
STAR = [
    "..0.0..",
    "...0...",
    "0.010.0",
    ".01210.",
    "0.010.0",
    "...0...",
    "..0.0..",
]


def knit(t: Tile, base, rib=40):
    fabric(t, base, grain=5, scale=2)
    for i in range(rib):
        u = (i + 0.5) / rib
        t.line([(u, 0), (u, 1)], shade(base, 0.86), 2.0, SUNK)
        t.line([(u + 0.25 / rib, 0), (u + 0.25 / rib, 1)], shade(base, 1.08), 1.0, RAISED - 30)


def leather(t: Tile, base, seed=1):
    t.rect(0, 0, 1, 1, C(base), 128)
    t.noise(9, 1, seed)


def wood(t: Tile, base, grain_col=None, n=34, seed=2, u_dir=False):
    import random

    r = random.Random(seed)
    t.rect(0, 0, 1, 1, C(base), 128)
    gc = C(grain_col or shade(base, 0.78))
    for i in range(n):
        x = (i + r.random() * 0.6) / n
        pts = []
        ph = r.random() * 6
        for k in range(30):
            y = k / 29
            w = 0.004 * math.sin(y * 9 + ph) + 0.002 * math.sin(y * 31 + ph)
            pts.append((y, x + w) if u_dir else (x + w, y))
        t.line(pts, gc, 1.0 + r.random() * 1.5, SUNK + 20)
    t.noise(4, 1, seed)


def lace_net(t: Tile, base, hole, n=18, aspect=1.0):
    t.rect(0, 0, 1, 1, C(base), RAISED)
    for i in range(n):
        for j in range(int(n / aspect)):
            u = (i + 0.5 + (0.5 if j % 2 else 0)) / n
            v = (j + 0.5) / int(n / aspect)
            t.ellipse(u, v, 0.28 / n, 0.28 / int(n / aspect), C(hole), SUNK)
