"""
Songs Beyond the Marigold Bridge — procedural character builder for Blender.

Models, rigs, skins and animates every character in the game, then exports one
GLB per character into public/assets/characters/. Everything here is original:
the shapes are assembled from parametric primitives, so no external assets or
reference models are involved.

Run with Blender's bundled Python, or with the `bpy` module from PyPI:

    blender --background --python tools/blender/build_characters.py
    python tools/blender/build_characters.py            # with `pip install bpy`
    python tools/blender/build_characters.py --render   # also renders a lineup PNG

Conventions
-----------
* Blender units are metres; Z is up; characters face -Y (glTF +Z after export).
* Every mesh part is weighted 100% to a single bone ("rigid skinning"), which
  gives clean, toy-like deformation that suits the stylised look.
* Animation poses are authored as rotations in armature axes (pitch about +X,
  yaw about +Z, roll about +Y), then converted into each bone's local frame,
  so the poses read the same whatever the bone's rest orientation.
  Positive pitch swings a hanging limb backwards and tips the head forwards.
"""

from __future__ import annotations

import math
import os
import sys

import bpy  # must come first: it registers bmesh/mathutils when used as a module
import bmesh
from mathutils import Euler, Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(ROOT, "public", "assets", "characters")
FPS = 30
D = math.radians


# ---------------------------------------------------------------------------
# Geometry builder
# ---------------------------------------------------------------------------


def hex_rgba(h: str, a: float = 1.0):
    h = h.lstrip("#")
    srgb = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


class CharacterBuilder:
    """Accumulates parts into one bmesh with per-vertex bone weights."""

    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.deform = self.bm.verts.layers.deform.verify()
        self.uv = self.bm.loops.layers.uv.verify()
        self.materials: list[tuple[str, dict]] = []
        self.bone_index: dict[str, int] = {}
        self.bones: dict[str, tuple[Vector, Vector, str | None]] = {}

    # -- rig ---------------------------------------------------------------
    def bone(self, name, head, tail, parent=None):
        self.bones[name] = (Vector(head), Vector(tail), parent)
        self.bone_index.setdefault(name, len(self.bone_index))

    # -- materials ---------------------------------------------------------
    def mat(self, key, color, rough=0.72, metal=0.0, emit=None, strength=0.0):
        for i, (k, _) in enumerate(self.materials):
            if k == key:
                return i
        self.materials.append(
            (key, dict(color=color, rough=rough, metal=metal, emit=emit, strength=strength))
        )
        return len(self.materials) - 1

    # -- primitive emission -------------------------------------------------
    def _finish(self, geom_verts, bone, mat, smooth=True, sharp_angle=55):
        verts = list(geom_verts)
        vset = set(verts)
        faces = {f for v in verts for f in v.link_faces}
        gi = self.bone_index[bone]
        for v in verts:
            v[self.deform][gi] = 1.0
        for f in faces:
            f.material_index = mat
            f.smooth = smooth
        if smooth and sharp_angle:
            edges = {e for f in faces for e in f.edges}
            sharp = [
                e
                for e in edges
                if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(sharp_angle)
            ]
            if sharp:
                bmesh.ops.split_edges(self.bm, edges=sharp)
        return vset

    @staticmethod
    def _matrix(loc, rot=(0, 0, 0), scale=(1, 1, 1)):
        if not isinstance(rot, Matrix):
            rot = Euler([D(a) for a in rot], "XYZ").to_matrix()
        return Matrix.Translation(Vector(loc)) @ rot.to_4x4() @ Matrix.Diagonal((*scale, 1.0))

    def sphere(self, bone, mat, loc, r, scale=(1, 1, 1), rot=(0, 0, 0), seg=(18, 12), sharp=0):
        m = self._matrix(loc, rot, scale)
        res = bmesh.ops.create_uvsphere(
            self.bm, u_segments=seg[0], v_segments=seg[1], radius=r, matrix=m, calc_uvs=True
        )
        return self._finish(res["verts"], bone, mat, sharp_angle=sharp)

    def cyl(self, bone, mat, loc, r1, r2, depth, scale=(1, 1, 1), rot=(0, 0, 0), seg=16, caps=True):
        m = self._matrix(loc, rot, scale)
        res = bmesh.ops.create_cone(
            self.bm,
            cap_ends=caps,
            cap_tris=False,
            segments=seg,
            radius1=r1,
            radius2=r2,
            depth=depth,
            matrix=m,
            calc_uvs=True,
        )
        return self._finish(res["verts"], bone, mat)

    def box(self, bone, mat, loc, size, rot=(0, 0, 0)):
        m = self._matrix(loc, rot, size)
        res = bmesh.ops.create_cube(self.bm, size=1.0, matrix=m, calc_uvs=True)
        return self._finish(res["verts"], bone, mat, sharp_angle=40)

    def limb(self, bone, mat, a, b, r1, r2=None, seg=14, ext=0.0, squash=1.0):
        """Tapered cylinder from point a to point b (r1 at a, r2 at b)."""
        a, b = Vector(a), Vector(b)
        d = b - a
        length = d.length + ext * 2
        rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix()
        mid = (a + b) / 2
        # create_cone puts radius1 at -Z; we want r1 at `a`.
        m = Matrix.Translation(mid) @ rot.to_4x4() @ Matrix.Diagonal((1, squash, 1, 1))
        res = bmesh.ops.create_cone(
            self.bm,
            cap_ends=True,
            segments=seg,
            radius1=r1,
            radius2=r2 if r2 is not None else r1,
            depth=length,
            matrix=m,
            calc_uvs=True,
        )
        return self._finish(res["verts"], bone, mat)

    def torus(self, bone, mat, loc, R, r, scale=(1, 1, 1), rot=(0, 0, 0), seg=(24, 8)):
        m = self._matrix(loc, rot, scale)
        verts = []
        rings = []
        for i in range(seg[0]):
            u = 2 * math.pi * i / seg[0]
            ring = []
            for j in range(seg[1]):
                v = 2 * math.pi * j / seg[1]
                p = Vector(
                    ((R + r * math.cos(v)) * math.cos(u), (R + r * math.cos(v)) * math.sin(u), r * math.sin(v))
                )
                vert = self.bm.verts.new(m @ p)
                ring.append(vert)
                verts.append(vert)
            rings.append(ring)
        for i in range(seg[0]):
            for j in range(seg[1]):
                a = rings[i][j]
                b = rings[(i + 1) % seg[0]][j]
                c = rings[(i + 1) % seg[0]][(j + 1) % seg[1]]
                d = rings[i][(j + 1) % seg[1]]
                self.bm.faces.new((a, b, c, d))
        return self._finish(verts, bone, mat, sharp_angle=0)

    def decal(self, bone, mat, center, radii, direction, size, flat=0.35, stretch=(1, 1), seg=(10, 6)):
        """Small flattened blob sitting on the surface of an ellipsoid (painted motifs, eyes...)."""
        c = Vector(center)
        dvec = Vector(direction).normalized()
        # Point on ellipsoid along direction.
        rx, ry, rz = radii
        t = 1.0 / math.sqrt((dvec.x / rx) ** 2 + (dvec.y / ry) ** 2 + (dvec.z / rz) ** 2)
        p = c + dvec * t
        n = Vector(((p.x - c.x) / rx**2, (p.y - c.y) / ry**2, (p.z - c.z) / rz**2)).normalized()
        rot = Vector((0, 0, 1)).rotation_difference(n).to_matrix()
        return self.sphere(
            bone, mat, p, size, scale=(stretch[0], stretch[1], flat), rot=rot, seg=seg
        )

    # -- build Blender objects ---------------------------------------------
    def build(self):
        scene = bpy.context.scene
        arm = bpy.data.armatures.new(self.name + "_Armature")
        rig = bpy.data.objects.new(self.name, arm)
        scene.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode="EDIT")
        for name, (h, t, _) in self.bones.items():
            eb = arm.edit_bones.new(name)
            eb.head, eb.tail = h, t
            eb.roll = 0.0
        for name, (_, _, parent) in self.bones.items():
            if parent:
                arm.edit_bones[name].parent = arm.edit_bones[parent]
                arm.edit_bones[name].use_connect = False
        bpy.ops.object.mode_set(mode="OBJECT")

        me = bpy.data.meshes.new(self.name + "_Mesh")
        self.bm.normal_update()
        self.bm.to_mesh(me)
        self.bm.free()
        body = bpy.data.objects.new(self.name + "_Body", me)
        scene.collection.objects.link(body)
        for name in sorted(self.bone_index, key=self.bone_index.get):
            body.vertex_groups.new(name=name)
        for key, p in self.materials:
            m = bpy.data.materials.new(key)
            m.use_nodes = True
            bsdf = m.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Base Color"].default_value = hex_rgba(p["color"])
            bsdf.inputs["Roughness"].default_value = p["rough"]
            bsdf.inputs["Metallic"].default_value = p["metal"]
            if p["emit"]:
                bsdf.inputs["Emission Color"].default_value = hex_rgba(p["emit"])
                bsdf.inputs["Emission Strength"].default_value = p["strength"]
            me.materials.append(m)
        body.parent = rig
        mod = body.modifiers.new("Armature", "ARMATURE")
        mod.object = rig
        return rig, body


# ---------------------------------------------------------------------------
# Rig layout
# ---------------------------------------------------------------------------


class Proportions:
    def __init__(
        self,
        height,
        head,
        leg=0.44,
        shoulder=0.16,
        hip=0.085,
        arm=0.4,
        neck=0.05,
        foot=0.16,
        girth=1.0,
    ):
        self.height = height
        self.head = head  # head height
        self.hip_z = leg * height
        self.neck_len = neck * height
        self.head_base = height - head
        self.neck_base = self.head_base - self.neck_len
        self.chest_z = self.hip_z + 0.48 * (self.neck_base - self.hip_z)
        self.shoulder_z = self.neck_base - 0.035 * height
        self.shoulder_w = shoulder  # half-width in metres, measured to the shoulder joint
        self.hip_w = hip * height * girth ** 0.5
        arm_len = arm * height
        self.upper_arm = arm_len * 0.46
        self.forearm = arm_len * 0.4
        self.hand = arm_len * 0.16
        self.thigh = self.hip_z * 0.5
        self.shin = self.hip_z * 0.43
        self.ankle_z = self.hip_z - self.thigh - self.shin
        self.foot = foot * height * 0.95
        self.girth = girth
        self.head_c = Vector((0, 0, self.head_base + head * 0.5))

    # joint helpers (side = +1 left / -1 right)
    def shoulder(self, s):
        return Vector((s * self.shoulder_w, 0.0, self.shoulder_z))

    def elbow(self, s):
        return self.shoulder(s) + Vector((s * 0.025, 0.01, -self.upper_arm))

    def wrist(self, s):
        return self.elbow(s) + Vector((s * 0.012, -0.015, -self.forearm))

    def fingertip(self, s):
        return self.wrist(s) + Vector((0, -0.005, -self.hand))

    def hipj(self, s):
        return Vector((s * self.hip_w, 0.0, self.hip_z))

    def knee(self, s):
        return self.hipj(s) + Vector((0.0, -0.012, -self.thigh))

    def ankle(self, s):
        return self.knee(s) + Vector((0.0, 0.012, -self.shin))

    def toe(self, s):
        a = self.ankle(s)
        return Vector((a.x, -self.foot * 0.75, 0.02))


def add_rig(b: CharacterBuilder, p: Proportions):
    b.bone("root", (0, 0, 0), (0, 0.15, 0))
    b.bone("hips", (0, 0, p.hip_z), (0, 0, p.hip_z + 0.08), "root")
    b.bone("spine", (0, 0, p.hip_z + 0.02), (0, 0, p.chest_z), "hips")
    b.bone("chest", (0, 0, p.chest_z), (0, 0, p.neck_base), "spine")
    b.bone("neck", (0, 0, p.neck_base), (0, 0, p.head_base), "chest")
    b.bone("head", (0, 0, p.head_base), (0, 0, p.head_base + p.head), "neck")
    hc = p.head_c
    b.bone("jaw", (0, -p.head * 0.05, hc.z - p.head * 0.1), (0, -p.head * 0.42, hc.z - p.head * 0.32), "head")
    b.bone("brow", (0, -p.head * 0.3, hc.z + p.head * 0.08), (0, -p.head * 0.3, hc.z + p.head * 0.22), "head")
    for s, sfx in ((1, ".L"), (-1, ".R")):
        b.bone("upper_arm" + sfx, p.shoulder(s), p.elbow(s), "chest")
        b.bone("forearm" + sfx, p.elbow(s), p.wrist(s), "upper_arm" + sfx)
        b.bone("hand" + sfx, p.wrist(s), p.fingertip(s), "forearm" + sfx)
        b.bone("thigh" + sfx, p.hipj(s), p.knee(s), "hips")
        b.bone("shin" + sfx, p.knee(s), p.ankle(s), "thigh" + sfx)
        b.bone("foot" + sfx, p.ankle(s), p.toe(s), "shin" + sfx)


# ---------------------------------------------------------------------------
# Body part kits
# ---------------------------------------------------------------------------


def skull_head(b, p, bone_mat, socket_mat, glow_mat, paint_mats, motif="petals", teeth_mat=None):
    """Stylised calavera: big cranium, deep sockets with glowing irises, painted motifs, hinged jaw."""
    hs = p.head
    c = p.head_c + Vector((0, 0, hs * 0.04))
    rad = (hs * 0.5, hs * 0.47, hs * 0.5)
    b.sphere("head", bone_mat, c, hs * 0.5, scale=(1.0, 0.94, 1.0), seg=(24, 16))
    # cheekbones / upper jaw
    b.sphere("head", bone_mat, c + Vector((0, -hs * 0.1, -hs * 0.24)), hs * 0.36, scale=(1.05, 0.85, 0.55))
    # sockets
    for s in (1, -1):
        sc = c + Vector((s * hs * 0.19, -hs * 0.36, -hs * 0.02))
        b.sphere("head", socket_mat, sc, hs * 0.15, scale=(1.0, 0.62, 1.08), seg=(16, 10))
        b.sphere("head", glow_mat, sc + Vector((0, -hs * 0.075, 0)), hs * 0.055, seg=(12, 8))
        # tiny highlight above iris makes eyes read as alive
        b.sphere("head", bone_mat, sc + Vector((s * -hs * 0.03, -hs * 0.09, hs * 0.035)), hs * 0.017, seg=(8, 6))
    # nose: inverted heart
    for s in (1, -1):
        b.decal("head", socket_mat, c, rad, (s * 0.09, -1, -0.32), hs * 0.045, flat=0.5, stretch=(0.7, 1.2))
    # upper teeth
    tm = teeth_mat if teeth_mat is not None else bone_mat
    for i in range(-3, 4):
        x = i * hs * 0.055
        y = -hs * 0.38 + abs(i) ** 1.6 * hs * 0.012
        b.box("head", tm, c + Vector((x, y, -hs * 0.33)), (hs * 0.045, hs * 0.03, hs * 0.06))
    # jaw
    jc = c + Vector((0, -hs * 0.08, -hs * 0.42))
    b.sphere("jaw", bone_mat, jc, hs * 0.3, scale=(1.0, 0.95, 0.42))
    for i in range(-3, 4):
        x = i * hs * 0.055
        y = -hs * 0.36 + abs(i) ** 1.6 * hs * 0.012
        b.box("jaw", tm, c + Vector((x, y, -hs * 0.38)), (hs * 0.045, hs * 0.03, hs * 0.05))
    # painted brows (on the brow bone so they can emote)
    for s in (1, -1):
        b.decal("brow", paint_mats[0], c, rad, (s * 0.42, -1, 0.42), hs * 0.11, flat=0.25, stretch=(1.4, 0.35))
    # painted motifs around sockets
    pm = paint_mats
    for s in (1, -1):
        for k in range(7):
            ang = math.radians(-60 + k * 30) if s > 0 else math.radians(240 - k * 30)
            dx = s * 0.38 + 0.34 * math.cos(ang)
            dz = -0.04 - 0.36 * math.sin(ang)
            b.decal("head", pm[1 + (k % (len(pm) - 1))], c, rad, (dx, -1, dz), hs * 0.03, flat=0.45)
    if motif == "petals":
        for k in range(6):
            a = 2 * math.pi * k / 6
            b.decal("head", pm[1], c, rad, (0.16 * math.cos(a), -0.55, 0.62 + 0.16 * math.sin(a)), hs * 0.05, flat=0.3, stretch=(1.0, 1.6))
        b.decal("head", pm[2 % len(pm)], c, rad, (0, -0.55, 0.62), hs * 0.04, flat=0.4)
    elif motif == "swirl":
        for k in range(9):
            a = k * 0.75
            r = 0.04 + k * 0.03
            b.decal("head", pm[1], c, rad, (r * math.cos(a), -0.6, 0.62 + r * math.sin(a)), hs * 0.026, flat=0.4)
        for s in (1, -1):
            b.decal("head", pm[2 % len(pm)], c, rad, (s * 0.85, -0.6, -0.25), hs * 0.06, flat=0.3, stretch=(1, 1.8))
    elif motif == "hearts":
        for s in (-1, 0, 1):
            b.decal("head", pm[1], c, rad, (s * 0.22, -0.6, 0.6 - abs(s) * 0.08), hs * 0.045, flat=0.35)
        b.decal("head", pm[2 % len(pm)], c, rad, (0, -1, -0.62), hs * 0.035, flat=0.4)
    # neck vertebrae
    for i in range(3):
        z = p.neck_base + (p.head_base - p.neck_base) * (i + 0.3) / 3
        b.sphere("neck", bone_mat, (0, hs * 0.02, z), hs * 0.075, scale=(1.1, 1.0, 0.7), seg=(10, 6))


def human_head(b, p, skin, eye_white, iris, dark, cheek, lip):
    hs = p.head
    c = p.head_c
    rad = (hs * 0.47, hs * 0.46, hs * 0.5)
    b.sphere("head", skin, c, 1.0, scale=rad, seg=(24, 16))
    # jaw/chin volume
    b.sphere("jaw", skin, c + Vector((0, -hs * 0.1, -hs * 0.27)), hs * 0.3, scale=(1.0, 0.9, 0.6))
    for s in (1, -1):
        b.sphere("head", skin, c + Vector((s * hs * 0.47, 0, -hs * 0.02)), hs * 0.09, scale=(0.5, 0.8, 1.0))
        ec = c + Vector((s * hs * 0.17, -hs * 0.37, hs * 0.02))
        b.sphere("head", eye_white, ec, hs * 0.1, scale=(0.9, 0.6, 1.05), seg=(14, 10))
        b.sphere("head", iris, ec + Vector((0, -hs * 0.05, -hs * 0.005)), hs * 0.06, scale=(1, 0.55, 1.1), seg=(12, 8))
        b.sphere("head", eye_white, ec + Vector((s * -hs * 0.02, -hs * 0.085, hs * 0.03)), hs * 0.016, seg=(8, 6))
        b.decal("head", cheek, c, rad, (s * 0.55, -1, -0.32), hs * 0.075, flat=0.25, stretch=(1.2, 0.8))
        b.decal("brow", dark, c, rad, (s * 0.36, -1, 0.5), hs * 0.085, flat=0.35, stretch=(1.5, 0.4))
    b.decal("head", skin, c, rad, (0, -1, -0.12), hs * 0.075, flat=0.9, stretch=(0.8, 1.0))  # nose
    b.decal("jaw", lip, c + Vector((0, -hs * 0.02, 0)), rad, (0, -1, -0.5), hs * 0.07, flat=0.35, stretch=(1.4, 0.45))


def neck_skin(b, p, mat):
    b.limb("neck", mat, (0, 0, p.neck_base - 0.02), (0, 0, p.head_base + p.head * 0.15), p.head * 0.16, p.head * 0.15)


def torso(b, p, mat_low, mat_high, rx=0.16, ry=0.11, waist=0.85, chest_scale=1.0, shoulders_mat=None):
    """Two-piece torso: waist piece on spine, chest piece on chest bone."""
    g = p.girth
    rx *= g
    ry *= g
    b.cyl("spine", mat_low, (0, 0, (p.hip_z + p.chest_z) / 2), rx * 0.92, rx * waist, p.chest_z - p.hip_z + 0.04, scale=(1, ry / rx, 1), seg=20)
    top = p.neck_base + 0.01
    b.cyl("chest", mat_high, (0, 0, (p.chest_z + top) / 2), rx * waist * 1.0, rx * 0.95 * chest_scale, top - p.chest_z, scale=(1, ry / rx, 1), seg=20)
    b.sphere("chest", mat_high, (0, 0, top - 0.005), rx * 0.95 * chest_scale, scale=(1, ry / rx, 0.38), seg=(20, 10))
    sm = shoulders_mat if shoulders_mat is not None else mat_high
    for s in (1, -1):
        b.sphere("chest", sm, p.shoulder(s) + Vector((0, 0, -0.01)), 0.055 * g ** 0.5 * p.height / 1.6, seg=(12, 8))
    # pelvis
    b.sphere("hips", mat_low, (0, 0, p.hip_z + 0.01), rx * 0.95, scale=(1, ry / rx, 0.7), seg=(20, 10))


def arms(b, p, upper_mat, lower_mat, hand_mat, kind="human", cuff_mat=None, sleeve_r=0.045, bone_mat=None):
    sc = p.height / 1.6
    for s, sfx in ((1, ".L"), (-1, ".R")):
        sh, el, wr, ft = p.shoulder(s), p.elbow(s), p.wrist(s), p.fingertip(s)
        if kind == "skeleton":
            bm = bone_mat
            if upper_mat is not None:
                b.limb("upper_arm" + sfx, upper_mat, sh, el + (sh - el) * 0.15, sleeve_r * sc, sleeve_r * 0.95 * sc, ext=0.02)
                # sleeve cuff
                b.limb("upper_arm" + sfx, cuff_mat or upper_mat, el + (sh - el) * 0.22, el + (sh - el) * 0.12, sleeve_r * 1.18 * sc)
            b.limb("upper_arm" + sfx, bm, sh, el, 0.016 * sc, 0.014 * sc)
            b.sphere("forearm" + sfx, bm, el, 0.024 * sc, seg=(10, 6))
            off = Vector((s * 0.009 * sc, 0, 0))
            b.limb("forearm" + sfx, bm, el + off, wr + off, 0.011 * sc, 0.009 * sc)
            b.limb("forearm" + sfx, bm, el - off, wr - off, 0.010 * sc, 0.010 * sc)
            if lower_mat is not None:
                b.limb("forearm" + sfx, lower_mat, el, el + (wr - el) * 0.55, sleeve_r * sc, sleeve_r * 1.25 * sc)
            b.sphere("hand" + sfx, bm, wr + Vector((0, 0, -0.025 * sc)), 0.03 * sc, scale=(0.6, 1.0, 1.0), seg=(10, 6))
            for k in range(4):
                fy = (k - 1.5) * 0.013 * sc
                base = wr + Vector((0, fy, -0.045 * sc))
                b.limb("hand" + sfx, bm, base, base + Vector((s * 0.004, fy * 0.3, -0.05 * sc)), 0.0055 * sc, 0.0045 * sc, seg=6)
            tb = wr + Vector((0, -0.025 * sc, -0.02 * sc))
            b.limb("hand" + sfx, bm, tb, tb + Vector((s * 0.01, -0.025 * sc, -0.03 * sc)), 0.0065 * sc, 0.005 * sc, seg=6)
        else:
            b.limb("upper_arm" + sfx, upper_mat, sh, el, sleeve_r * sc, sleeve_r * 0.85 * sc, ext=0.02)
            b.sphere("forearm" + sfx, upper_mat if lower_mat is None else lower_mat, el, sleeve_r * 0.85 * sc, seg=(12, 8))
            b.limb("forearm" + sfx, lower_mat or upper_mat, el, wr, sleeve_r * 0.82 * sc, sleeve_r * 0.62 * sc)
            if cuff_mat is not None:
                b.limb("forearm" + sfx, cuff_mat, wr + (el - wr) * 0.18, wr + (el - wr) * 0.05, sleeve_r * 0.75 * sc)
            # mitten hand + thumb
            hc = wr + (ft - wr) * 0.45
            b.sphere("hand" + sfx, hand_mat, hc, 0.034 * sc, scale=(0.62, 0.95, 1.25), seg=(12, 8))
            b.sphere("hand" + sfx, hand_mat, hc + Vector((s * 0.004, -0.028 * sc, 0.01 * sc)), 0.013 * sc, scale=(1, 1, 1.6), seg=(8, 6))


def legs(b, p, thigh_mat, shin_mat, shoe_mat, kind="human", r=0.06, bone_mat=None, cuff_mat=None):
    sc = p.height / 1.6
    for s, sfx in ((1, ".L"), (-1, ".R")):
        hj, kn, an, to = p.hipj(s), p.knee(s), p.ankle(s), p.toe(s)
        if kind == "skeleton":
            if thigh_mat is not None:
                b.limb("thigh" + sfx, thigh_mat, hj + Vector((0, 0, 0.03)), kn, r * sc, r * 0.85 * sc)
            else:
                b.limb("thigh" + sfx, bone_mat, hj, kn, 0.02 * sc, 0.017 * sc)
            if shin_mat is not None:
                b.limb("shin" + sfx, shin_mat, kn, an + (kn - an) * 0.2, r * 0.85 * sc, r * 0.95 * sc)
                if cuff_mat is not None:
                    b.limb("shin" + sfx, cuff_mat, an + (kn - an) * 0.27, an + (kn - an) * 0.17, r * 1.0 * sc)
            b.sphere("shin" + sfx, bone_mat, kn, 0.026 * sc, seg=(10, 6))
            b.limb("shin" + sfx, bone_mat, kn, an, 0.016 * sc, 0.013 * sc)
        else:
            b.limb("thigh" + sfx, thigh_mat, hj + Vector((0, 0, 0.03)), kn, r * sc, r * 0.82 * sc)
            b.sphere("shin" + sfx, shin_mat, kn, r * 0.8 * sc, seg=(12, 8))
            b.limb("shin" + sfx, shin_mat, kn, an + Vector((0, 0, 0.02)), r * 0.78 * sc, r * 0.66 * sc)
            if cuff_mat is not None:
                b.limb("shin" + sfx, cuff_mat, an + Vector((0, 0, 0.08 * sc)), an + Vector((0, 0, 0.03 * sc)), r * 0.78 * sc)
        # shoe / bony foot
        fm = shoe_mat if shoe_mat is not None else bone_mat
        fl = (an - to).length
        mid = Vector((an.x, (an.y + to.y) / 2 - 0.01, 0.035 * sc))
        if shoe_mat is not None:
            b.sphere("foot" + sfx, fm, mid, 1.0, scale=(0.05 * sc, fl * 0.62, 0.04 * sc), seg=(14, 8))
            b.box("foot" + sfx, fm, (mid.x, mid.y, 0.012 * sc), (0.095 * sc, fl * 1.2, 0.022 * sc))
        else:
            b.sphere("foot" + sfx, fm, mid + Vector((0, 0.02, 0)), 1.0, scale=(0.035 * sc, fl * 0.55, 0.025 * sc), seg=(12, 6))


def skirt(b, p, mat, top_r, hem_r, hem_z, stripes=None, ry=0.8, bone="hips"):
    top_z = p.hip_z + 0.08 * p.height / 1.6
    b.cyl(bone, mat, (0, 0, (top_z + hem_z) / 2), hem_r, top_r, top_z - hem_z, scale=(1, ry, 1), seg=28)
    if stripes:
        for i, (m, frac) in enumerate(stripes):
            z = hem_z + (top_z - hem_z) * frac
            rr = hem_r + (top_r - hem_r) * frac
            b.torus(bone, m, (0, 0, z), rr * 1.005, 0.012 * p.height / 1.6, scale=(1, ry, 1), seg=(32, 6))


# ---------------------------------------------------------------------------
# Characters
# ---------------------------------------------------------------------------


def build_nico():
    """Nico Altamar — 12-year-old living musician (the player)."""
    b = CharacterBuilder("Nico")
    p = Proportions(1.38, 0.38, leg=0.37, shoulder=0.165, hip=0.075, arm=0.38, neck=0.035, foot=0.17)
    add_rig(b, p)
    skin = b.mat("Skin", "#B9774E", 0.6)
    white = b.mat("EyeWhite", "#FBF4EA", 0.3)
    iris = b.mat("Iris", "#2B1A12", 0.2)
    dark = b.mat("Hair", "#24150F", 0.55)
    cheek = b.mat("Cheek", "#D9775E", 0.7)
    lip = b.mat("Lip", "#7A3326", 0.6)
    shirt = b.mat("Cloth_Shirt", "#F2B134", 0.85)
    vest = b.mat("Cloth_Vest", "#1F7A78", 0.8)
    trim = b.mat("Cloth_Trim", "#E4572E", 0.75)
    jeans = b.mat("Cloth_Pants", "#2F4A7A", 0.9)
    shoes = b.mat("Shoes", "#C8352B", 0.55)
    sole = b.mat("Sole", "#F4E7CE", 0.8)
    human_head(b, p, skin, white, iris, dark, cheek, lip)
    hs, c = p.head, p.head_c
    # Messy hair: cap + clumps + signature front tuft
    b.sphere("head", dark, c + Vector((0, hs * 0.04, hs * 0.08)), hs * 0.5, scale=(1.04, 1.0, 0.92), seg=(22, 14))
    for k, (dx, dz, sz) in enumerate([(-0.3, 0.32, 0.17), (0.0, 0.42, 0.2), (0.3, 0.32, 0.16), (-0.18, 0.4, 0.15), (0.2, 0.42, 0.15)]):
        b.sphere("head", dark, c + Vector((dx * hs, -hs * 0.26, dz * hs)), sz * hs, scale=(1.2, 0.9, 0.8), seg=(12, 8))
    b.sphere("head", dark, c + Vector((hs * 0.08, -hs * 0.33, hs * 0.5)), hs * 0.1, scale=(0.6, 0.8, 1.6), rot=(35, 0, -20), seg=(10, 8))
    for s in (1, -1):
        b.sphere("head", dark, c + Vector((s * hs * 0.44, hs * 0.05, hs * 0.08)), hs * 0.13, scale=(0.5, 1.0, 1.4), seg=(10, 8))
    neck_skin(b, p, skin)
    torso(b, p, shirt, shirt, rx=0.15, ry=0.11, waist=0.9)
    # open vest panels over the shirt
    for s in (1, -1):
        b.cyl("chest", vest, (s * 0.075, -0.015, (p.chest_z + p.neck_base) / 2 - 0.01), 0.085, 0.08, p.neck_base - p.chest_z + 0.03, scale=(0.75, 0.8, 1), seg=14)
        b.cyl("spine", vest, (s * 0.075, -0.012, (p.hip_z + p.chest_z) / 2 + 0.02), 0.092, 0.085, p.chest_z - p.hip_z, scale=(0.75, 0.8, 1), seg=14)
    b.cyl("chest", vest, (0, 0.04, (p.chest_z + p.neck_base) / 2), 0.13, 0.135, p.neck_base - p.chest_z + 0.03, scale=(1, 0.55, 1), seg=16)
    # embroidered trim dots down the vest
    for i in range(5):
        z = p.hip_z + 0.05 + i * 0.07
        for s in (1, -1):
            b.sphere("chest" if z > p.chest_z else "spine", trim, (s * 0.04, -0.105, z), 0.011, seg=(8, 6))
    # sash belt
    b.torus("hips", trim, (0, 0, p.hip_z + 0.06), 0.15, 0.018, scale=(1, 0.75, 1), seg=(28, 6))
    arms(b, p, shirt, skin, skin, cuff_mat=trim, sleeve_r=0.05)
    legs(b, p, jeans, jeans, shoes, r=0.062, cuff_mat=sole)
    # guitar strap across chest
    b.limb("chest", b.mat("Strap", "#6B3A1E", 0.7), (0.13, -0.11, p.neck_base - 0.02), (-0.14, -0.1, p.chest_z - 0.07), 0.012, squash=0.4)
    return b


def build_abuela():
    """Abuela Inés — the living grandmother, keeper of the family altar."""
    b = CharacterBuilder("AbuelaInes")
    p = Proportions(1.42, 0.33, leg=0.38, shoulder=0.215, hip=0.09, arm=0.37, neck=0.03, girth=1.25)
    add_rig(b, p)
    skin = b.mat("Skin", "#9C6444", 0.65)
    white = b.mat("EyeWhite", "#FBF4EA", 0.3)
    iris = b.mat("Iris", "#3A2416", 0.2)
    hair = b.mat("Hair", "#D9D3CB", 0.7)
    cheek = b.mat("Cheek", "#C86B58", 0.7)
    lip = b.mat("Lip", "#6E2F24", 0.6)
    blouse = b.mat("Cloth_Blouse", "#F4E7CE", 0.9)
    rebozo = b.mat("Cloth_Rebozo", "#6A2C8C", 0.85)
    rebozo2 = b.mat("Cloth_RebozoStripe", "#E0A93B", 0.8)
    skirtm = b.mat("Cloth_Skirt", "#1E5C4A", 0.9)
    apron = b.mat("Cloth_Apron", "#E36A7A", 0.85)
    shoes = b.mat("Shoes", "#2A1A14", 0.5)
    glasses = b.mat("Glasses", "#B88A3A", 0.3, metal=0.8)
    human_head(b, p, skin, white, iris, b.mat("Brow", "#8E857D", 0.7), cheek, lip)
    hs, c = p.head, p.head_c
    b.sphere("head", hair, c + Vector((0, hs * 0.05, hs * 0.1)), hs * 0.5, scale=(1.03, 0.98, 0.88), seg=(22, 14))
    b.sphere("head", hair, c + Vector((0, hs * 0.38, hs * 0.22)), hs * 0.22, scale=(1, 0.9, 0.9), seg=(14, 10))  # bun
    b.torus("head", rebozo2, c + Vector((0, hs * 0.38, hs * 0.22)), hs * 0.2, hs * 0.03, rot=(90, 0, 0), seg=(20, 6))
    for s in (1, -1):  # round spectacles
        b.torus("head", glasses, c + Vector((s * hs * 0.17, -hs * 0.48, hs * 0.02)), hs * 0.1, hs * 0.012, rot=(90, 0, 0), seg=(18, 5))
    b.limb("head", glasses, c + Vector((hs * 0.07, -hs * 0.49, hs * 0.03)), c + Vector((-hs * 0.07, -hs * 0.49, hs * 0.03)), hs * 0.01, seg=5)
    neck_skin(b, p, skin)
    torso(b, p, blouse, blouse, rx=0.17, ry=0.13, waist=0.98)
    # rebozo shawl draped over shoulders
    b.cyl("chest", rebozo, (0, 0.0, p.neck_base - 0.08), 0.28, 0.13, 0.2, scale=(1, 0.72, 1), seg=26)
    b.torus("chest", rebozo2, (0, 0.0, p.neck_base - 0.17), 0.265, 0.012, scale=(1, 0.74, 1), seg=(32, 5))
    for i in range(9):  # tassel fringe
        a = math.radians(200 + i * 17.5)
        b.limb("chest", rebozo2, (0.27 * math.cos(a), 0.2 * math.sin(a), p.neck_base - 0.18), (0.28 * math.cos(a), 0.21 * math.sin(a), p.neck_base - 0.24), 0.008, 0.004, seg=5)
    skirt(b, p, skirtm, 0.2, 0.3, 0.04, stripes=[(rebozo2, 0.12), (apron, 0.2)])
    b.cyl("hips", apron, (0, -0.16, p.hip_z - 0.16), 0.16, 0.15, 0.42, scale=(1, 0.25, 1), seg=16)
    for i in range(3):
        b.sphere("hips", rebozo2, (-0.06 + i * 0.06, -0.205, p.hip_z - 0.25), 0.018, scale=(1, 0.4, 1), seg=(8, 6))
    arms(b, p, blouse, skin, skin, cuff_mat=rebozo2, sleeve_r=0.055)
    legs(b, p, skin, skin, shoes, r=0.05)
    return b


def build_teo():
    """Don Teo — tall, gentle street accordionist who teaches Nico the Calling Tune."""
    b = CharacterBuilder("DonTeo")
    p = Proportions(1.82, 0.3, leg=0.46, shoulder=0.165, hip=0.075, arm=0.42, neck=0.05)
    add_rig(b, p)
    skin = b.mat("Skin", "#8A5636", 0.6)
    white = b.mat("EyeWhite", "#FBF4EA", 0.3)
    iris = b.mat("Iris", "#1E140E", 0.2)
    dark = b.mat("Hair", "#3B3B3B", 0.6)
    cheek = b.mat("Cheek", "#B4604A", 0.7)
    lip = b.mat("Lip", "#5E2A20", 0.6)
    shirt = b.mat("Cloth_Shirt", "#EDE4D3", 0.9)
    vest = b.mat("Cloth_Vest", "#2B2238", 0.8)
    sash = b.mat("Cloth_Sash", "#C8352B", 0.75)
    pants = b.mat("Cloth_Pants", "#22202A", 0.9)
    shoes = b.mat("Shoes", "#5A3420", 0.45)
    straw = b.mat("Straw", "#D8B26A", 0.9)
    ribbon = b.mat("Ribbon", "#1F7A78", 0.7)
    human_head(b, p, skin, white, iris, dark, cheek, lip)
    hs, c = p.head, p.head_c
    b.sphere("head", dark, c + Vector((0, hs * 0.08, hs * 0.06)), hs * 0.5, scale=(1.02, 0.95, 0.85), seg=(20, 12))
    # grand curled moustache
    for s in (1, -1):
        b.sphere("jaw", dark, c + Vector((s * hs * 0.1, -hs * 0.45, -hs * 0.17)), hs * 0.09, scale=(1.5, 0.6, 0.55), rot=(0, s * 15, 0), seg=(12, 8))
        b.sphere("jaw", dark, c + Vector((s * hs * 0.25, -hs * 0.4, -hs * 0.12)), hs * 0.045, scale=(1, 0.7, 1), seg=(8, 6))
    # flat-crowned straw hat
    b.cyl("head", straw, c + Vector((0, 0, hs * 0.36)), hs * 0.95, hs * 0.92, hs * 0.04, seg=32)
    b.cyl("head", straw, c + Vector((0, 0, hs * 0.5)), hs * 0.42, hs * 0.38, hs * 0.26, seg=24)
    b.cyl("head", ribbon, c + Vector((0, 0, hs * 0.43)), hs * 0.43, hs * 0.425, hs * 0.07, seg=24)
    neck_skin(b, p, skin)
    torso(b, p, shirt, shirt, rx=0.14, ry=0.1, waist=0.85)
    b.cyl("chest", vest, (0, 0.005, (p.chest_z + p.neck_base) / 2 - 0.02), 0.13, 0.142, p.neck_base - p.chest_z, scale=(1, 0.76, 1), seg=20)
    b.cyl("spine", vest, (0, 0.005, (p.hip_z + p.chest_z) / 2 + 0.02), 0.125, 0.13, p.chest_z - p.hip_z, scale=(1, 0.76, 1), seg=20)
    for i in range(4):
        b.sphere("chest" if i < 2 else "spine", straw, (0.02, -0.105, p.neck_base - 0.1 - i * 0.08), 0.012, seg=(8, 6))
    b.torus("hips", sash, (0, 0, p.hip_z + 0.05), 0.135, 0.03, scale=(1, 0.78, 1), seg=(28, 8))
    b.limb("hips", sash, (0.1, -0.08, p.hip_z + 0.04), (0.14, -0.08, p.hip_z - 0.2), 0.025, 0.035, squash=0.4)
    arms(b, p, shirt, shirt, skin, cuff_mat=sash, sleeve_r=0.045)
    legs(b, p, pants, pants, shoes, r=0.055)
    return b


def build_paloma():
    """Paloma — teen marigold vendor with a quick wit and a sharp ear."""
    b = CharacterBuilder("Paloma")
    p = Proportions(1.6, 0.34, leg=0.42, shoulder=0.155, hip=0.08, arm=0.4, neck=0.045)
    add_rig(b, p)
    skin = b.mat("Skin", "#C68A5E", 0.6)
    white = b.mat("EyeWhite", "#FBF4EA", 0.3)
    iris = b.mat("Iris", "#3B2212", 0.2)
    hair = b.mat("Hair", "#1A0F0B", 0.5)
    cheek = b.mat("Cheek", "#DB7A62", 0.7)
    lip = b.mat("Lip", "#9A3B2E", 0.55)
    blouse = b.mat("Cloth_Blouse", "#F2C14E", 0.85)
    skirtm = b.mat("Cloth_Skirt", "#2A5FA8", 0.85)
    trim = b.mat("Cloth_Trim", "#F4E7CE", 0.8)
    apron = b.mat("Cloth_Apron", "#E4572E", 0.8)
    shoes = b.mat("Shoes", "#3A2418", 0.5)
    marigold = b.mat("Marigold", "#FF9A1F", 0.6, emit="#FF7A00", strength=0.6)
    human_head(b, p, skin, white, iris, hair, cheek, lip)
    hs, c = p.head, p.head_c
    b.sphere("head", hair, c + Vector((0, hs * 0.05, hs * 0.08)), hs * 0.5, scale=(1.03, 0.98, 0.9), seg=(22, 14))
    b.sphere("head", hair, c + Vector((0, -hs * 0.3, hs * 0.34)), hs * 0.25, scale=(1.5, 0.6, 0.55), rot=(-20, 0, 0), seg=(14, 8))
    # high ponytail
    b.sphere("head", hair, c + Vector((0, hs * 0.42, hs * 0.3)), hs * 0.13, seg=(12, 8))
    for k in range(4):
        b.sphere("head", hair, c + Vector((0, hs * (0.55 + k * 0.05), hs * (0.15 - k * 0.2))), hs * (0.13 - k * 0.02), scale=(1, 1, 1.5), seg=(12, 8))
    # marigold tucked behind ear
    fc = c + Vector((hs * 0.48, -hs * 0.05, hs * 0.2))
    for k in range(8):
        a = 2 * math.pi * k / 8
        b.sphere("head", marigold, fc + Vector((0, hs * 0.07 * math.cos(a), hs * 0.07 * math.sin(a))), hs * 0.05, seg=(8, 6))
    b.sphere("head", marigold, fc + Vector((hs * 0.03, 0, 0)), hs * 0.06, seg=(8, 6))
    neck_skin(b, p, skin)
    torso(b, p, blouse, blouse, rx=0.14, ry=0.1, waist=0.8)
    b.torus("chest", trim, (0, 0, p.neck_base - 0.02), 0.12, 0.014, scale=(1, 0.75, 1), seg=(24, 6))
    skirt(b, p, skirtm, 0.16, 0.3, p.ankle_z + 0.16, stripes=[(trim, 0.05), (apron, 0.12), (trim, 0.19)])
    b.cyl("hips", apron, (0, -0.13, p.hip_z - 0.12), 0.13, 0.12, 0.32, scale=(1, 0.25, 1), seg=16)
    arms(b, p, blouse, skin, skin, sleeve_r=0.05)
    legs(b, p, skin, skin, shoes, r=0.045)
    return b


def build_ofelio():
    """Ofelio, Warden of the Petal Landing — lanky skeletal gatekeeper with a lantern."""
    b = CharacterBuilder("WardenOfelio")
    p = Proportions(2.02, 0.36, leg=0.47, shoulder=0.165, hip=0.06, arm=0.44, neck=0.06)
    add_rig(b, p)
    bone = b.mat("Bone", "#F1E6D2", 0.55)
    socket = b.mat("Socket", "#1A1030", 0.8)
    glow = b.mat("Glow_Eyes", "#FFC75A", 0.3, emit="#FFB13B", strength=6.0)
    paints = [b.mat("Paint_Brow", "#2B3A8C", 0.6), b.mat("Paint_A", "#2FA4D7", 0.5), b.mat("Paint_B", "#E8B931", 0.5), b.mat("Paint_C", "#1F7A78", 0.5)]
    coat = b.mat("Cloth_Coat", "#232E6B", 0.8)
    lining = b.mat("Cloth_Lining", "#C8352B", 0.75)
    gold = b.mat("Gold", "#E3B04B", 0.35, metal=0.85)
    hatm = b.mat("Cloth_Hat", "#1A1838", 0.7)
    marigold = b.mat("Marigold", "#FF9A1F", 0.6, emit="#FF7A00", strength=0.8)
    pants = b.mat("Cloth_Pants", "#1A1838", 0.85)
    skull_head(b, p, bone, socket, glow, paints, motif="swirl")
    hs, c = p.head, p.head_c
    # tall crooked stovepipe hat with a marigold band
    b.cyl("head", hatm, c + Vector((0, 0.01, hs * 0.44)), hs * 0.62, hs * 0.6, hs * 0.035, seg=28)
    b.cyl("head", hatm, c + Vector((0.0, 0.02, hs * 0.78)), hs * 0.32, hs * 0.36, hs * 0.66, rot=(0, -6, 0), seg=22)
    for k in range(14):
        a = 2 * math.pi * k / 14
        b.sphere("head", marigold, c + Vector((hs * 0.335 * math.cos(a), 0.02 + hs * 0.335 * math.sin(a), hs * 0.53)), hs * 0.05, seg=(8, 6))
    # long coat with flared tails
    b.cyl("chest", coat, (0, 0, (p.chest_z + p.neck_base) / 2), 0.12, 0.15, p.neck_base - p.chest_z + 0.03, scale=(1, 0.72, 1), seg=20)
    b.cyl("spine", coat, (0, 0, (p.hip_z + p.chest_z) / 2 + 0.02), 0.12, 0.115, p.chest_z - p.hip_z + 0.02, scale=(1, 0.72, 1), seg=20)
    b.cyl("hips", coat, (0, 0.01, p.hip_z - 0.22), 0.25, 0.13, 0.52, scale=(1, 0.72, 1), seg=24)
    b.cyl("hips", lining, (0, 0.012, p.hip_z - 0.475), 0.248, 0.245, 0.02, scale=(1, 0.72, 1), seg=24)
    b.cyl("chest", lining, (0, 0, p.neck_base + 0.02), 0.11, 0.07, 0.07, scale=(1, 0.8, 1), seg=18)  # high collar
    for i in range(5):
        z = p.neck_base - 0.06 - i * 0.085
        b.sphere("chest" if z > p.chest_z else "spine", gold, (0.03, -0.11, z), 0.016, seg=(8, 6))
    for s in (1, -1):  # epaulettes
        b.sphere("chest", gold, p.shoulder(s) + Vector((0, 0, 0.02)), 0.05, scale=(1.3, 1, 0.45), seg=(12, 6))
    b.sphere("chest", bone, (0, -0.02, p.neck_base + 0.035), 0.05, scale=(1.4, 1, 0.5))  # collarbone peek
    arms(b, p, coat, coat, None, kind="skeleton", bone_mat=bone, cuff_mat=gold, sleeve_r=0.04)
    legs(b, p, pants, pants, None, kind="skeleton", bone_mat=bone, r=0.04)
    return b


def build_marisol():
    """Marisol — small, round spirit singer who has forgotten her own song."""
    b = CharacterBuilder("Marisol")
    p = Proportions(1.36, 0.36, leg=0.36, shoulder=0.19, hip=0.09, arm=0.37, neck=0.035, girth=1.2)
    add_rig(b, p)
    bone = b.mat("Bone", "#F6EADB", 0.55)
    socket = b.mat("Socket", "#2A1030", 0.8)
    glow = b.mat("Glow_Eyes", "#7EF0E0", 0.3, emit="#3FE0D0", strength=6.0)
    paints = [b.mat("Paint_Brow", "#8C1D5E", 0.6), b.mat("Paint_A", "#F06292", 0.5), b.mat("Paint_B", "#FFB300", 0.5), b.mat("Paint_C", "#7E57C2", 0.5)]
    shawl = b.mat("Cloth_Shawl", "#D9467A", 0.85)
    dress = b.mat("Cloth_Dress", "#F4E7CE", 0.85)
    stripe1 = b.mat("Cloth_StripeA", "#1F7A78", 0.8)
    stripe2 = b.mat("Cloth_StripeB", "#E8B931", 0.8)
    flowers = [b.mat("Flower_A", "#FF9A1F", 0.6, emit="#FF7A00", strength=0.5), b.mat("Flower_B", "#F06292", 0.6), b.mat("Flower_C", "#FFE066", 0.6)]
    leaf = b.mat("Leaf", "#3E8E4E", 0.7)
    hairm = b.mat("Hair", "#2B1A2E", 0.6)
    skull_head(b, p, bone, socket, glow, paints, motif="hearts")
    hs, c = p.head, p.head_c
    # flower crown
    for k in range(11):
        a = math.radians(-20 + k * 22)
        pos = c + Vector((hs * 0.47 * math.cos(a), hs * 0.47 * math.sin(a) * 0.95, hs * 0.3))
        b.sphere("head", flowers[k % 3], pos, hs * 0.08, scale=(1, 1, 0.7), seg=(10, 6))
        b.sphere("head", leaf, pos + Vector((0, 0, -hs * 0.05)), hs * 0.06, scale=(1.4, 0.6, 0.4), rot=(0, 0, math.degrees(a)), seg=(8, 6))
    # long single braid down the back
    for k in range(7):
        b.sphere("head", hairm, c + Vector((0, hs * 0.48 + k * 0.01, -hs * (0.05 + k * 0.17))), hs * (0.11 - k * 0.006), scale=(1, 0.9, 1.25), seg=(10, 8))
    b.sphere("head", flowers[1], c + Vector((0, hs * 0.55, -hs * 1.25)), hs * 0.07, seg=(8, 6))
    torso(b, p, dress, dress, rx=0.15, ry=0.12, waist=1.0)
    b.cyl("chest", shawl, (0, 0.0, p.neck_base - 0.07), 0.26, 0.12, 0.18, scale=(1, 0.76, 1), seg=24)
    for i in range(12):  # scalloped edge
        a = 2 * math.pi * i / 12
        b.sphere("chest", shawl, (0.255 * math.cos(a), 0.19 * math.sin(a), p.neck_base - 0.16), 0.03, seg=(8, 6))
    skirt(b, p, dress, 0.18, 0.34, 0.05, stripes=[(stripe1, 0.08), (stripe2, 0.16), (stripe1, 0.24), (stripe2, 0.5)], ry=0.85)
    arms(b, p, None, shawl, None, kind="skeleton", bone_mat=bone, sleeve_r=0.04)
    legs(b, p, None, None, None, kind="skeleton", bone_mat=bone)
    return b


def build_spirit_stout():
    """Ambient spirit: stout trumpet-player type in a striped poncho."""
    b = CharacterBuilder("SpiritStout")
    p = Proportions(1.58, 0.36, leg=0.38, shoulder=0.235, hip=0.09, arm=0.38, neck=0.03, girth=1.35)
    add_rig(b, p)
    bone = b.mat("Bone", "#EFE3CE", 0.55)
    socket = b.mat("Socket", "#1C1226", 0.8)
    glow = b.mat("Glow_Eyes", "#FF8A5B", 0.3, emit="#FF6A3B", strength=6.0)
    paints = [b.mat("Paint_Brow", "#3A1E10", 0.6), b.mat("Paint_A", "#2FA4D7", 0.5), b.mat("Paint_B", "#8BC34A", 0.5)]
    poncho = b.mat("Cloth_Poncho", "#C8352B", 0.85)
    ps = [b.mat("Cloth_StripeA", "#F2B134", 0.8), b.mat("Cloth_StripeB", "#1F7A78", 0.8)]
    pants = b.mat("Cloth_Pants", "#4A3426", 0.9)
    hatm = b.mat("Straw", "#C9A25C", 0.9)
    skull_head(b, p, bone, socket, glow, paints, motif="petals")
    hs, c = p.head, p.head_c
    # painted moustache
    for s in (1, -1):
        b.sphere("head", paints[0], c + Vector((s * hs * 0.12, -hs * 0.46, -hs * 0.2)), hs * 0.08, scale=(1.6, 0.4, 0.5), rot=(0, s * -20, 0), seg=(10, 6))
    b.cyl("head", hatm, c + Vector((0, 0, hs * 0.38)), hs * 0.8, hs * 0.75, hs * 0.04, seg=28)
    b.cyl("head", hatm, c + Vector((0, 0, hs * 0.52)), hs * 0.35, hs * 0.22, hs * 0.26, seg=20)
    torso(b, p, pants, poncho, rx=0.17, ry=0.14, waist=1.05)
    b.cyl("chest", poncho, (0, 0, p.chest_z - 0.02), 0.34, 0.12, p.neck_base - p.chest_z + 0.1, scale=(1, 0.78, 1), seg=4, rot=(0, 0, 45))
    for i, m in enumerate(ps):
        b.cyl("chest", m, (0, 0, p.chest_z - 0.02 + 0.04 + i * 0.05), 0.31 - i * 0.04 - 0.035, 0.31 - i * 0.04 - 0.055, 0.02, scale=(1.01, 0.79, 1), seg=4, rot=(0, 0, 45))
    arms(b, p, None, None, None, kind="skeleton", bone_mat=bone)
    legs(b, p, pants, pants, None, kind="skeleton", bone_mat=bone, r=0.07)
    return b


def build_spirit_dancer():
    """Ambient spirit: slender dancer with a tiered ruffled skirt."""
    b = CharacterBuilder("SpiritDancer")
    p = Proportions(1.72, 0.33, leg=0.45, shoulder=0.14, hip=0.07, arm=0.42, neck=0.06)
    add_rig(b, p)
    bone = b.mat("Bone", "#F7EEDF", 0.55)
    socket = b.mat("Socket", "#1A1030", 0.8)
    glow = b.mat("Glow_Eyes", "#C59BFF", 0.3, emit="#A070FF", strength=6.0)
    paints = [b.mat("Paint_Brow", "#3A1050", 0.6), b.mat("Paint_A", "#E4572E", 0.5), b.mat("Paint_B", "#2FA4D7", 0.5), b.mat("Paint_C", "#F2B134", 0.5)]
    tiers = [b.mat("Cloth_TierA", "#7E3FB0", 0.8), b.mat("Cloth_TierB", "#D9467A", 0.8), b.mat("Cloth_TierC", "#F2B134", 0.8)]
    bodice = b.mat("Cloth_Bodice", "#2B2238", 0.8)
    rose = b.mat("Flower_A", "#E43F5A", 0.6)
    skull_head(b, p, bone, socket, glow, paints, motif="petals")
    hs, c = p.head, p.head_c
    b.sphere("head", rose, c + Vector((hs * 0.36, -hs * 0.05, hs * 0.36)), hs * 0.12, seg=(12, 8))
    b.sphere("head", tiers[1], c + Vector((hs * 0.3, hs * 0.08, hs * 0.38)), hs * 0.08, scale=(1.4, 0.6, 0.4), seg=(8, 6))
    torso(b, p, bodice, bodice, rx=0.12, ry=0.09, waist=0.75)
    for i, m in enumerate(tiers):
        top = p.hip_z + 0.05 - i * 0.2
        b.cyl("hips", m, (0, 0, top - 0.12), 0.24 + i * 0.07, 0.15 + i * 0.07, 0.24, scale=(1, 0.85, 1), seg=30)
    arms(b, p, None, None, None, kind="skeleton", bone_mat=bone)
    legs(b, p, None, None, None, kind="skeleton", bone_mat=bone)
    return b


# ---------------------------------------------------------------------------
# Part Two: the City of the Remembered
# ---------------------------------------------------------------------------


def build_lucho():
    """Lucho — stout luthier spirit: leather apron, round spectacles, flat cap, pencil behind the ear."""
    b = CharacterBuilder("Lucho")
    p = Proportions(1.6, 0.37, leg=0.38, shoulder=0.215, hip=0.09, arm=0.39, neck=0.03, girth=1.3)
    add_rig(b, p)
    bone = b.mat("Bone", "#EFE1C8", 0.55)
    socket = b.mat("Socket", "#21140E", 0.8)
    glow = b.mat("Glow_Eyes", "#C6F05A", 0.3, emit="#9BE03A", strength=6.0)
    paints = [b.mat("Paint_Brow", "#5A2E12", 0.6), b.mat("Paint_A", "#E4572E", 0.5), b.mat("Paint_B", "#3FB7B0", 0.5), b.mat("Paint_C", "#F2B134", 0.5)]
    shirt = b.mat("Cloth_Shirt", "#E9D9B8", 0.85)
    apron = b.mat("Leather", "#7A4A2C", 0.6)
    strap = b.mat("LeatherDark", "#4A2C1C", 0.6)
    capm = b.mat("Cloth_Cap", "#3A5A40", 0.85)
    pants = b.mat("Cloth_Pants", "#3B3350", 0.9)
    brass = b.mat("Brass", "#D9A84E", 0.3, metal=0.9)
    pencil = b.mat("Pencil", "#F2B134", 0.6)
    skull_head(b, p, bone, socket, glow, paints, motif="swirl")
    hs, c = p.head, p.head_c
    # round wire spectacles over the sockets
    for s in (1, -1):
        b.torus("head", brass, c + Vector((s * hs * 0.19, -hs * 0.47, 0)), hs * 0.13, hs * 0.012, rot=(90, 0, 0), seg=(20, 6))
    b.limb("head", brass, c + Vector((-hs * 0.07, -hs * 0.48, 0.0)), c + Vector((hs * 0.07, -hs * 0.48, 0.0)), hs * 0.01)
    # flat cap with a short brim
    b.sphere("head", capm, c + Vector((0, hs * 0.02, hs * 0.34)), hs * 0.5, scale=(1.05, 1.08, 0.42), seg=(22, 10))
    b.sphere("head", capm, c + Vector((0, -hs * 0.42, hs * 0.3)), hs * 0.3, scale=(1.1, 0.7, 0.12), seg=(16, 6))
    # pencil behind the ear
    b.limb("head", pencil, c + Vector((hs * 0.44, -hs * 0.05, hs * 0.18)), c + Vector((hs * 0.5, hs * 0.25, hs * 0.05)), hs * 0.025)
    # wood-shaving curls on the shoulder
    for k in range(3):
        b.torus("chest", b.mat("Wood", "#D9A45F", 0.8), p.shoulder(1) + Vector((-0.02 * k, -0.02, 0.03)), 0.02, 0.006, rot=(0, 90, 30 * k), seg=(10, 4))
    torso(b, p, shirt, shirt, rx=0.17, ry=0.13, waist=1.05)
    # leather apron with pocket and brass rivets
    b.box("chest", apron, (0, -0.13 * p.girth, p.chest_z + 0.08), (0.24, 0.02, 0.2))
    b.box("hips", apron, (0, -0.15 * p.girth, p.hip_z - 0.08), (0.3, 0.02, 0.42))
    b.box("hips", strap, (0, -0.165 * p.girth, p.hip_z - 0.04), (0.16, 0.012, 0.1))
    for s in (1, -1):
        b.sphere("hips", brass, (s * 0.07, -0.172 * p.girth, p.hip_z + 0.0), 0.012, seg=(8, 6))
        b.limb("chest", strap, (s * 0.1, -0.1, p.chest_z + 0.17), (s * 0.06, 0.02, p.neck_base + 0.02), 0.012)
    arms(b, p, shirt, None, None, kind="skeleton", bone_mat=bone, cuff_mat=strap, sleeve_r=0.05)
    legs(b, p, pants, pants, strap, kind="skeleton", bone_mat=bone, r=0.065)
    return b


def build_rosalba():
    """Rosalba — tall gardener spirit: wide garden hat ringed with blossoms, jade rebozo, pocketed apron."""
    b = CharacterBuilder("Rosalba")
    p = Proportions(1.78, 0.34, leg=0.46, shoulder=0.15, hip=0.075, arm=0.42, neck=0.06)
    add_rig(b, p)
    bone = b.mat("Bone", "#F2ECDF", 0.55)
    socket = b.mat("Socket", "#102226", 0.8)
    glow = b.mat("Glow_Eyes", "#9DF5D2", 0.3, emit="#5FE8B8", strength=6.0)
    paints = [b.mat("Paint_Brow", "#245E4A", 0.6), b.mat("Paint_A", "#7EC8E3", 0.5), b.mat("Paint_B", "#F7F3E3", 0.5), b.mat("Paint_C", "#A070FF", 0.5)]
    dress = b.mat("Cloth_Dress", "#3E6F64", 0.85)
    rebozo = b.mat("Cloth_Rebozo", "#8FD3B6", 0.85)
    apron = b.mat("Cloth_Apron", "#EDE3CC", 0.85)
    straw = b.mat("Straw", "#D8BE7A", 0.9)
    flowers = [b.mat("Flower_A", "#F7F3E3", 0.6, emit="#BFFFF0", strength=0.4), b.mat("Flower_B", "#7EC8E3", 0.6), b.mat("Flower_C", "#C59BFF", 0.6)]
    leaf = b.mat("Leaf", "#3E8E4E", 0.7)
    skull_head(b, p, bone, socket, glow, paints, motif="petals")
    hs, c = p.head, p.head_c
    b.cyl("head", straw, c + Vector((0, 0.02, hs * 0.36)), hs * 1.05, hs * 1.0, hs * 0.035, seg=32)
    b.sphere("head", straw, c + Vector((0, 0.02, hs * 0.42)), hs * 0.46, scale=(1, 1, 0.5), seg=(20, 10))
    for k in range(16):
        a = 2 * math.pi * k / 16
        b.sphere("head", flowers[k % 3], c + Vector((hs * 0.5 * math.cos(a), 0.02 + hs * 0.5 * math.sin(a), hs * 0.42)), hs * 0.07, scale=(1, 1, 0.7), seg=(10, 6))
        if k % 2 == 0:
            b.sphere("head", leaf, c + Vector((hs * 0.56 * math.cos(a + 0.2), 0.02 + hs * 0.56 * math.sin(a + 0.2), hs * 0.39)), hs * 0.05, scale=(1.6, 0.6, 0.3), rot=(0, 0, math.degrees(a)), seg=(8, 6))
    torso(b, p, dress, dress, rx=0.13, ry=0.1, waist=0.8)
    # rebozo wrapped over the shoulders, falling in two long ends
    b.cyl("chest", rebozo, (0, 0, p.neck_base - 0.06), 0.2, 0.1, 0.16, scale=(1, 0.78, 1), seg=22)
    for s in (1, -1):
        b.box("chest", rebozo, (s * 0.08, -0.1, p.chest_z - 0.02), (0.07, 0.02, 0.34))
        for k in range(4):
            b.limb("chest", rebozo, (s * 0.06 + k * 0.012 * s, -0.11, p.chest_z - 0.2), (s * 0.06 + k * 0.012 * s, -0.11, p.chest_z - 0.27), 0.005)
    skirt(b, p, dress, 0.15, 0.3, 0.06, stripes=[(rebozo, 0.07), (apron, 0.12)], ry=0.85)
    b.box("hips", apron, (0, -0.16, p.hip_z - 0.18), (0.26, 0.02, 0.42))
    for s in (1, -1):
        b.box("hips", leaf, (s * 0.07, -0.172, p.hip_z - 0.24), (0.09, 0.012, 0.08))
    arms(b, p, None, rebozo, None, kind="skeleton", bone_mat=bone, sleeve_r=0.04)
    legs(b, p, None, None, None, kind="skeleton", bone_mat=bone)
    return b


def build_ruperto():
    """Maestro Ruperto — portly conductor in a magenta tailcoat with a towering pompadour and big bow tie."""
    b = CharacterBuilder("Ruperto")
    p = Proportions(1.7, 0.38, leg=0.4, shoulder=0.22, hip=0.09, arm=0.4, neck=0.03, girth=1.4)
    add_rig(b, p)
    bone = b.mat("Bone", "#F4E8D2", 0.55)
    socket = b.mat("Socket", "#2A0E22", 0.8)
    glow = b.mat("Glow_Eyes", "#FFD36B", 0.3, emit="#FFB13B", strength=6.0)
    paints = [b.mat("Paint_Brow", "#1A1A2E", 0.6), b.mat("Paint_A", "#F06292", 0.5), b.mat("Paint_B", "#F2B134", 0.5), b.mat("Paint_C", "#2FA4D7", 0.5)]
    coat = b.mat("Cloth_Coat", "#B0246A", 0.6)
    vest = b.mat("Cloth_Vest", "#F2B134", 0.5, metal=0.3)
    shirt = b.mat("Cloth_Shirt", "#F7F1E3", 0.8)
    tie = b.mat("Cloth_Tie", "#1A1A2E", 0.6)
    hair = b.mat("Hair", "#151022", 0.45)
    gold = b.mat("Gold", "#E3B04B", 0.35, metal=0.85)
    pants = b.mat("Cloth_Pants", "#1A1A2E", 0.85)
    skull_head(b, p, bone, socket, glow, paints, motif="hearts")
    hs, c = p.head, p.head_c
    # towering swept pompadour
    for k in range(5):
        b.sphere("head", hair, c + Vector((0, -hs * (0.2 - k * 0.1), hs * (0.42 + 0.06 * math.sin(k)))), hs * (0.34 - k * 0.03), scale=(1.1, 0.9, 0.8), seg=(16, 10))
    b.sphere("head", hair, c + Vector((0, -hs * 0.34, hs * 0.55)), hs * 0.22, scale=(1, 1.3, 0.8), rot=(-30, 0, 0), seg=(14, 8))
    # painted handlebar moustache
    for s in (1, -1):
        b.sphere("head", tie, c + Vector((s * hs * 0.15, -hs * 0.46, -hs * 0.2)), hs * 0.09, scale=(1.8, 0.4, 0.45), rot=(0, s * -25, 0), seg=(10, 6))
        b.sphere("head", tie, c + Vector((s * hs * 0.3, -hs * 0.42, -hs * 0.13)), hs * 0.04, seg=(8, 6))
    torso(b, p, vest, coat, rx=0.17, ry=0.14, waist=1.1)
    b.cyl("chest", coat, (0, 0.02, (p.chest_z + p.neck_base) / 2), 0.2 * p.girth ** 0.5, 0.22 * p.girth ** 0.5, p.neck_base - p.chest_z, scale=(1, 0.75, 1), seg=20)
    b.box("chest", shirt, (0, -0.17, p.chest_z + 0.08), (0.12, 0.02, 0.18))
    b.box("spine", vest, (0, -0.16, (p.hip_z + p.chest_z) / 2), (0.2, 0.02, 0.18))
    for i in range(3):
        b.sphere("spine", gold, (0, -0.175, p.hip_z + 0.05 + i * 0.05), 0.013, seg=(8, 6))
    # bow tie
    for s in (1, -1):
        b.sphere("chest", tie, (s * 0.05, -0.17, p.neck_base - 0.02), 0.045, scale=(1.3, 0.4, 0.8), seg=(12, 8))
    b.sphere("chest", tie, (0, -0.18, p.neck_base - 0.02), 0.02, seg=(8, 6))
    # coat tails
    for s in (1, -1):
        b.box("hips", coat, (s * 0.09, 0.1, p.hip_z - 0.2), (0.12, 0.03, 0.46))
    for s in (1, -1):  # epaulettes with fringe
        b.sphere("chest", gold, p.shoulder(s) + Vector((0, 0, 0.02)), 0.055, scale=(1.3, 1, 0.45), seg=(12, 6))
    arms(b, p, coat, coat, None, kind="skeleton", bone_mat=bone, cuff_mat=gold, sleeve_r=0.055)
    legs(b, p, pants, pants, tie, kind="skeleton", bone_mat=bone, r=0.06)
    return b


def build_chela():
    """Chela — young trumpeter spirit: bandana over a short bob, sequinned teal vest, wide trousers."""
    b = CharacterBuilder("Chela")
    p = Proportions(1.62, 0.35, leg=0.45, shoulder=0.15, hip=0.075, arm=0.41, neck=0.05)
    add_rig(b, p)
    bone = b.mat("Bone", "#F7EEDF", 0.55)
    socket = b.mat("Socket", "#141030", 0.8)
    glow = b.mat("Glow_Eyes", "#FF8AD8", 0.3, emit="#FF4FC0", strength=6.0)
    paints = [b.mat("Paint_Brow", "#1F1A3A", 0.6), b.mat("Paint_A", "#3FB7B0", 0.5), b.mat("Paint_B", "#F2B134", 0.5), b.mat("Paint_C", "#E4572E", 0.5)]
    hair = b.mat("Hair", "#20142E", 0.5)
    band = b.mat("Cloth_Bandana", "#E4572E", 0.8)
    vest = b.mat("Cloth_Vest", "#1F9A92", 0.35, metal=0.4)
    shirt = b.mat("Cloth_Shirt", "#F4E7CE", 0.85)
    pants = b.mat("Cloth_Pants", "#3A2A6A", 0.85)
    sequin = b.mat("Sequin", "#FFE3A3", 0.2, metal=0.9)
    skull_head(b, p, bone, socket, glow, paints, motif="petals")
    hs, c = p.head, p.head_c
    # short bob
    b.sphere("head", hair, c + Vector((0, hs * 0.05, hs * 0.08)), hs * 0.54, scale=(1.02, 1.0, 0.92), seg=(20, 12))
    b.box("head", hair, c + Vector((0, -hs * 0.3, hs * 0.27)), (hs * 0.8, hs * 0.2, hs * 0.16))
    # bandana with knot
    b.torus("head", band, c + Vector((0, 0.0, hs * 0.18)), hs * 0.52, hs * 0.05, scale=(1, 0.98, 1), rot=(8, 0, 0), seg=(24, 6))
    b.sphere("head", band, c + Vector((hs * 0.1, hs * 0.5, hs * 0.18)), hs * 0.08, seg=(10, 6))
    for s in (1, -1):
        b.box("head", band, c + Vector((hs * 0.1 + s * hs * 0.06, hs * 0.58, hs * 0.05)), (hs * 0.06, hs * 0.02, hs * 0.22))
        b.torus("head", sequin, c + Vector((s * hs * 0.49, -hs * 0.02, -hs * 0.18)), hs * 0.05, hs * 0.012, rot=(0, 90, 0), seg=(12, 4))  # hoop earrings
    torso(b, p, shirt, shirt, rx=0.12, ry=0.09, waist=0.8)
    b.cyl("chest", vest, (0, 0, (p.chest_z + p.neck_base) / 2 - 0.01), 0.125, 0.13, p.neck_base - p.chest_z, scale=(1, 0.8, 1), seg=20)
    for i in range(14):
        a = 2 * math.pi * i / 14
        b.sphere("chest", sequin, (0.13 * math.cos(a), 0.104 * math.sin(a), p.chest_z + 0.02 + (i % 3) * 0.06), 0.008, seg=(6, 4))
    b.cyl("hips", pants, (0, 0, p.hip_z - 0.02), 0.13, 0.12, 0.1, scale=(1, 0.8, 1), seg=18)
    arms(b, p, shirt, None, None, kind="skeleton", bone_mat=bone, cuff_mat=vest, sleeve_r=0.045)
    legs(b, p, pants, pants, band, kind="skeleton", bone_mat=bone, r=0.07)
    return b


def build_severo():
    """Severo, Keeper of the Archive — very tall, narrow archivist in an ink-blue robe, spectacles on a chain."""
    b = CharacterBuilder("Severo")
    p = Proportions(2.08, 0.35, leg=0.48, shoulder=0.15, hip=0.06, arm=0.45, neck=0.07)
    add_rig(b, p)
    bone = b.mat("Bone", "#E9E2D6", 0.6)
    socket = b.mat("Socket", "#0E1426", 0.8)
    glow = b.mat("Glow_Eyes", "#A8C8FF", 0.3, emit="#7EA6FF", strength=6.0)
    paints = [b.mat("Paint_Brow", "#2A2A3A", 0.6), b.mat("Paint_A", "#5F6FA8", 0.5), b.mat("Paint_B", "#C8B88A", 0.5)]
    robe = b.mat("Cloth_Robe", "#1E2A4A", 0.85)
    trim = b.mat("Cloth_Trim", "#C8B88A", 0.6)
    brass = b.mat("Brass", "#B89A5A", 0.35, metal=0.85)
    capm = b.mat("Cloth_Cap", "#141C34", 0.8)
    skull_head(b, p, bone, socket, glow, paints, motif="swirl")
    hs, c = p.head, p.head_c
    # half-moon spectacles on a chain
    for s in (1, -1):
        b.torus("head", brass, c + Vector((s * hs * 0.18, -hs * 0.47, -hs * 0.05)), hs * 0.1, hs * 0.01, rot=(90, 0, 0), seg=(18, 5))
        b.limb("head", brass, c + Vector((s * hs * 0.28, -hs * 0.45, -hs * 0.05)), c + Vector((s * hs * 0.4, -hs * 0.2, -hs * 0.7)), hs * 0.006)
    # soft tall cap with a tassel
    b.cyl("head", capm, c + Vector((0, 0.01, hs * 0.55)), hs * 0.42, hs * 0.5, hs * 0.4, seg=24)
    b.cyl("head", trim, c + Vector((0, 0.01, hs * 0.36)), hs * 0.51, hs * 0.51, hs * 0.05, seg=24)
    b.limb("head", trim, c + Vector((hs * 0.3, 0, hs * 0.74)), c + Vector((hs * 0.48, -hs * 0.05, hs * 0.4)), hs * 0.015)
    b.sphere("head", trim, c + Vector((hs * 0.48, -hs * 0.05, hs * 0.38)), hs * 0.04, seg=(8, 6))
    torso(b, p, robe, robe, rx=0.12, ry=0.09, waist=0.9)
    b.cyl("hips", robe, (0, 0.0, (p.hip_z + 0.05) / 2 + 0.02), 0.26, 0.14, p.hip_z + 0.04, scale=(1, 0.78, 1), seg=26)
    b.torus("hips", trim, (0, 0, 0.06), 0.255, 0.012, scale=(1, 0.78, 1), seg=(28, 5))
    b.box("chest", trim, (0, -0.095, p.chest_z + 0.02), (0.05, 0.015, p.neck_base - p.chest_z + 0.1))
    b.box("spine", trim, (0, -0.1, (p.hip_z + p.chest_z) / 2), (0.05, 0.015, p.chest_z - p.hip_z))
    # ring of archive keys at the belt
    b.torus("hips", brass, (0.13, -0.08, p.hip_z - 0.05), 0.05, 0.007, rot=(0, 90, 0), seg=(14, 4))
    for k in range(5):
        b.box("hips", brass, (0.14, -0.08 + (k - 2) * 0.018, p.hip_z - 0.12 - (k % 2) * 0.02), (0.008, 0.008, 0.07))
    arms(b, p, robe, robe, None, kind="skeleton", bone_mat=bone, cuff_mat=trim, sleeve_r=0.06)
    legs(b, p, None, None, None, kind="skeleton", bone_mat=bone)
    return b


def build_pita():
    """Pita — child courier spirit: oversized cap, satchel across the chest, long striped scarf."""
    b = CharacterBuilder("Pita")
    p = Proportions(1.12, 0.36, leg=0.36, shoulder=0.12, hip=0.07, arm=0.38, neck=0.03, foot=0.18)
    add_rig(b, p)
    bone = b.mat("Bone", "#FAF2E2", 0.55)
    socket = b.mat("Socket", "#1A1030", 0.8)
    glow = b.mat("Glow_Eyes", "#FFE066", 0.3, emit="#FFC53B", strength=6.0)
    paints = [b.mat("Paint_Brow", "#3A1E10", 0.6), b.mat("Paint_A", "#8BC34A", 0.5), b.mat("Paint_B", "#2FA4D7", 0.5), b.mat("Paint_C", "#F06292", 0.5)]
    capm = b.mat("Cloth_Cap", "#2A5FA8", 0.8)
    scarfA = b.mat("Cloth_ScarfA", "#F2B134", 0.85)
    scarfB = b.mat("Cloth_ScarfB", "#D9467A", 0.85)
    shirt = b.mat("Cloth_Shirt", "#8BC34A", 0.85)
    shorts = b.mat("Cloth_Shorts", "#4A3426", 0.9)
    satchel = b.mat("Leather", "#9A6A3C", 0.6)
    skull_head(b, p, bone, socket, glow, paints, motif="petals")
    hs, c = p.head, p.head_c
    b.sphere("head", capm, c + Vector((0, hs * 0.03, hs * 0.3)), hs * 0.52, scale=(1.05, 1.05, 0.55), seg=(20, 10))
    b.sphere("head", capm, c + Vector((0, -hs * 0.45, hs * 0.24)), hs * 0.28, scale=(1.0, 0.8, 0.12), seg=(14, 6))
    b.sphere("head", scarfA, c + Vector((0, 0, hs * 0.58)), hs * 0.06, seg=(8, 6))
    torso(b, p, shirt, shirt, rx=0.11, ry=0.085, waist=0.95)
    # scarf: two rings plus a trailing end
    for i, m in enumerate((scarfA, scarfB, scarfA)):
        b.torus("chest", m, (0, 0, p.neck_base + 0.01 - i * 0.025), 0.075, 0.018, scale=(1, 0.85, 1), seg=(18, 6))
    for k in range(4):
        b.box("chest", scarfB if k % 2 else scarfA, (0.05, 0.1 + k * 0.03, p.neck_base - 0.05 - k * 0.05), (0.05, 0.02, 0.05))
    # satchel with a strap across the chest
    b.limb("chest", satchel, (0.11, -0.08, p.neck_base - 0.01), (-0.1, -0.08, p.chest_z - 0.04), 0.012)
    b.box("spine", satchel, (-0.13, -0.03, p.hip_z + 0.03), (0.06, 0.13, 0.1))
    b.box("spine", scarfA, (-0.165, -0.03, p.hip_z + 0.06), (0.005, 0.07, 0.02))
    b.cyl("hips", shorts, (0, 0, p.hip_z - 0.04), 0.11, 0.1, 0.12, scale=(1, 0.85, 1), seg=16)
    arms(b, p, shirt, None, None, kind="skeleton", bone_mat=bone, sleeve_r=0.045)
    legs(b, p, shorts, None, satchel, kind="skeleton", bone_mat=bone, r=0.06)
    return b


def build_celestina():
    """Celestina Altamar — the family's songwriter, as she was at twenty: long braid tied with a teal
    ribbon, a marigold behind one ear, an embroidered blouse and a tiered skirt the colour of the bridge."""
    b = CharacterBuilder("Celestina")
    p = Proportions(1.6, 0.35, leg=0.45, shoulder=0.16, hip=0.08, arm=0.41, neck=0.05)
    add_rig(b, p)
    bone = b.mat("Bone", "#FBF1DF", 0.55)
    socket = b.mat("Socket", "#2A1424", 0.8)
    glow = b.mat("Glow_Eyes", "#FFD58A", 0.3, emit="#FFB13B", strength=6.5)
    paints = [b.mat("Paint_Brow", "#5A2A16", 0.6), b.mat("Paint_A", "#FF9A1F", 0.5), b.mat("Paint_B", "#1F9A92", 0.5), b.mat("Paint_C", "#F06292", 0.5)]
    hair = b.mat("Hair", "#24141C", 0.5)
    ribbon = b.mat("Cloth_Ribbon", "#1F9A92", 0.6)
    blouse = b.mat("Cloth_Blouse", "#FAF1DE", 0.85)
    embroid = [b.mat("Thread_A", "#FF9A1F", 0.6), b.mat("Thread_B", "#E4572E", 0.6), b.mat("Thread_C", "#1F9A92", 0.6)]
    skirt1 = b.mat("Cloth_SkirtA", "#F2A23A", 0.85)
    skirt2 = b.mat("Cloth_SkirtB", "#D9701F", 0.85)
    sash = b.mat("Cloth_Sash", "#7A2A5A", 0.7)
    strap = b.mat("Leather", "#7A4A2A", 0.6)
    marigold = b.mat("Marigold", "#FFA51F", 0.5, emit="#FF8A00", strength=0.6)
    skull_head(b, p, bone, socket, glow, paints, motif="petals")
    hs, c = p.head, p.head_c
    # centre-parted hair and one long braid with a teal ribbon bow
    b.sphere("head", hair, c + Vector((0, hs * 0.06, hs * 0.1)), hs * 0.52, scale=(1.02, 1.0, 0.86), seg=(22, 12))
    for k in range(8):
        b.sphere("head", hair, c + Vector((hs * 0.05, hs * 0.5 + k * 0.012, -hs * (0.02 + k * 0.17))), hs * (0.12 - k * 0.007), scale=(1, 0.9, 1.25), seg=(10, 8))
    for s in (1, -1):
        b.sphere("head", ribbon, c + Vector((hs * 0.05 + s * hs * 0.1, hs * 0.58, -hs * 1.3)), hs * 0.08, scale=(1.4, 0.5, 0.9), rot=(0, s * 25, 0), seg=(10, 6))
        b.box("head", ribbon, c + Vector((hs * 0.05 + s * hs * 0.05, hs * 0.6, -hs * 1.48)), (hs * 0.05, hs * 0.02, hs * 0.26))
    # a marigold tucked behind the right ear
    for k in range(7):
        a = 2 * math.pi * k / 7
        b.sphere("head", marigold, c + Vector((-hs * 0.5, hs * 0.05 + hs * 0.08 * math.cos(a), hs * 0.15 + hs * 0.08 * math.sin(a))), hs * 0.06, seg=(8, 6))
    torso(b, p, blouse, blouse, rx=0.12, ry=0.09, waist=0.8)
    # square neckline with embroidered marigolds
    for i in range(9):
        b.sphere("chest", embroid[i % 3], (-0.08 + i * 0.02, -0.1, p.neck_base - 0.06), 0.011, seg=(8, 6))
    b.cyl("spine", sash, (0, 0, p.hip_z + 0.08), 0.125, 0.125, 0.06, scale=(1, 0.8, 1), seg=20)
    skirt(b, p, skirt1, 0.15, 0.36, 0.05, stripes=[(skirt2, 0.1), (ribbon, 0.14), (skirt2, 0.3), (skirt1, 0.36)], ry=0.85)
    # guitar strap across the back (the guitar itself is a prop in the game)
    b.limb("chest", strap, (0.12, 0.06, p.neck_base - 0.01), (-0.12, 0.1, p.chest_z - 0.12), 0.012)
    arms(b, p, blouse, None, None, kind="skeleton", bone_mat=bone, cuff_mat=embroid[0], sleeve_r=0.05)
    legs(b, p, None, None, None, kind="skeleton", bone_mat=bone)
    return b


def build_amalia():
    """Amalia Altamar — Celestina's daughter and Abuela Inés's mother, as an old woman: silver bun with a
    pencil through it, lace collar, a long dove-grey cardigan over a lavender dress, a locket."""
    b = CharacterBuilder("Amalia")
    p = Proportions(1.46, 0.34, leg=0.39, shoulder=0.17, hip=0.085, arm=0.38, neck=0.035, girth=1.12)
    add_rig(b, p)
    bone = b.mat("Bone", "#EEE8E0", 0.6)
    socket = b.mat("Socket", "#1E1A2A", 0.8)
    glow = b.mat("Glow_Eyes", "#CFC4FF", 0.3, emit="#A79BFF", strength=5.0)
    paints = [b.mat("Paint_Brow", "#4A3A5A", 0.6), b.mat("Paint_A", "#B9A3E3", 0.5), b.mat("Paint_B", "#E8E2F4", 0.5)]
    hair = b.mat("Hair", "#DCD8DE", 0.7)
    pencil = b.mat("Pencil", "#E8B931", 0.6)
    dress = b.mat("Cloth_Dress", "#8E7FB8", 0.85)
    cardigan = b.mat("Cloth_Cardigan", "#A8A6B0", 0.95)
    lace = b.mat("Cloth_Lace", "#F7F3EC", 0.8)
    silver = b.mat("Silver", "#C9CBD3", 0.3, metal=0.9)
    shoes = b.mat("Shoes", "#2A2230", 0.5)
    skull_head(b, p, bone, socket, glow, paints, motif="swirl")
    hs, c = p.head, p.head_c
    b.sphere("head", hair, c + Vector((0, hs * 0.05, hs * 0.12)), hs * 0.5, scale=(1.03, 0.98, 0.86), seg=(22, 12))
    b.sphere("head", hair, c + Vector((0, hs * 0.36, hs * 0.38)), hs * 0.21, scale=(1, 0.95, 0.9), seg=(14, 10))  # bun
    b.limb("head", pencil, c + Vector((-hs * 0.3, hs * 0.34, hs * 0.48)), c + Vector((hs * 0.32, hs * 0.4, hs * 0.3)), hs * 0.018, seg=6)
    for s in (1, -1):  # reading glasses pushed up
        b.torus("head", silver, c + Vector((s * hs * 0.16, -hs * 0.36, hs * 0.38)), hs * 0.09, hs * 0.01, rot=(60, 0, 0), seg=(16, 5))
    torso(b, p, dress, dress, rx=0.14, ry=0.11, waist=0.95)
    # lace collar and locket
    for i in range(10):
        a = math.radians(200 + i * 14)
        b.sphere("chest", lace, (0.09 * math.cos(a), 0.075 * math.sin(a) - 0.01, p.neck_base - 0.015), 0.022, scale=(1, 1, 0.5), seg=(8, 6))
    b.limb("chest", silver, (-0.04, -0.1, p.neck_base - 0.02), (0, -0.115, p.chest_z + 0.02), 0.003, seg=4)
    b.sphere("chest", silver, (0, -0.12, p.chest_z + 0.01), 0.018, scale=(1, 0.5, 1.2), seg=(10, 6))
    # long open cardigan: a soft shell over the dress, with the dress showing down the front opening
    b.cyl("chest", cardigan, (0, 0.005, (p.chest_z + p.neck_base) / 2 - 0.03), 0.155, 0.165, p.neck_base - p.chest_z + 0.08, scale=(1, 0.8, 1), seg=24)
    b.cyl("spine", cardigan, (0, 0.005, (p.hip_z + p.chest_z) / 2), 0.165, 0.16, p.chest_z - p.hip_z, scale=(1, 0.8, 1), seg=24)
    b.cyl("hips", cardigan, (0, 0.005, p.hip_z - 0.14), 0.2, 0.17, 0.3, scale=(1, 0.8, 1), seg=24)
    b.box("chest", dress, (0, -0.128, p.chest_z - 0.02), (0.05, 0.012, p.neck_base - p.chest_z + 0.06))
    b.box("spine", dress, (0, -0.13, (p.hip_z + p.chest_z) / 2), (0.06, 0.012, p.chest_z - p.hip_z))
    b.box("hips", dress, (0, -0.158, p.hip_z - 0.14), (0.08, 0.012, 0.3))
    for k in range(3):
        b.sphere("spine", silver, (0.04, -0.136, p.chest_z - 0.04 - k * 0.07), 0.009, seg=(6, 4))
    for s2 in (1, -1):  # patch pockets
        b.box("hips", lace, (s2 * 0.12, -0.15, p.hip_z - 0.16), (0.07, 0.01, 0.06))
    skirt(b, p, dress, 0.16, 0.26, 0.06, stripes=[(lace, 0.05)], ry=0.85)
    arms(b, p, cardigan, cardigan, None, kind="skeleton", bone_mat=bone, cuff_mat=lace, sleeve_r=0.055)
    legs(b, p, None, None, shoes, kind="skeleton", bone_mat=bone)
    return b


# ---------------------------------------------------------------------------
# Animation
# ---------------------------------------------------------------------------

ALL_BONES = None


class Animator:
    def __init__(self, rig):
        self.rig = rig
        self.rest = {pb.name: pb.bone.matrix_local.to_3x3() for pb in rig.pose.bones}
        for pb in rig.pose.bones:
            pb.rotation_mode = "QUATERNION"
        rig.animation_data_create()

    def pose(self, frame, rot: dict, hips_loc=(0, 0, 0)):
        for pb in self.rig.pose.bones:
            e = rot.get(pb.name, (0, 0, 0))
            q = Euler([D(a) for a in e], "XYZ").to_matrix()
            m = self.rest[pb.name]
            local = m.inverted() @ q @ m
            pb.rotation_quaternion = local.to_quaternion()
            pb.keyframe_insert("rotation_quaternion", frame=frame)
            if pb.name == "hips":
                pb.location = m.inverted() @ Vector(hips_loc)
                pb.keyframe_insert("location", frame=frame)

    def action(self, name, keys, loop=True):
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        self.rig.animation_data.action = act
        for frame, rot, loc in keys:
            self.pose(frame, rot, loc)
        if loop:
            f0, r0, l0 = keys[0]
            self.pose(keys[-1][0] + (keys[1][0] - keys[0][0]), r0, l0)
        self.rig.animation_data.action = None
        return act


def mirror(r):
    out = {}
    for k, (x, y, z) in r.items():
        if k.endswith(".L"):
            out[k[:-2] + ".R"] = (x, -y, -z)
        elif k.endswith(".R"):
            out[k[:-2] + ".L"] = (x, -y, -z)
        else:
            out[k] = (x, -y, -z)
    return out


def merge(*ds):
    out = {}
    for d in ds:
        for k, v in d.items():
            if k in out:
                out[k] = tuple(a + b for a, b in zip(out[k], v))
            else:
                out[k] = v
    return out


ARMS_REST = {"upper_arm.L": (0, 0, 0), "upper_arm.R": (0, 0, 0)}


def arms_relax(spread=8):
    # roll arms slightly away from the body (about the forward axis Y)
    return {"upper_arm.L": (0, -spread, 0), "upper_arm.R": (0, spread, 0), "forearm.L": (-8, 0, 0), "forearm.R": (-8, 0, 0)}


def build_animations(rig, style="normal"):
    """style: 'normal' | 'elder' | 'lanky' | 'bouncy' modifies amplitudes."""
    an = Animator(rig)
    amp = {"normal": 1.0, "elder": 0.6, "lanky": 1.1, "bouncy": 1.2}[style]
    spread = {"normal": 9, "elder": 12, "lanky": 6, "bouncy": 14}[style]

    # Idle: breathing, weight shift, slow head look
    idle = []
    for i, t in enumerate([0, 15, 30, 45]):
        ph = i * math.pi / 2
        br = math.sin(ph)
        idle.append(
            (
                1 + t,
                merge(
                    arms_relax(spread),
                    {
                        "spine": (-1.5 * br, 0, 0),
                        "chest": (-2.0 * br, 0, 1.5 * math.cos(ph)),
                        "head": (2 * br, 0, 4 * math.cos(ph)),
                        "upper_arm.L": (2 * br, -1.5 * br, 0),
                        "upper_arm.R": (2 * br, 1.5 * br, 0),
                        "brow": (0, 0, 0),
                        "jaw": (0, 0, 0),
                        "hips": (0, 1.2 * math.cos(ph), 0),
                    },
                ),
                (0, 0, 0.006 * br),
            )
        )
    an.action("Idle", idle)

    def gait(name, n, stride, arm, lean, bob, knee, speed_frames):
        keys = []
        step = speed_frames // 4
        for i in range(4):
            ph = i * math.pi / 2
            s = math.sin(ph)
            cth = math.cos(ph)
            k_l = max(0.0, math.sin(ph + math.pi / 2)) * knee
            k_r = max(0.0, math.sin(ph - math.pi / 2)) * knee
            rot = merge(
                arms_relax(spread * 0.6),
                {
                    "thigh.L": (-stride * cth * amp, 0, 0),
                    "thigh.R": (stride * cth * amp, 0, 0),
                    "shin.L": (k_l * amp + 4, 0, 0),
                    "shin.R": (k_r * amp + 4, 0, 0),
                    "foot.L": (-0.4 * stride * cth, 0, 0),
                    "foot.R": (0.4 * stride * cth, 0, 0),
                    "upper_arm.L": (arm * cth * amp, 0, 0),
                    "upper_arm.R": (-arm * cth * amp, 0, 0),
                    "forearm.L": (-arm * 0.6 * max(0, -cth), 0, 0),
                    "forearm.R": (-arm * 0.6 * max(0, cth), 0, 0),
                    "spine": (lean, 0, 0),
                    "chest": (lean * 0.4, 0, -5 * cth * amp),
                    "hips": (0, 3 * cth, 6 * cth * amp),
                    "head": (-lean * 0.8, 0, 3 * cth),
                },
            )
            keys.append((1 + i * step, rot, (0, 0, -bob * abs(cth) + bob * 0.5)))
        return an.action(name, keys)

    gait("Walk", 4, 24, 22, 4, 0.03, 38, 32)
    gait("Run", 4, 40, 42, 12, 0.06, 75, 20)

    # Jump: anticipation pose (single loopable airborne pose with gentle drift)
    jump_pose = merge(
        {
            "thigh.L": (-45, 0, 0), "shin.L": (70, 0, 0),
            "thigh.R": (-10, 0, 0), "shin.R": (35, 0, 0),
            "upper_arm.L": (-40, -35, 0), "upper_arm.R": (-30, 40, 0),
            "forearm.L": (-30, 0, 0), "forearm.R": (-35, 0, 0),
            "spine": (-6, 0, 0), "head": (-8, 0, 0), "brow": (-6, 0, 0), "jaw": (-8, 0, 0),
        }
    )
    jump_pose2 = merge(jump_pose, {"upper_arm.L": (-6, -6, 0), "upper_arm.R": (-6, 6, 0), "thigh.L": (-6, 0, 0), "shin.L": (-8, 0, 0)})
    an.action("Jump", [(1, jump_pose, (0, 0, 0)), (11, jump_pose2, (0, 0, 0.0))])

    # Talk: conversational gestures with jaw flaps
    talk = []
    jaw_seq = [-14, -3, -18, -2, -10, -4, -16, -1]
    for i in range(8):
        ph = i * math.pi / 4
        talk.append(
            (
                1 + i * 6,
                merge(
                    arms_relax(spread),
                    {
                        "jaw": (jaw_seq[i] * (0.8 if style != "elder" else 0.6), 0, 0),
                        "brow": (-4 * math.sin(ph * 2), 0, 0),
                        "head": (3 * math.sin(ph), 0, 6 * math.sin(ph * 0.5)),
                        "chest": (-2, 0, 3 * math.sin(ph)),
                        "upper_arm.R": (-25 - 12 * math.sin(ph), 18, 0),
                        "forearm.R": (-55 - 20 * math.sin(ph * 2), 0, 0),
                        "hand.R": (0, 0, 20 * math.sin(ph)),
                        "upper_arm.L": (-8 * max(0, math.sin(ph + 1)), -10, 0),
                        "forearm.L": (-20, 0, 0),
                    },
                ),
                (0, 0, 0),
            )
        )
    an.action("Talk", talk)

    # Wave: friendly greeting
    wave = []
    for i in range(6):
        wave.append(
            (
                1 + i * 6,
                merge(
                    arms_relax(spread),
                    {
                        "upper_arm.R": (-20, 150, 0),
                        "forearm.R": (0, 0, 0),
                        "hand.R": (0, 25 * (1 if i % 2 else -1), 0),
                        "forearm.L": (-15, 0, 0),
                        "head": (-4, 0, -8),
                        "jaw": (-10, 0, 0),
                        "brow": (-8, 0, 0),
                        "chest": (0, 4, 0),
                    },
                ),
                (0, 0, 0),
            )
        )
    an.action("Wave", wave)

    # Play: strumming a small guitar held across the body (instrument is attached in-engine)
    play = []
    for i in range(4):
        up = i % 2 == 0
        play.append(
            (
                1 + i * 5,
                {
                    "upper_arm.L": (-50, -20, 0),
                    "forearm.L": (-85, 0, -55),
                    "hand.L": (0, -10, 15),
                    "upper_arm.R": (-18, 25, 0),
                    "forearm.R": (-60 - (14 if up else -6), 0, 35),
                    "hand.R": (12 if up else -12, 0, 0),
                    "head": (8, 0, -10 + (2 if up else -2)),
                    "chest": (2, 0, 0),
                    "spine": (2 if up else 0, 0, 0),
                    "jaw": (-4 if up else 0, 0, 0),
                    "brow": (-3, 0, 0),
                    "thigh.L": (-4, 0, 0),
                },
                (0, 0, 0.01 if up else 0),
            )
        )
    an.action("Play", play)

    # Dance: hip sway, arms up, celebratory
    dance = []
    for i in range(8):
        ph = i * math.pi / 4
        s = math.sin(ph)
        dance.append(
            (
                1 + i * 5,
                {
                    "hips": (0, 8 * s * amp, 10 * s),
                    "spine": (0, -6 * s, -6 * s),
                    "chest": (-4, -4 * s, 8 * s),
                    "head": (0, 6 * s, -8 * s),
                    "upper_arm.L": (-80 - 20 * s, -70, 0),
                    "upper_arm.R": (-80 + 20 * s, 70, 0),
                    "forearm.L": (-40, 0, 0),
                    "forearm.R": (-40, 0, 0),
                    "thigh.L": (-15 * max(0, s), 0, 0),
                    "shin.L": (30 * max(0, s), 0, 0),
                    "thigh.R": (-15 * max(0, -s), 0, 0),
                    "shin.R": (30 * max(0, -s), 0, 0),
                    "jaw": (-12 * abs(s), 0, 0),
                    "brow": (-6 * abs(s), 0, 0),
                },
                (0, 0, 0.025 * abs(math.cos(ph))),
            )
        )
    an.action("Dance", dance)

    # Cheer: joyful arms-up bounce used for milestones
    cheer = []
    for i in range(4):
        up = i % 2 == 0
        cheer.append(
            (
                1 + i * 6,
                {
                    "upper_arm.L": (-150 if up else -130, -25, 0),
                    "upper_arm.R": (-150 if up else -130, 25, 0),
                    "forearm.L": (-10, 0, 0),
                    "forearm.R": (-10, 0, 0),
                    "head": (-12, 0, 0),
                    "jaw": (-18 if up else -6, 0, 0),
                    "brow": (-10, 0, 0),
                    "spine": (-4, 0, 0),
                    "thigh.L": (0 if up else -20, 0, 0),
                    "shin.L": (0 if up else 35, 0, 0),
                    "thigh.R": (0 if up else -20, 0, 0),
                    "shin.R": (0 if up else 35, 0, 0),
                },
                (0, 0, 0.05 if up else -0.03),
            )
        )
    an.action("Cheer", cheer)

    # Sad: slumped, used by lost spirits before they are helped
    sad = []
    for i in range(4):
        ph = i * math.pi / 2
        sad.append(
            (
                1 + i * 20,
                merge(
                    arms_relax(4),
                    {
                        "spine": (10, 0, 0),
                        "chest": (8 + 1.5 * math.sin(ph), 0, 0),
                        "head": (18, 0, 5 * math.cos(ph)),
                        "brow": (6, 0, 0),
                        "upper_arm.L": (-15, 15, 0),
                        "upper_arm.R": (-15, -15, 0),
                        "forearm.L": (-70, 0, 20),
                        "forearm.R": (-70, 0, -20),
                    },
                ),
                (0, 0, -0.01 + 0.004 * math.sin(ph)),
            )
        )
    an.action("Sad", sad)


# ---------------------------------------------------------------------------
# Export / render
# ---------------------------------------------------------------------------


def export(rig, body, path):
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    body.select_set(True)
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
        export_all_influences=False,
        export_yup=True,
        export_extras=False,
    )


CHARACTERS = [
    ("nico", build_nico, "bouncy"),
    ("abuela_ines", build_abuela, "elder"),
    ("don_teo", build_teo, "lanky"),
    ("paloma", build_paloma, "normal"),
    ("warden_ofelio", build_ofelio, "lanky"),
    ("marisol", build_marisol, "bouncy"),
    ("spirit_stout", build_spirit_stout, "normal"),
    ("spirit_dancer", build_spirit_dancer, "bouncy"),
    ("lucho", build_lucho, "normal"),
    ("rosalba", build_rosalba, "elder"),
    ("ruperto", build_ruperto, "normal"),
    ("chela", build_chela, "bouncy"),
    ("severo", build_severo, "lanky"),
    ("pita", build_pita, "bouncy"),
    ("celestina", build_celestina, "normal"),
    ("amalia", build_amalia, "elder"),
]

PART_ONE = {"nico", "abuela_ines", "don_teo", "paloma", "warden_ofelio", "marisol", "spirit_stout", "spirit_dancer"}
PART_THREE = {"celestina", "amalia", "severo", "nico", "abuela_ines"}


def render_lineup(path, subset=None):
    """Cycles CPU lineup of the characters — the visual check for the asset pass."""
    scene = bpy.context.scene
    x = 0.0
    for name, fn, style in CHARACTERS:
        if subset is not None and name not in subset:
            continue
        b = fn()
        rig, body = b.build()
        rig.location.x = x
        rig.rotation_euler.z = math.radians(-12)
        x += 0.95 if name not in ("warden_ofelio", "don_teo") else 0.95
    cam_data = bpy.data.cameras.new("Cam")
    cam = bpy.data.objects.new("Cam", cam_data)
    scene.collection.objects.link(cam)
    cx = (x - 0.95) / 2
    cam.location = (cx, -9.2, 1.4)
    cam.rotation_euler = (math.radians(88), 0, 0)
    cam_data.lens = 40
    scene.camera = cam
    for loc, energy, col in [((cx - 3, -4, 5), 1400, (1.0, 0.86, 0.7)), ((cx + 4, -3, 3), 500, (0.55, 0.7, 1.0)), ((cx, 3, 4), 900, (1.0, 0.6, 0.3))]:
        ld = bpy.data.lights.new("L", "AREA")
        ld.energy = energy
        ld.size = 4
        ld.color = col
        lo = bpy.data.objects.new("L", ld)
        lo.location = loc
        lo.rotation_euler = (Vector((cx, 0, 1)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lo)
    world = bpy.data.worlds.new("W")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = hex_rgba("#1B1F4A")
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    scene.world = world
    bpy.ops.mesh.primitive_plane_add(size=30, location=(cx, 0, 0))
    floor = bpy.context.active_object
    fm = bpy.data.materials.new("Floor")
    fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = hex_rgba("#3A2A4A")
    floor.data.materials.append(fm)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 700
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    os.makedirs(OUT_DIR, exist_ok=True)
    only = [a for a in argv if not a.startswith("--")]
    for name, fn, style in CHARACTERS:
        if only and name not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.scene.render.fps = FPS
        b = fn()
        rig, body = b.build()
        build_animations(rig, style)
        path = os.path.join(OUT_DIR, name + ".glb")
        export(rig, body, path)
        print(f"[characters] wrote {os.path.relpath(path, ROOT)} ({os.path.getsize(path) // 1024} KB)")
    if "--render" in argv:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        out = os.path.join(ROOT, "docs", "images", "character_lineup.png")
        os.makedirs(os.path.dirname(out), exist_ok=True)
        render_lineup(out, PART_ONE)
        print("[characters] rendered", os.path.relpath(out, ROOT))
    if "--render2" in argv:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        out = os.path.join(ROOT, "docs", "images", "character_lineup_city.png")
        render_lineup(out, {n for n, _, _ in CHARACTERS if n not in PART_ONE and n not in ("celestina", "amalia")})
        print("[characters] rendered", os.path.relpath(out, ROOT))

    if "--render3" in argv:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        out = os.path.join(ROOT, "docs", "images", "character_lineup_family.png")
        render_lineup(out, PART_THREE)
        print("[characters] rendered", os.path.relpath(out, ROOT))


if __name__ == "__main__":
    main()
