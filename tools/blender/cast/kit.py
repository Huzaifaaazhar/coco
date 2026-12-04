"""
Core helpers for the cast builder.

* Sculpt  — metaball "clay" (balls, ellipsoids, tapered tubes, negative carves)
            converted to a clean, quad-dominant mesh with voxel remesh + QuadriFlow.
* Atlas   — a per-character texture atlas painted with PIL (colour + height),
            with a height-derived normal map, so fabric weave and embroidery
            read as relief under game lighting.
* UV      — cylindrical / planar / spot projections straight into atlas tiles.
* Skin    — distance-to-bone ("capsule") weights, smooth and deterministic.
* Rig     — armature creation and glTF export.

Blender units are metres, Z is up, characters face -Y (glTF +Z after export).
"""

from __future__ import annotations

import math
import os
import random

import bpy  # noqa: F401  (must come before bmesh/mathutils when used as a module)
import bmesh
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
BUILD = os.path.join(ROOT, "tools", "blender", ".build")
D = math.radians
K_SURF = 0.574  # surface radius of a stiffness-2 metaball / its influence radius


# ---------------------------------------------------------------------------
# scene
# ---------------------------------------------------------------------------


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.actions, bpy.data.armatures, bpy.data.metaballs):
        for d in list(c):
            c.remove(d)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def activate(obj):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def hex_rgb(h: str):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def lin(h: str, a=1.0):
    out = []
    for c in hex_rgb(h):
        c /= 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, a)


def mix(c1, c2, t):
    a, b = hex_rgb(c1) if isinstance(c1, str) else c1, hex_rgb(c2) if isinstance(c2, str) else c2
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def shade(c, k):
    """k<1 darker, k>1 lighter (towards white)."""
    r = hex_rgb(c) if isinstance(c, str) else c
    if k <= 1:
        return tuple(int(v * k) for v in r)
    t = k - 1
    return tuple(int(v + (255 - v) * t) for v in r)


# ---------------------------------------------------------------------------
# metaball sculpting
# ---------------------------------------------------------------------------

_uid = [0]


def _quat_x_to(d: Vector) -> Quaternion:
    return Vector((1, 0, 0)).rotation_difference(d.normalized())


class Sculpt:
    """Accumulates metaball primitives given in *surface* sizes (metres)."""

    def __init__(self, name: str, res=0.008, threshold=0.6):
        self.name = name
        self.res = res
        self.threshold = threshold
        self.els: list[dict] = []

    def ball(self, c, r, tag="", neg=False, stiff=2.0):
        self.els.append(dict(t="BALL", co=Vector(c), r=r / K_SURF, size=(1, 1, 1), q=Quaternion(), tag=tag, neg=neg, s=stiff, R=r))
        return self

    def ellipsoid(self, c, semi, tag="", rot: Quaternion | None = None, neg=False, stiff=2.0):
        m = max(semi)
        self.els.append(
            dict(t="ELLIPSOID", co=Vector(c), r=m / K_SURF, size=tuple(s / m for s in semi), q=rot or Quaternion(), tag=tag, neg=neg, s=stiff, R=m, semi=semi)
        )
        return self

    def tube(self, a, b, r0, r1=None, tag="", step=0.45, bulge=0.0):
        """Tapered limb as a dense chain of balls (bulge>0 swells the middle: calves, forearms)."""
        a, b = Vector(a), Vector(b)
        r1 = r0 if r1 is None else r1
        n = max(2, int(math.ceil((b - a).length / (min(r0, r1) * step))) + 1)
        for i in range(n):
            t = i / (n - 1)
            r = r0 + (r1 - r0) * t + bulge * math.sin(math.pi * t) * min(r0, r1)
            self.ball(a.lerp(b, t), r, tag)
        return self

    def build(self, faces=2000, voxel=None, symmetric=True, smooth=0, qf=True) -> "bpy.types.Object":
        _uid[0] += 1
        mb = bpy.data.metaballs.new(f"mb{_uid[0]}")
        mb.resolution = self.res
        mb.render_resolution = self.res
        mb.threshold = self.threshold
        obj = link(bpy.data.objects.new(f"mb{_uid[0]}_{self.name}", mb))
        for e in self.els:
            el = mb.elements.new(type=e["t"])
            el.co = e["co"]
            el.radius = e["r"]
            el.stiffness = e["s"]
            el.use_negative = e["neg"]
            el.rotation = e["q"]
            if e["t"] == "ELLIPSOID":
                el.size_x, el.size_y, el.size_z = e["size"]
        activate(obj)
        bpy.ops.object.convert(target="MESH")
        obj = bpy.context.active_object
        obj.name = self.name
        voxel = voxel or self.res * 0.7
        mod = obj.modifiers.new("vox", "REMESH")
        mod.mode = "VOXEL"
        mod.voxel_size = voxel
        mod.use_smooth_shade = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
        if smooth:
            sm = obj.modifiers.new("sm", "SMOOTH")
            sm.iterations = smooth
            sm.factor = 0.5
            bpy.ops.object.modifier_apply(modifier=sm.name)
        if qf and faces:
            obj.data.use_mirror_x = symmetric
            # QuadriFlow's tolerances assume larger models: work at 10x scale
            # QuadriFlow's tolerances are scale-sensitive: try a few working scales
            src = obj.data.copy()
            done = False
            for target in (3.0, 6.0, 12.0, 1.5, 24.0):
                obj.data = src.copy()
                k = target / max(obj.dimensions)
                obj.data.transform(Matrix.Scale(k, 4))
                res = bpy.ops.object.quadriflow_remesh(target_faces=faces, use_mesh_symmetry=symmetric, use_preserve_sharp=False, use_preserve_boundary=False, seed=3)
                obj = bpy.context.active_object
                obj.data.transform(Matrix.Scale(1 / k, 4))
                if "FINISHED" in res:
                    done = True
                    break
            if not done:
                obj.data = src
                print("quadriflow failed, decimating", self.name)
                dec = obj.modifiers.new("dec", "DECIMATE")
                dec.ratio = min(1.0, faces * 2 / max(1, len(obj.data.polygons)))
                bpy.ops.object.modifier_apply(modifier=dec.name)
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=max(1e-5, self.res * 0.02))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(obj.data)
        bm.free()
        shade_smooth(obj)
        return obj

    def classify(self, p: Vector, tags=None) -> str:
        """Region tag of the nearest positive primitive (signed surface distance)."""
        best, bt = 1e9, ""
        for e in self.els:
            if e["neg"] or (tags and e["tag"] not in tags):
                continue
            if e["t"] == "ELLIPSOID":
                local = e["q"].inverted() @ (p - e["co"])
                semi = e["semi"]
                k = Vector((local.x / semi[0], local.y / semi[1], local.z / semi[2])).length
                d = (k - 1) * min(semi)
            else:
                d = (p - e["co"]).length - e["R"]
            if d < best:
                best, bt = d, e["tag"]
        return bt


def shade_smooth(obj):
    me = obj.data
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    me.update()


def mesh_obj(name, bm: bmesh.types.BMesh):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me))
    return obj


def bm_of(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    return bm


def write_bm(obj, bm):
    bm.to_mesh(obj.data)
    obj.data.update()
    bm.free()


def join(objs, name):
    objs = [o for o in objs if o is not None]
    activate(objs[0])
    for o in objs[1:]:
        o.select_set(True)
    bpy.ops.object.join()
    o = bpy.context.active_object
    o.name = name
    return o


def bvh_of(obj):
    bm = bm_of(obj)
    bm.transform(obj.matrix_world)
    t = BVHTree.FromBMesh(bm)
    bm.free()
    return t


def raycast_front(bvh, x, z, y0=-2.0):
    """First hit travelling +Y from the front (the face looks -Y)."""
    hit = bvh.ray_cast(Vector((x, y0, z)), Vector((0, 1, 0)))
    return hit[0]


def displace(obj, fn):
    """fn(co, normal) -> scalar offset along the normal."""
    me = obj.data
    me.update()
    for v in me.vertices:
        d = fn(v.co.copy(), v.normal.copy())
        if d:
            v.co += v.normal * d
    me.update()


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))) if b != a else (1.0 if x >= b else 0.0)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------------------
# texture atlas
# ---------------------------------------------------------------------------


class Tile:
    """A rectangle of an atlas. Painting uses tile coordinates u,v in [0,1]
    (v up, like UVs). `pad` extra columns on the right repeat the left edge so
    cylindrical seams can run slightly past u=1 without bleeding."""

    def __init__(self, atlas: "Atlas", px, py, pw, ph, pad):
        self.a = atlas
        self.px, self.py, self.pw, self.ph = px, py, pw, ph
        self.pad = pad
        self.mw = pw - pad  # main width in px

    # pixel helpers (supersampled atlas pixels)
    def X(self, u):
        return self.px + u * self.mw

    def Y(self, v):
        return self.py + (1 - v) * self.ph

    def uv(self, u, v):
        s = self.a.size * self.a.ss
        return ((self.px + u * self.mw) / s, 1 - (self.py + (1 - v) * self.ph) / s)

    @property
    def draw(self):
        return self.a.draw

    @property
    def hdraw(self):
        return self.a.hdraw

    def rect(self, u0, v0, u1, v1, fill, h=None):
        self.draw.rectangle([self.X(u0), self.Y(v1), self.X(u1), self.Y(v0)], fill=fill)
        if h is not None:
            self.hdraw.rectangle([self.X(u0), self.Y(v1), self.X(u1), self.Y(v0)], fill=h)

    def ellipse(self, u, v, ru, rv, fill, h=None, outline=None, width=0):
        box = [self.X(u - ru), self.Y(v + rv), self.X(u + ru), self.Y(v - rv)]
        self.draw.ellipse(box, fill=fill, outline=outline, width=width)
        if h is not None:
            self.hdraw.ellipse(box, fill=h)

    def poly(self, pts, fill, h=None):
        p = [(self.X(u), self.Y(v)) for u, v in pts]
        self.draw.polygon(p, fill=fill)
        if h is not None:
            self.hdraw.polygon(p, fill=h)

    def line(self, pts, fill, w_px, h=None):
        p = [(self.X(u), self.Y(v)) for u, v in pts]
        self.draw.line(p, fill=fill, width=max(1, int(w_px * self.a.ss)), joint="curve")
        if h is not None:
            self.hdraw.line(p, fill=h, width=max(1, int(w_px * self.a.ss)), joint="curve")

    def soft(self, u, v, ru, rv, color, alpha=0.5, blur=6, target="col"):
        """Soft airbrushed spot (blush, shading, glow) composited onto the tile."""
        img = self.a.img if target == "col" else self.a.emissive_layer()
        x0, y0 = int(self.X(u - ru * 1.8)), int(self.Y(v + rv * 1.8))
        x1, y1 = int(self.X(u + ru * 1.8)), int(self.Y(v - rv * 1.8))
        w, h = max(2, x1 - x0), max(2, y1 - y0)
        layer = Image.new("L", (w, h), 0)
        d = ImageDraw.Draw(layer)
        cx, cy = w / 2, h / 2
        d.ellipse([cx - w / 3.6, cy - h / 3.6, cx + w / 3.6, cy + h / 3.6], fill=int(255 * alpha))
        layer = layer.filter(ImageFilter.GaussianBlur(blur * self.a.ss))
        col = Image.new("RGB", (w, h), hex_rgb(color) if isinstance(color, str) else color)
        base = img.crop((x0, y0, x0 + w, y0 + h))
        img.paste(Image.composite(col, base, layer), (x0, y0))

    def finish(self):
        if self.pad <= 0:
            return
        for img in (self.a.img, self.a.himg):
            src = img.crop((int(self.px), int(self.py), int(self.px + self.pad), int(self.py + self.ph)))
            img.paste(src, (int(self.px + self.mw), int(self.py)))

    def noise(self, amount=10, scale=1, seed=0):
        """Woven-fabric grain: per-thread value noise in both directions."""
        rng = np.random.default_rng(seed)
        w, h = int(self.pw), int(self.ph)
        img = self.a.img
        box = (int(self.px), int(self.py), int(self.px) + w, int(self.py) + h)
        arr = np.asarray(img.crop(box)).astype(np.float32)
        cols = rng.normal(0, 1, (1, max(1, w // scale), 1)).repeat(scale, axis=1)[:, :w]
        rows = rng.normal(0, 1, (max(1, h // scale), 1, 1)).repeat(scale, axis=0)[:h]
        cols = np.pad(cols, ((0, 0), (0, max(0, w - cols.shape[1])), (0, 0)), mode="edge")
        rows = np.pad(rows, ((0, max(0, h - rows.shape[0])), (0, 0), (0, 0)), mode="edge")
        fine = rng.normal(0, 0.6, (h, w, 1))
        arr = np.clip(arr + (cols + rows + fine) * amount * 0.5, 0, 255).astype(np.uint8)
        img.paste(Image.fromarray(arr), box[:2])
        # weave relief in the height map
        harr = np.asarray(self.a.himg.crop(box)).astype(np.float32)
        yy, xx = np.mgrid[0:h, 0:w]
        weave = (np.sin(xx * math.pi / (2 * scale)) * np.sin(yy * math.pi / (2 * scale))) * 6
        self.a.himg.paste(Image.fromarray(np.clip(harr + weave, 0, 255).astype(np.uint8)), box[:2])


def em_fill(t: "Tile", color):
    """Fill a whole tile on the emissive layer (a faint inner glow)."""
    from PIL import ImageDraw

    d = ImageDraw.Draw(t.a.emissive_layer())
    c = hex_rgb(color) if isinstance(color, str) else color
    d.rectangle([t.px - 2 * t.a.ss, t.py - 2 * t.a.ss, t.px + t.pw + 2 * t.a.ss, t.py + t.ph + 2 * t.a.ss], fill=tuple(int(v) for v in c))


class Em:
    """Draw on the emissive layer in a tile's u,v coordinates (glowing paint)."""

    def __init__(self, t: "Tile"):
        from PIL import ImageDraw

        self.t = t
        self.d = ImageDraw.Draw(t.a.emissive_layer())

    def line(self, pts, color, w_px):
        t = self.t
        self.d.line([(t.X(u), t.Y(v)) for u, v in pts], fill=hex_rgb(color) if isinstance(color, str) else color, width=max(1, int(w_px * t.a.ss)), joint="curve")

    def ellipse(self, u, v, ru, rv, color):
        t = self.t
        self.d.ellipse([t.X(u - ru), t.Y(v + rv), t.X(u + ru), t.Y(v - rv)], fill=hex_rgb(color) if isinstance(color, str) else color)

    def poly(self, pts, color):
        t = self.t
        self.d.polygon([(t.X(u), t.Y(v)) for u, v in pts], fill=hex_rgb(color) if isinstance(color, str) else color)


class Atlas:
    def __init__(self, name, size=1024, cell=32, ss=2, bg="#808080"):
        self.name = name
        self.size = size
        self.ss = ss
        self.cell = cell
        S = size * ss
        self.img = Image.new("RGB", (S, S), hex_rgb(bg))
        self.himg = Image.new("L", (S, S), 128)
        self.orm = Image.new("RGB", (S, S), (255, int(0.8 * 255), 0))
        self.draw = ImageDraw.Draw(self.img)
        self.hdraw = ImageDraw.Draw(self.himg)
        self.odraw = ImageDraw.Draw(self.orm)
        n = size // cell
        self.free = np.ones((n, n), bool)
        self.emissive: Image.Image | None = None

    def alloc(self, w_px, h_px, pad_frac=0.0, rough=0.82, metal=0.0) -> Tile:
        t = self._alloc(w_px, h_px, pad_frac)
        self.odraw.rectangle([t.px - 2 * self.ss, t.py - 2 * self.ss, t.px + t.pw + 2 * self.ss, t.py + t.ph + 2 * self.ss], fill=(255, int(rough * 255), int(metal * 255)))
        return t

    def patch(self, color, rough=0.82, metal=0.0, px=16, glow=None):
        """A flat-colour swatch; returns its UV centre. `glow` also fills the emissive layer."""
        t = self.alloc(px, px, rough=rough, metal=metal)
        t.rect(0, 0, 1, 1, hex_rgb(color) if isinstance(color, str) else color, 128)
        if glow:
            em_fill(t, glow)
        return t.uv(0.5, 0.5)

    def _alloc(self, w_px, h_px, pad_frac=0.0) -> Tile:
        cw = int(math.ceil(w_px * (1 + pad_frac) / self.cell))
        ch = int(math.ceil(h_px / self.cell))
        n = self.free.shape[0]
        for y in range(n - ch + 1):
            for x in range(n - cw + 1):
                if self.free[y : y + ch, x : x + cw].all():
                    self.free[y : y + ch, x : x + cw] = False
                    s = self.cell * self.ss
                    # 2px gutter inside the cells against bleeding
                    g = 2 * self.ss
                    pw = cw * s - 2 * g
                    pad = int(pw * pad_frac / (1 + pad_frac))
                    return Tile(self, x * s + g, y * s + g, pw, ch * s - 2 * g, pad)
        raise RuntimeError(f"atlas {self.name} full ({w_px}x{h_px})")

    def emissive_layer(self):
        if self.emissive is None:
            S = self.size * self.ss
            self.emissive = Image.new("RGB", (S, S), (0, 0, 0))
        return self.emissive

    def save(self, normal_strength=2.5):
        os.makedirs(BUILD, exist_ok=True)
        size = (self.size, self.size)
        col = self.img.resize(size, Image.LANCZOS)
        p_col = os.path.join(BUILD, f"{self.name}_col.jpg")
        col.save(p_col, quality=90)
        h = np.asarray(self.himg.resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255.0
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * normal_strength
        gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * normal_strength
        nz = np.ones_like(h)
        # image y runs down, tangent-space +Y is up the texture
        n = np.stack([-gx, gy, nz], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        nrm = ((n * 0.5 + 0.5) * 255).astype(np.uint8)
        p_nrm = os.path.join(BUILD, f"{self.name}_nrm.png")
        Image.fromarray(nrm).save(p_nrm)
        p_orm = os.path.join(BUILD, f"{self.name}_orm.jpg")
        self.orm.resize(size, Image.NEAREST).save(p_orm, quality=92)
        self.paths = (p_col, p_nrm, p_orm)
        p_em = None
        if self.emissive is not None:
            p_em = os.path.join(BUILD, f"{self.name}_em.jpg")
            self.emissive.resize(size, Image.LANCZOS).save(p_em, quality=90)
        return p_col, p_nrm, p_em

    def material(self, name="Atlas", em_strength=1.0, nrm_strength=1.0):
        """One PBR material for the whole character: colour, normal, roughness/metal (G/B), emissive."""
        p_col, p_nrm, p_em = self.save()
        p_orm = self.paths[2]
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes["Principled BSDF"]
        tc = nt.nodes.new("ShaderNodeTexImage")
        tc.image = _img(p_col)
        nt.links.new(tc.outputs["Color"], bsdf.inputs["Base Color"])
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = _img(p_nrm, True)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = nrm_strength
        nt.links.new(tn.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
        to = nt.nodes.new("ShaderNodeTexImage")
        to.image = _img(p_orm, True)
        sep = nt.nodes.new("ShaderNodeSeparateColor")
        nt.links.new(to.outputs["Color"], sep.inputs["Color"])
        nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
        nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
        if p_em:
            te = nt.nodes.new("ShaderNodeTexImage")
            te.image = _img(p_em)
            nt.links.new(te.outputs["Color"], bsdf.inputs["Emission Color"])
            bsdf.inputs["Emission Strength"].default_value = em_strength
        return m


# ---------------------------------------------------------------------------
# UV projection into tiles
# ---------------------------------------------------------------------------


def uv_layer(bm):
    return bm.loops.layers.uv.verify()


def uv_cylinder(bm, faces, a, b, tile: Tile, front=Vector((0, -1, 0)), v_range=(0.0, 1.0), u_turns=1.0):
    """Cylindrical projection about the axis a->b. u: around (front at 0.5,
    seam at the back), v: along the axis mapped from v_range to [0,1]."""
    uvl = uv_layer(bm)
    a, b = Vector(a), Vector(b)
    ax = b - a
    L = ax.length
    ax.normalize()
    f0 = (front - ax * front.dot(ax)).normalized()
    side = ax.cross(f0)
    v0, v1 = v_range
    for f in faces:
        us = []
        for lp in f.loops:
            p = lp.vert.co - a
            t = p.dot(ax) / L
            q = p - ax * p.dot(ax)
            ang = math.atan2(q.dot(side), q.dot(f0))  # 0 at front
            u = (ang / (2 * math.pi) + 0.5) * u_turns
            v = (t - v0) / (v1 - v0)
            us.append([u, v])
        if max(u for u, _ in us) - min(u for u, _ in us) > 0.5 * u_turns:
            for uv in us:
                if uv[0] < 0.5 * u_turns:
                    uv[0] += u_turns
        for lp, (u, v) in zip(f.loops, us):
            lp[uvl].uv = tile.uv(u / u_turns, min(1.0, max(0.0, v)))


def uv_planar(bm, faces, origin, right, up, tile: Tile, su=1.0, sv=1.0):
    uvl = uv_layer(bm)
    origin, right, up = Vector(origin), Vector(right).normalized(), Vector(up).normalized()
    for f in faces:
        for lp in f.loops:
            p = lp.vert.co - origin
            u = 0.5 + p.dot(right) / su
            v = 0.5 + p.dot(up) / sv
            lp[uvl].uv = tile.uv(min(1, max(0, u)), min(1, max(0, v)))


def uv_spot(bm, faces, tile: Tile, u=0.5, v=0.5):
    uvl = uv_layer(bm)
    uv = tile.uv(u, v)
    for f in faces:
        for lp in f.loops:
            lp[uvl].uv = uv


# ---------------------------------------------------------------------------
# materials
# ---------------------------------------------------------------------------


def _img(path, non_color=False):
    img = bpy.data.images.load(path, check_existing=True)
    if non_color:
        img.colorspace_settings.name = "Non-Color"
    return img


def material(name, col=None, color="#FFFFFF", rough=0.8, metal=0.0, nrm=None, nrm_strength=1.0, em=None, em_color=None, em_strength=1.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    if col:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = _img(col)
        nt.links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = lin(color)
    if nrm:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = _img(nrm, True)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.inputs["Strength"].default_value = nrm_strength
        nt.links.new(t.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if em:
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = _img(em)
        nt.links.new(t.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = em_strength
    elif em_color:
        bsdf.inputs["Emission Color"].default_value = lin(em_color)
        bsdf.inputs["Emission Strength"].default_value = em_strength
    return m


def set_material(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


# ---------------------------------------------------------------------------
# rig + skinning
# ---------------------------------------------------------------------------


class Rig:
    def __init__(self, name="Rig"):
        self.bones: dict[str, tuple[Vector, Vector, str | None]] = {}
        self.order: list[str] = []
        self.name = name
        self.obj = None

    def add(self, name, head, tail, parent=None):
        self.bones[name] = (Vector(head), Vector(tail), parent)
        self.order.append(name)

    def head(self, n):
        return self.bones[n][0]

    def tail(self, n):
        return self.bones[n][1]

    def build(self):
        arm = bpy.data.armatures.new(self.name)
        obj = link(bpy.data.objects.new(self.name, arm))
        activate(obj)
        bpy.ops.object.mode_set(mode="EDIT")
        for n in self.order:
            h, t, p = self.bones[n]
            eb = arm.edit_bones.new(n)
            eb.head, eb.tail = h, t
            eb.roll = 0
            if p:
                eb.parent = arm.edit_bones[p]
                eb.use_connect = False
        bpy.ops.object.mode_set(mode="OBJECT")
        self.obj = obj
        return obj

    def seg_dist(self, n, p: Vector):
        a, b = self.bones[n][0], self.bones[n][1]
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
        return (a + ab * t - p).length, t


def skin(obj, rig: Rig, bones, power=7.0, maxinf=3, fn=None, falloff=None):
    """Distance-to-bone weights. `bones` is a list of candidate bone names or a
    function vertex_co -> list. `fn(co) -> {bone: w}` overrides per vertex."""
    me = obj.data
    groups = {}

    def g(n):
        if n not in groups:
            groups[n] = obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n)
        return groups[n]

    for v in me.vertices:
        co = obj.matrix_world @ v.co
        ws = fn(co) if fn else None
        if not ws:
            cands = bones(co) if callable(bones) else bones
            ws = {}
            for n in cands:
                d, _ = rig.seg_dist(n, co)
                ws[n] = 1.0 / (d + 0.004) ** power
        top = sorted(ws.items(), key=lambda kv: -kv[1])[:maxinf]
        s = sum(w for _, w in top) or 1.0
        for n, w in top:
            if w / s > 0.01:
                g(n).add([v.index], w / s, "REPLACE")


def rigid(obj, bone):
    vg = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
    vg.add(list(range(len(obj.data.vertices))), 1.0, "REPLACE")


def bind(obj, rig_obj):
    obj.parent = rig_obj
    m = obj.modifiers.new("Armature", "ARMATURE")
    m.object = rig_obj


def make_lod(obj, ratio=0.28):
    """A decimated copy of a skinned mesh (same rig, weights, UVs and material),
    exported beside it as `<name>_LOD`; the runtime swaps to it at a distance."""
    lod = obj.copy()
    lod.data = obj.data.copy()
    lod.name = obj.name + "_LOD"
    obj.users_collection[0].objects.link(lod)
    if lod.data.shape_keys:
        lod.shape_key_clear()
    dec = lod.modifiers.new("Decimate", "DECIMATE")
    dec.ratio = ratio
    dec.use_collapse_triangulate = True
    with bpy.context.temp_override(object=lod, active_object=lod, selected_objects=[lod], selected_editable_objects=[lod]):
        bpy.ops.object.modifier_move_to_index(modifier="Decimate", index=0)
        bpy.ops.object.modifier_apply(modifier="Decimate")
    return lod


def export(rig_obj, meshes, path):
    # distance LODs for the heavy body meshes (props and the small face parts stay shared)
    lods = [make_lod(m) for m in meshes if m.type == "MESH" and not m.name.startswith("Prop_") and len(m.data.polygons) > 5000]
    activate(rig_obj)
    for m in list(meshes) + lods:
        m.select_set(True)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=False,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_step=1,
        export_skins=True,
        export_morph=True,
        export_morph_normal=True,
        export_all_influences=False,
        export_yup=True,
        export_extras=False,
        export_image_format="AUTO",
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
    )
    for lod in lods:
        bpy.data.objects.remove(lod, do_unlink=True)


def rng(seed):
    return random.Random(seed)
