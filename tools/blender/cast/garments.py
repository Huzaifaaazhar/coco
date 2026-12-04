"""
Costume construction on top of the sculpted body form.

* regions()  — texture the body form itself: every face is classified by the
               body part it belongs to and mapped (cylindrically, about that
               part's bone) into the tile chosen by the costume rules.
* shell()    — a garment layer grown from a region of the body form (vests,
               jackets, bodices), pushed out, optionally opened at the front,
               given thickness, with a wavy hem.
* hug_ring() — a band that follows the body's actual surface around an axis
               (collars, cuffs, belts, bracelets, rolled sleeves).
* skirt(), drape() — bell skirts with radial folds and tiers, shawls.
* ribbon_on_surface() — straps and sashes laid over the figure.
* blossom() — small sculpted flowers (marigolds, roses) for pins and hair.
"""

from __future__ import annotations

import math

import bmesh
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

from .kit import Rig, Sculpt, Tile, bm_of, mesh_obj, shade_smooth, smoothstep, uv_cylinder, uv_layer, uv_spot, write_bm

D = math.radians


# ---------------------------------------------------------------------------
# body form regions
# ---------------------------------------------------------------------------


class Rule:
    def __init__(self, tags, tile: Tile, axis, when=None, front=Vector((0, -1, 0)), v_range=(0.0, 1.0), turns=1.0):
        self.tags = set(tags)
        self.tile = tile
        self.axis = axis
        self.when = when
        self.front = front
        self.v_range = v_range
        self.turns = turns


def face_tags(obj, sculpt: Sculpt):
    me = obj.data
    out = []
    for p in me.polygons:
        out.append(sculpt.classify(obj.matrix_world @ p.center))
    return out


def regions(obj, sculpt: Sculpt, rules: list[Rule]):
    tags = face_tags(obj, sculpt)
    bm = bm_of(obj)
    bm.faces.ensure_lookup_table()
    groups: dict[int, list] = {}
    for f in bm.faces:
        tag = tags[f.index]
        c = f.calc_center_median()
        for i, r in enumerate(rules):
            if (not r.tags or tag in r.tags) and (r.when is None or r.when(tag, c)):
                groups.setdefault(i, []).append(f)
                break
    for i, faces in groups.items():
        r = rules[i]
        a, b = r.axis
        uv_cylinder(bm, faces, a, b, r.tile, front=r.front, v_range=r.v_range, u_turns=r.turns)
    write_bm(obj, bm)
    return tags


# ---------------------------------------------------------------------------
# shells
# ---------------------------------------------------------------------------


def shell(body, sculpt: Sculpt, tags, select, name, offset=0.008, thickness=0.004, open_front=0.0, hem=None, tile=None, axis=None, v_range=(0, 1), flare=0.0, flare_from=None, wave=0.0, waves=9):
    """Grow a garment layer from body-form faces where select(tag, centre) is true.
    open_front: half-width (m) of the opening at the front centre line.
    hem: z below which faces are dropped; flare widens it below flare_from."""
    bm = bm_of(body)
    bm.faces.ensure_lookup_table()
    keep = set()
    for f in bm.faces:
        c = f.calc_center_median()
        if not select(tags[f.index], c):
            continue
        if open_front and c.y < 0 and abs(c.x) < open_front:
            continue
        if hem is not None and c.z < hem:
            continue
        keep.add(f.index)
    kill = [f for f in bm.faces if f.index not in keep]
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bm.verts.ensure_lookup_table()
    for v in bm.verts:
        n = v.normal.copy()
        d = offset
        if flare and flare_from is not None and v.co.z < flare_from:
            k = (flare_from - v.co.z)
            radial = Vector((v.co.x, v.co.y, 0))
            if radial.length > 1e-5:
                v.co += radial.normalized() * k * flare
        if wave:
            ang = math.atan2(v.co.x, -v.co.y)
            d += wave * (0.5 + 0.5 * math.sin(ang * waves)) * (smoothstep(flare_from or v.co.z + 1, (flare_from or 0) - 0.15, v.co.z) if flare_from else 1)
        v.co += n * d
    if tile is not None and axis is not None:
        uv_cylinder(bm, bm.faces, axis[0], axis[1], tile, v_range=v_range)
    o = mesh_obj(name, bm)
    if thickness:
        sol = o.modifiers.new("sol", "SOLIDIFY")
        sol.thickness = thickness
        sol.offset = 1.0
        sol.use_rim = True
        sol.use_even_offset = True
        from .kit import activate
        import bpy

        activate(o)
        bpy.ops.object.modifier_apply(modifier=sol.name)
    shade_smooth(o)
    return o


# ---------------------------------------------------------------------------
# rings that hug the body
# ---------------------------------------------------------------------------


def body_bvh(obj):
    bm = bm_of(obj)
    bm.transform(obj.matrix_world)
    t = BVHTree.FromBMesh(bm)
    bm.free()
    return t


def surface_radius(bvh, centre: Vector, axis: Vector, ang, ref: Vector, fallback, outside=False):
    side = axis.cross(ref).normalized()
    d = (ref * math.cos(ang) + side * math.sin(ang)).normalized()
    if outside:  # shells (hair): cast inward from beyond, keep the outer surface
        hit = bvh.ray_cast(centre + d * 0.6, -d, 0.6)
        return fallback if hit[0] is None else (hit[0] - centre).length
    # cast outward from the axis: the first hit is the nearest surface, so
    # limbs further out (A-posed arms beside the waist) never capture the ring
    hit = bvh.ray_cast(centre, d, 0.6)
    if hit[0] is None:
        return fallback
    return (hit[0] - centre).length


def hug_ring(bvh, centre, axis, name, width=0.02, thick=0.006, offset=0.003, n=32, tile=None, fallback=0.05, bulge=0.5, droop=0.0, front_ref=Vector((0, -1, 0)), roll=0.0, scallop=0.0, outside=False):
    """Band around `axis` through `centre`, hugging the body surface.
    Cross-section is a rounded rectangle; `roll` makes it a rolled (fat) cuff."""
    centre, axis = Vector(centre), Vector(axis).normalized()
    ref = (front_ref - axis * front_ref.dot(axis)).normalized()
    if ref.length < 1e-3:
        ref = Vector((1, 0, 0))
    side = axis.cross(ref).normalized()
    prof = [(-0.5, 0.0), (-0.5, 0.6), (-0.3, 1.0), (0.3, 1.0), (0.5, 0.6), (0.5, 0.0)]
    bm = bmesh.new()
    uvl = uv_layer(bm)
    grid = []
    for i in range(n):
        a = 2 * math.pi * i / n
        R = surface_radius(bvh, centre, axis, a, ref, fallback, outside) + offset
        d = (ref * math.cos(a) + side * math.sin(a))
        dz = -droop * (0.5 + 0.5 * math.cos(a))
        sc = scallop * (0.5 + 0.5 * math.cos(a * 10))
        col = []
        for (h, out) in prof:
            t = thick * (1 + roll) * out
            col.append(bm.verts.new(centre + axis * (h * (width + sc) + dz) + d * (R + t)))
        grid.append(col)
    for i in range(n):
        A, B = grid[i], grid[(i + 1) % n]
        for k in range(len(prof) - 1):
            f = bm.faces.new((A[k], B[k], B[k + 1], A[k + 1]))
            if tile:
                for lp, (u, v) in zip(f.loops, [(i / n, k / 5), ((i + 1) / n, k / 5), ((i + 1) / n, (k + 1) / 5), (i / n, (k + 1) / 5)]):
                    lp[uvl].uv = tile.uv(u, v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm)
    shade_smooth(o)
    return o


# ---------------------------------------------------------------------------
# skirts, drapes, aprons
# ---------------------------------------------------------------------------


def skirt(bvh, waist_z, hem_z, name, waist_r=None, hem_r=0.3, folds=14, fold_depth=0.012, n=64, rows=14, tile=None, ry=0.85, front_lift=0.0, turns=1.0, ruffle=0.0, offset=0.004, back_bias=0.0, open_front=0.0):
    """Bell skirt: top ring hugs the body at waist_z, hem is an ellipse with radial folds."""
    bm = bmesh.new()
    uvl = uv_layer(bm)
    grid = []
    closed = open_front <= 0
    cols = n if closed else n + 1
    for j in range(rows + 1):
        t = j / rows  # 0 waist → 1 hem
        z = waist_z + (hem_z - waist_z) * t
        # an open front (coat tails) leaves a wedge at a=0 widening toward the hem
        gap = 0.0 if closed else math.pi * open_front * (0.25 + 0.75 * t)
        row = []
        for i in range(cols):
            a = 2 * math.pi * i / n if closed else gap + (2 * math.pi - 2 * gap) * i / n
            d = Vector((math.sin(a), -math.cos(a), 0))
            r_top = (surface_radius(bvh, Vector((0, 0.01, waist_z)), Vector((0, 0, 1)), a, Vector((0, -1, 0)), 0.12) + offset) if waist_r is None else waist_r
            body_r = surface_radius(bvh, Vector((0, 0.01, z)), Vector((0, 0, 1)), a, Vector((0, -1, 0)), 0.0) + offset * 2
            ease = t ** 1.3
            r = r_top + (hem_r - r_top) * ease
            r = max(r, body_r)
            fold = fold_depth * ease * math.sin(a * folds + 0.4 * math.sin(a * 3))
            rr = r + fold + ruffle * ease * math.sin(a * folds * 3)
            p = Vector((d.x * rr, d.y * rr * (ry if t > 0.05 else 1.0), z))
            p.z += front_lift * ease * max(0.0, -d.y)
            row.append(bm.verts.new(p))
        grid.append(row)
    for j in range(rows):
        for i in range(n):
            i2 = (i + 1) % n if closed else i + 1
            A, B, C2, D2 = grid[j][i], grid[j][i2], grid[j + 1][i2], grid[j + 1][i]
            f = bm.faces.new((A, D2, C2, B))
            if tile:
                for lp, (u, v) in zip(f.loops, [(i / n, 1 - j / rows), (i / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - j / rows)]):
                    lp[uvl].uv = tile.uv((u * turns) % 1.0001 if turns != 1 else u, v)
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    o = mesh_obj(name, bm)
    sol = o.modifiers.new("sol", "SOLIDIFY")
    sol.thickness = 0.004
    sol.offset = -1
    import bpy
    from .kit import activate

    activate(o)
    bpy.ops.object.modifier_apply(modifier=sol.name)
    shade_smooth(o)
    return o


def drape(bvh, top_z, name, front_open=0.35, length=0.25, flare=0.12, folds=9, fold_depth=0.01, n=48, rows=10, tile=None, offset=0.012, back_drop=0.06, fringe=0.0, point_back=0.0):
    """A shawl / short cape / poncho over the shoulders: starts hugging the
    shoulders at top_z and falls `length` with a soft flare. front_open is
    the fraction of the circle left open at the front (0 = closed poncho)."""
    bm = bmesh.new()
    uvl = uv_layer(bm)
    grid = []
    a0 = math.pi * front_open
    a1 = 2 * math.pi - math.pi * front_open
    for j in range(rows + 1):
        t = j / rows
        row = []
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            d = Vector((math.sin(a), -math.cos(a), 0))
            back = 0.5 - 0.5 * math.cos(a)  # 1 at the back
            z = top_z - (length + back_drop * back + point_back * max(0, back - 0.6) * 2.5) * t
            body_r = surface_radius(bvh, Vector((0, 0.01, z)), Vector((0, 0, 1)), a, Vector((0, -1, 0)), 0.1)
            top_r = surface_radius(bvh, Vector((0, 0.01, top_z)), Vector((0, 0, 1)), a, Vector((0, -1, 0)), 0.1)
            r = max(body_r, top_r + (flare) * t) + offset + fold_depth * t * math.sin(a * folds)
            row.append(bm.verts.new(Vector((d.x * r, d.y * r, z))))
        grid.append(row)
    for j in range(rows):
        for i in range(n):
            A, B, C2, D2 = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            f = bm.faces.new((A, D2, C2, B))
            if tile:
                for lp, (u, v) in zip(f.loops, [(i / n, 1 - j / rows), (i / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - j / rows)]):
                    lp[uvl].uv = tile.uv(u, v)
    o = mesh_obj(name, bm)
    import bpy
    from .kit import activate

    sol = o.modifiers.new("sol", "SOLIDIFY")
    sol.thickness = 0.005
    sol.offset = -1
    activate(o)
    bpy.ops.object.modifier_apply(modifier=sol.name)
    shade_smooth(o)
    return o


def panel(bvh, name, top_z, bottom_z, half_w, tile=None, offset=0.006, front=True, n=12, rows=10, curve=0.0, flare=0.0):
    """Apron / bib panel conforming to the front (or back) of the figure."""
    bm = bmesh.new()
    uvl = uv_layer(bm)
    grid = []
    sgn = -1 if front else 1
    for j in range(rows + 1):
        t = j / rows
        z = top_z + (bottom_z - top_z) * t
        hw = half_w * (1 + flare * t)
        row = []
        for i in range(n + 1):
            x = -hw + 2 * hw * i / n
            hit = bvh.ray_cast(Vector((x, sgn * 0.8, z)), Vector((0, -sgn, 0)), 1.6)
            y = hit[0].y if hit[0] is not None else sgn * 0.1
            y += sgn * (offset + curve * (x / max(hw, 1e-4)) ** 2 * 0)
            if grid:  # cloth hangs: never tuck back in between the legs
                py = grid[-1][i].co.y
                y = min(y, py) if front else max(y, py)
            row.append(bm.verts.new(Vector((x, y, z))))
        grid.append(row)
    for j in range(rows):
        for i in range(n):
            A, B, C2, D2 = grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]
            f = bm.faces.new((A, B, C2, D2) if front else (A, D2, C2, B))
            if tile:
                for lp, (u, v) in zip(f.loops, [(i / n, 1 - j / rows), ((i + 1) / n, 1 - j / rows), ((i + 1) / n, 1 - (j + 1) / rows), (i / n, 1 - (j + 1) / rows)] if front else [(i / n, 1 - j / rows), (i / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - (j + 1) / rows), ((i + 1) / n, 1 - j / rows)]):
                    lp[uvl].uv = tile.uv(u, v)
    o = mesh_obj(name, bm)
    import bpy
    from .kit import activate

    sol = o.modifiers.new("sol", "SOLIDIFY")
    sol.thickness = 0.003
    sol.offset = 1 if front else -1
    activate(o)
    bpy.ops.object.modifier_apply(modifier=sol.name)
    shade_smooth(o)
    return o


def ribbon_on_surface(bvh, pts, name, width=0.03, thick=0.004, offset=0.006, tile=None, centre=None, segs=24):
    """A strap laid over the figure: path points are pushed onto the surface
    (projected from outside toward `centre`)."""
    from .hair import _catmull

    P = _catmull([Vector(p) for p in pts], segs)
    centre = Vector(centre) if centre is not None else Vector((0, 0, sum(p.z for p in P) / len(P)))
    on = []
    for p in P:
        c2 = Vector((centre.x, centre.y, p.z))
        d = (p - c2)
        d.z = 0
        if d.length < 1e-4:
            d = Vector((0, -1, 0))
        d.normalize()
        hit = bvh.ray_cast(c2, d, 0.6)
        q = (hit[0] if hit[0] is not None else p) + d * offset
        on.append((q, d))
    bm = bmesh.new()
    uvl = uv_layer(bm)
    rows = []
    for i, (q, n) in enumerate(on):
        tan = (on[min(i + 1, len(on) - 1)][0] - on[max(i - 1, 0)][0]).normalized()
        side = tan.cross(n).normalized()
        rows.append([bm.verts.new(q + side * s * width * 0.5 + n * h) for s, h in ((-1, 0), (1, 0), (1, thick), (-1, thick))])
    L = len(rows)
    for i in range(L - 1):
        for k in range(4):
            f = bm.faces.new((rows[i][k], rows[i][(k + 1) % 4], rows[i + 1][(k + 1) % 4], rows[i + 1][k]))
            if tile:
                for lp, (u, v) in zip(f.loops, [(k / 4, i / (L - 1)), ((k + 1) / 4, i / (L - 1)), ((k + 1) / 4, (i + 1) / (L - 1)), (k / 4, (i + 1) / (L - 1))]):
                    lp[uvl].uv = tile.uv(0.5 + (u - 0.5) * 0.9 if k in (2,) else (0.5 if k != 2 else u), v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = mesh_obj(name, bm)
    shade_smooth(o)
    return o


# ---------------------------------------------------------------------------
# small sculpted pieces
# ---------------------------------------------------------------------------


def blossom(centre, normal, size, tile_petal: Tile, tile_centre: Tile, kind="marigold", name="Blossom"):
    """Layered petal flower facing `normal`."""
    bm = bmesh.new()
    uvl = uv_layer(bm)
    n = Vector(normal).normalized()
    q = Vector((0, 0, 1)).rotation_difference(n)
    layers = [(14, 1.0, 0.0), (11, 0.78, 0.18), (8, 0.55, 0.34)] if kind == "marigold" else [(6, 1.0, 0.0), (5, 0.65, 0.2)]
    for li, (count, rad, h) in enumerate(layers):
        for k in range(count):
            a = 2 * math.pi * k / count + li * 0.35
            tip = Vector((math.cos(a) * rad, math.sin(a) * rad, h * 0.6 + 0.12 * (1 - rad)))
            w = 0.32 * rad if kind == "marigold" else 0.55 * rad
            side = Vector((-math.sin(a), math.cos(a), 0)) * w
            base = Vector((0, 0, h * 0.8))
            pts = [base + side * 0.3, base + tip * 0.55 + side, base + tip + Vector((0, 0, 0.08)), base + tip * 0.55 - side, base - side * 0.3]
            vs = [bm.verts.new(centre + q @ (p * size)) for p in pts]
            f = bm.faces.new(vs)
            uv_spot(bm, [f], tile_petal, 0.3 + 0.4 * (li / 3), 0.5)
    sp = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=size * 0.22)
    for v in sp["verts"]:
        v.co = centre + q @ (v.co * Vector((1, 1, 0.7)) + Vector((0, 0, size * 0.3)))
    uv_spot(bm, {f for v in sp["verts"] for f in v.link_faces}, tile_centre)
    o = mesh_obj(name, bm)
    return o


def stud(centre, normal, r, tile: Tile, name="Stud", flat=0.5, segs=10):
    bm = bmesh.new()
    sp = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(4, segs // 2), radius=r)
    q = Vector((0, 0, 1)).rotation_difference(Vector(normal).normalized())
    for v in sp["verts"]:
        v.co = Vector(centre) + q @ (v.co * Vector((1, 1, flat)))
    uv_spot(bm, bm.faces, tile)
    o = mesh_obj(name, bm)
    shade_smooth(o)
    return o
