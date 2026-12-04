"""
Character assembly: runs one design through the whole pipeline and exports a GLB.

    design(cb)  →  rig · head · face features · hands · shoes · body form
                 · costume · hair · props · skinning · one atlas material
                 · personality clips · export

A design is a function that receives this CharacterBuild and fills in the
costume, hair, props and clip list using the helpers here.
"""

from __future__ import annotations

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

from . import anatomy as an
from . import anim as am
from .kit import Atlas, Rig, Sculpt, activate, bind, bvh_of, export, join, rigid, skin, uv_planar, uv_spot

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
OUT = os.path.join(ROOT, "public", "assets", "characters")

CANDS = {
    "torso": ["hips", "spine", "chest", "neck", "shoulder.L", "shoulder.R", "upper_arm.L", "upper_arm.R"],
    "pelvis": ["hips", "spine", "thigh.L", "thigh.R"],
    "neck": ["chest", "neck", "head"],
}
for _x in (".L", ".R"):
    CANDS["uarm" + _x] = ["chest", "shoulder" + _x, "upper_arm" + _x, "forearm" + _x]
    CANDS["farm" + _x] = ["upper_arm" + _x, "forearm" + _x, "hand" + _x]
    CANDS["thigh" + _x] = ["hips", "thigh" + _x, "shin" + _x]
    CANDS["shin" + _x] = ["thigh" + _x, "shin" + _x, "foot" + _x]


class CharacterBuild:
    def __init__(self, cid: str, body: an.Body, face: an.Face, persona: am.Persona, atlas=2048, density=700):
        self.id = cid
        self.b = body
        self.f = face
        self.p = persona
        self.A = Atlas(cid, atlas)
        self.density = density  # atlas px per metre for garments
        self.rig = an.build_rig(body)
        self._add_eye_bones()
        self.parts: list = []  # (obj, weight-spec)
        self.morph: list = []
        self.props: list = []  # prop objects (rigid) — stay separate when named Prop_*
        self.extra_bones: list = []
        self.clips: list = []
        self.skin_col = "#C68A62"
        self.radii = self._radii()

    # ------------------------------------------------------------------
    def _add_eye_bones(self):
        b, f = self.b, self.f
        H = b.head
        for s, x in ((1, ".L"), (-1, ".R")):
            c = b.hc + Vector((s * f.eye_x * H, f.eye_y * H, f.eye_z * H))
            self.rig.add("eye" + x, c, c + Vector((0, -f.eye_r * H * 1.5, 0)), "head")

    def _radii(self):
        b = self.b
        r = {
            "root": 0.3,
            "hips": b.pelvis[0] * 0.9,
            "spine": b.waist[0] * 0.95,
            "chest": b.chest[0] * 0.95,
            "neck": b.r_neck * 1.2,
            "head": b.head * 0.5,
        }
        for x in (".L", ".R"):
            r["shoulder" + x] = b.r_uarm[0] * 1.3
            r["upper_arm" + x] = (b.r_uarm[0] + b.r_uarm[1]) * 0.5
            r["forearm" + x] = (b.r_farm[0] + b.r_farm[1]) * 0.5
            r["hand" + x] = b.hand_len * 0.22
            r["fingers" + x] = b.hand_len * 0.12
            r["fingers2" + x] = b.hand_len * 0.1
            r["thumb" + x] = b.hand_len * 0.1
            r["thigh" + x] = (b.r_thigh[0] + b.r_thigh[1]) * 0.5
            r["shin" + x] = (b.r_shin[0] + b.r_shin[1]) * 0.5
            r["foot" + x] = 0.04
            r["toe" + x] = 0.03
        return r

    def bone(self, name, head, tail, parent):
        self.rig.add(name, head, tail, parent)
        self.radii.setdefault(name, 0.05)

    # ------------------------------------------------------------------
    # weights
    def weights_by_tags(self, obj, sculpt: Sculpt, tag_of=None, power=6.0):
        """Normalised-distance weights; candidates from the nearest body-form tag."""
        rig, radii = self.rig, self.radii

        def fn(co):
            tag = tag_of(co) if tag_of else sculpt.classify(co)
            cands = CANDS.get(tag)
            if not cands:
                return None
            ws = {}
            for n in cands:
                d, _ = rig.seg_dist(n, co)
                ws[n] = 1.0 / ((d / radii.get(n, 0.05)) + 0.05) ** power
            return ws

        skin(obj, rig, [], fn=fn)

    def weights_explicit(self, obj, fn):
        skin(obj, self.rig, [], fn=fn)

    def add(self, obj, weights):
        """weights: a bone name (rigid), ('body', sculpt), ('fn', fn) or ('skirt', None)."""
        self.parts.append((obj, weights))
        return obj

    # ------------------------------------------------------------------
    # head + face
    def build_head(self, paint_face, hair_uv=None, faces=2600):
        b, f, A = self.b, self.f, self.A
        hp = an.HeadParts()
        head = an.head_sculpt(b, f).build(faces=faces)
        hp.bvh = bvh_of(head)
        an.place_eyes(b, f, hp)
        # face tile: planar front projection, H x H
        ft = A.alloc(512, 512, rough=0.5)
        self.face_tile = ft
        H = b.head
        self.face_map = (b.hc, Vector((1, 0, 0)), Vector((0, 0, 1)), H * 1.05, H * 1.05)
        paint_face(ft)
        ft.finish()
        bm = bmesh.new()
        bm.from_mesh(head.data)
        uv_planar(bm, bm.faces, b.hc, (1, 0, 0), (0, 0, 1), ft, H * 1.05, H * 1.05)
        bm.to_mesh(head.data)
        bm.free()
        et = A.alloc(256, 256, rough=0.06)
        an.paint_eye(et, f, glow=getattr(self, "eye_glow", None))
        skin_uv = self.face_uv(Vector((0.0, 0, 0.18 * H)) + b.hc)
        lash = A.patch("#22140F", rough=0.6)
        lips = A.alloc(64, 32, rough=0.42)
        from .kit import hex_rgb, shade

        lips.rect(0, 0, 1, 1, hex_rgb(f.lip_col))
        lips.rect(0, 0.45, 1, 0.55, shade(f.lip_col, 0.72))
        lips.rect(0, 0, 1, 0.22, shade(f.lip_col, 1.12))
        teeth = A.patch("#F2ECDF", rough=0.3)
        cav = A.patch("#3A0E16", rough=0.7)
        tongue = A.patch("#B5525E", rough=0.45)
        brow_uv = hair_uv or A.patch(f.brow_col, rough=0.6)
        eyes = an.build_eyes(b, f, hp, et)
        lids = an.build_lids(b, f, hp, skin_uv, lash)
        brows = an.build_brows(b, f, hp, brow_uv)
        W = f.mouth_w * H

        def lip_fn(x, z):
            return lips.uv(0.5 + x / (2.6 * f.mouth_w), max(0.02, min(0.98, 0.5 + z * H / (W * 0.8))))

        mouth = an.build_mouth(b, f, hp, (lip_fn, self.face_uv, teeth, cav, tongue))
        an.cut_mouth_hole(head, mouth, b, f)
        self.hp = hp
        self.head = head
        self.add(head, "head")
        self.add(eyes, ("fn", lambda co: {"eye.L": 1.0} if co.x > 0 else {"eye.R": 1.0}))
        for o in (lids, brows, mouth):
            self.morph.append(o)
        return head

    def face_uv(self, co):
        c, right, up, su, sv = self.face_map
        p = co - c
        return self.face_tile.uv(min(1, max(0, 0.5 + p.dot(right) / su)), min(1, max(0, 0.5 + p.dot(up) / sv)))

    def fp(self, x, z):
        """Face-tile coordinate of a point given in head units (x right, z up)."""
        H = self.b.head
        return 0.5 + x * H / (H * 1.05), 0.5 + z * H / (H * 1.05)

    # ------------------------------------------------------------------
    def build_hands(self, mitt=False, faces=520):
        b = self.b
        hands = []
        sk_uv = self.A.patch(self.skin_col, rough=0.55, glow=getattr(self, "skin_glow", None))
        for s, x in ((1, ".L"), (-1, ".R")):
            sc, M = an.hand_sculpt(b, 1, mitt)
            h = sc.build(faces=faces, symmetric=False)
            tags = [sc.classify(v.co) for v in h.data.vertices]
            if s < 0:
                M = Matrix.Scale(-1, 4, Vector((1, 0, 0))) @ M
            h.data.transform(M)
            if s < 0:
                bm = bmesh.new()
                bm.from_mesh(h.data)
                bmesh.ops.reverse_faces(bm, faces=bm.faces)
                bm.to_mesh(h.data)
                bm.free()
            bm = bmesh.new()
            bm.from_mesh(h.data)
            uv_spot(bm, bm.faces, None) if False else None
            uvl = bm.loops.layers.uv.verify()
            for fc in bm.faces:
                for lp in fc.loops:
                    lp[uvl].uv = sk_uv
            bm.to_mesh(h.data)
            bm.free()
            rig, radii = self.rig, self.radii

            def cands(tag, x=x):
                if tag.startswith("fa") or tag == "f":
                    return ["hand" + x, "fingers" + x]
                if tag.startswith("fb"):
                    return ["fingers" + x, "fingers2" + x]
                if tag == "thumb":
                    return ["hand" + x, "thumb" + x]
                return ["forearm" + x, "hand" + x]

            vt = dict(enumerate(tags))
            h.name = "Hand" + x
            idx_of = {tuple(round(c, 6) for c in v.co): i for i, v in enumerate(h.data.vertices)}

            def fn(co, x=x, vt=vt, idx_of=idx_of):
                i = idx_of.get(tuple(round(c, 6) for c in co))
                tag = vt.get(i, "palm")
                ws = {}
                for n in cands(tag, x):
                    d, _ = rig.seg_dist(n, co)
                    ws[n] = 1.0 / ((d / radii[n]) + 0.05) ** 6
                return ws

            self.add(h, ("fn", fn))
            hands.append(h)
        return hands

    def build_shoes(self, paint_tile=None, kind="shoe", sole="#EFE6D6", faces=420, r_scale=1.0):
        b, A = self.b, self.A
        st = A.alloc(256, 160, rough=0.7) if paint_tile else None
        if st is not None:
            paint_tile(st)
            st.finish()
        sole_uv = A.patch(sole, rough=0.8)
        shoes = []
        for s, x in ((1, ".L"), (-1, ".R")):
            sc = an.shoe_sculpt(b, s, kind, r_scale)
            o = sc.build(faces=faces, symmetric=False)
            a = b.ankle_j(s)
            bm = bmesh.new()
            bm.from_mesh(o.data)
            uvl = bm.loops.layers.uv.verify()
            for fc in bm.faces:
                c = fc.calc_center_median()
                for lp in fc.loops:
                    if c.z < 0.018:
                        lp[uvl].uv = sole_uv
                    elif st is not None:
                        p = lp.vert.co
                        u = 0.5 + (a.y - p.y) / (b.foot_len * 1.2) * (1 if s > 0 else 1)
                        v = (p.z) / (b.foot_len * 0.75)
                        lp[uvl].uv = st.uv(min(1, max(0, u)), min(1, max(0, v)))
            bm.to_mesh(o.data)
            bm.free()
            o.name = "Shoe" + x

            def fn(co, x=x):
                ws = {}
                for n in ("shin" + x, "foot" + x, "toe" + x):
                    d, _ = self.rig.seg_dist(n, co)
                    ws[n] = 1.0 / ((d / self.radii[n]) + 0.05) ** 6
                return ws

            self.add(o, ("fn", fn))
            shoes.append(o)
        return shoes

    def build_body(self, faces=3400, legs=True, arms=True, res=None):
        sc = an.body_sculpt(self.b, res=res or self.b.height * 0.0065, legs=legs, arms=arms)
        o = sc.build(faces=faces)
        o.name = "BodyForm"
        self.body_sculpt = sc
        self.body = o
        self.body_bvh = bvh_of(o)
        self.add(o, ("body", sc))
        return o

    def tile_for(self, circ, length, pad=0.06, rough=0.85, metal=0.0, min_px=48):
        w = max(min_px, int(circ * self.density))
        h = max(min_px, int(length * self.density))
        return self.A.alloc(w, h, pad, rough=rough, metal=metal)

    # ------------------------------------------------------------------
    def assemble(self, anims):
        """Rig → skin → join → material → clips → export."""
        rig_obj = self.rig.build()
        self.rig_obj = rig_obj
        mat = self.A.material(self.id)
        joined = []
        for obj, w in self.parts:
            if isinstance(w, str):
                rigid(obj, w)
            elif w[0] == "body":
                self.weights_by_tags(obj, w[1])
            elif w[0] == "fn":
                self.weights_explicit(obj, w[1])
            elif w[0] == "tagfn":
                self.weights_by_tags(obj, self.body_sculpt, tag_of=w[1])
            obj.data.materials.clear()
            obj.data.materials.append(mat)
            joined.append(obj)
        for o in self.morph:
            for kb in o.data.shape_keys.key_blocks[1:]:
                kb.value = 0.0
            o.active_shape_key_index = 0
            rigid(o, "head")
            o.data.materials.clear()
            o.data.materials.append(mat)
        body_parts = [o for o in joined if not o.name.startswith("Prop_")]
        props = [o for o in joined if o.name.startswith("Prop_")]
        body = join(body_parts, "Body")
        meshes = [body] + self.morph + props
        for o in meshes:
            bind(o, rig_obj)
        an_ = am.Animator(rig_obj, self.rig)
        an_.sk.dims = dict(waist=self.b.waist, pelvis=self.b.pelvis, chest=self.b.chest)
        self.sk = an_.sk
        for name, seconds, fn, loop in anims(an_.sk):
            an_.clip(name, seconds, fn, loop=loop)
        self.meshes = meshes
        return rig_obj, meshes

    def export(self):
        path = os.path.join(OUT, f"{self.id}.glb")
        export(self.rig_obj, self.meshes, path)
        return path


def standard_clips(p: am.Persona, play=None, extra=()):
    """The clip set every character ships with; `play` is the instrument clip factory."""

    def make(sk):
        out = [
            ("Idle", 4.0 / p.tempo, am.idle(p, sk), True),
            ("LookAround", 5.0, am.look_around(p, sk), True),
            ("Walk", 1.0 / (p.stride ** 0.3), am.walk(p, sk), True),
            ("Run", 0.62, am.walk(p, sk, run=True), True),
            ("Jump", 0.8, am.jump(p, sk), True),
            ("Talk", 3.2, am.talk(p, sk), True),
            ("Wave", 1.6, am.wave(p, sk), True),
            ("Cheer", 1.4, am.cheer(p, sk), True),
            ("Sad", 4.0, am.sad(p, sk), True),
            ("Dance", 2.0, am.dance(p, sk), True),
            ("Nod", 1.4, am.nod(p, sk), True),
            ("Surprised", 1.6, am.surprised(p, sk), True),
            ("Laugh", 1.8, am.laugh(p, sk), True),
            ("Think", 3.0, am.think(p, sk), True),
            ("TurnL", 0.7, am.turn(p, sk, 1), True),
            ("TurnR", 0.7, am.turn(p, sk, -1), True),
        ]
        if play:
            out.append(("Play", 4.0, play(sk), True))
        else:
            out.append(("Play", 3.0, am.sing(p, sk), True))
        for e in extra:
            out.append(e(sk))
        return out

    return make
