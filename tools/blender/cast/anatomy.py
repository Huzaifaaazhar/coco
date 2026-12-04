"""
Anatomy for the cast: proportions → joints → rig, the sculpted clothed body
form, hands with fingers, shoes, and an expressive head.

The head is sculpted from metaball clay (cranium, cheeks, jaw, chin, nose,
ears, carved eye sockets), then receives:
  * eyeballs with painted irises on their own bones (eye.L / eye.R),
  * upper and lower eyelid shells with a lash line, shape keys: blink, squint, wide,
  * brows that sit on the skin, shape keys: brow_up, brow_angry, brow_sad,
  * a mouth patch conformed to the face, shape keys: mouth_open, mouth_smile,
    mouth_frown, mouth_O, mouth_wide (lips, teeth, tongue, cavity).
Those morph targets are what the game drives for blinking, talking and emotion.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import bmesh
from mathutils import Matrix, Quaternion, Vector

from .kit import Rig, Sculpt, Tile, bvh_of, mesh_obj, raycast_front, uv_layer, uv_planar, uv_spot

D = math.radians


# ---------------------------------------------------------------------------
# proportions
# ---------------------------------------------------------------------------


@dataclass
class Body:
    height: float
    head: float  # crown to chin
    leg: float = 0.46  # hip joint height / height
    shoulder: float = 0.17  # half width to shoulder joint
    hip: float = 0.08  # half width to hip joint
    arm: float = 0.39  # arm length (shoulder→fingertip) / height
    neck: float = 0.04  # neck length / height
    chest: tuple = (0.15, 0.11, 0.13)  # ribcage semi-axes (x, y, z)
    waist: tuple = (0.12, 0.09)
    pelvis: tuple = (0.14, 0.1)
    belly: float = 0.0  # 0..1
    bust: float = 0.0  # 0..1 (soft, modest)
    r_uarm: tuple = (0.042, 0.034)
    r_farm: tuple = (0.034, 0.025)
    r_thigh: tuple = (0.065, 0.045)
    r_shin: tuple = (0.045, 0.03)
    r_neck: float = 0.04
    hand: float = 0.15  # hand length / arm length
    foot: float = 0.16  # foot length / height
    spread: float = 38.0  # A-pose arm angle from vertical
    feminine: bool = False

    def __post_init__(self):
        H = self.height
        self.hip_z = self.leg * H
        self.head_base = H - self.head
        self.neck_base = self.head_base - self.neck * H
        self.chest_z = self.hip_z + 0.6 * (self.neck_base - self.hip_z)
        self.hc = Vector((0, 0, self.head_base + self.head * 0.5))
        self.arm_len = self.arm * H
        self.hand_len = self.arm_len * self.hand
        self.uarm_len = (self.arm_len - self.hand_len) * 0.53
        self.farm_len = (self.arm_len - self.hand_len) * 0.47
        self.thigh_len = self.hip_z * 0.5
        self.shin_len = self.hip_z * 0.44
        self.foot_len = self.foot * H

    # joints, side s = +1 (left, +X) / -1 (right)
    def shoulder_j(self, s):
        return Vector((s * self.shoulder, 0.005, self.neck_base - 0.025 * self.height))

    def arm_dir(self, s):
        a = D(self.spread)
        return Vector((s * math.sin(a), 0.0, -math.cos(a)))

    def elbow_j(self, s):
        return self.shoulder_j(s) + self.arm_dir(s) * self.uarm_len + Vector((0, 0.012, 0))

    def wrist_j(self, s):
        return self.elbow_j(s) + self.arm_dir(s) * self.farm_len + Vector((0, -0.018, 0))

    def hip_j(self, s):
        return Vector((s * self.hip, 0.0, self.hip_z - 0.01))

    def knee_j(self, s):
        return self.hip_j(s) + Vector((s * 0.004, -0.01, -self.thigh_len))

    def ankle_j(self, s):
        return self.knee_j(s) + Vector((s * 0.002, 0.012, -self.shin_len))

    def toe_j(self, s):
        a = self.ankle_j(s)
        return Vector((a.x + s * 0.008, a.y - self.foot_len * 0.62, 0.025))


def build_rig(b: Body) -> Rig:
    r = Rig("Rig")
    H = b.height
    r.add("root", (0, 0, 0), (0, 0.15, 0))
    r.add("hips", (0, 0, b.hip_z), (0, 0, b.hip_z + 0.08), "root")
    r.add("spine", (0, 0, b.hip_z + 0.02), (0, 0, b.chest_z), "hips")
    r.add("chest", (0, 0, b.chest_z), (0, 0, b.neck_base), "spine")
    r.add("neck", (0, 0, b.neck_base), (0, 0, b.head_base), "chest")
    r.add("head", (0, 0, b.head_base), (0, 0, H), "neck")
    for s, x in ((1, ".L"), (-1, ".R")):
        sh = b.shoulder_j(s)
        r.add("shoulder" + x, (s * 0.02, -0.005, b.neck_base - 0.012), sh, "chest")
        r.add("upper_arm" + x, sh, b.elbow_j(s), "shoulder" + x)
        r.add("forearm" + x, b.elbow_j(s), b.wrist_j(s), "upper_arm" + x)
        w = b.wrist_j(s)
        d = b.arm_dir(s)
        hl = b.hand_len
        knuck = w + d * hl * 0.5
        r.add("hand" + x, w, knuck, "forearm" + x)
        r.add("fingers" + x, knuck, knuck + d * hl * 0.27, "hand" + x)
        r.add("fingers2" + x, knuck + d * hl * 0.27, knuck + d * hl * 0.5, "fingers" + x)
        tb = w + d * hl * 0.12 + Vector((0, -hl * 0.16, 0)) - Vector((s * hl * 0.05, 0, 0))
        r.add("thumb" + x, tb, tb + (d * 0.55 + Vector((0, -0.6, 0)) - Vector((s * 0.25, 0, 0))).normalized() * hl * 0.38, "hand" + x)
        r.add("thigh" + x, b.hip_j(s), b.knee_j(s), "hips")
        r.add("shin" + x, b.knee_j(s), b.ankle_j(s), "thigh" + x)
        a = b.ankle_j(s)
        ball = Vector((a.x + s * 0.005, a.y - b.foot_len * 0.38, 0.03))
        r.add("foot" + x, a, ball, "shin" + x)
        r.add("toe" + x, ball, b.toe_j(s), "foot" + x)
    return r


# ---------------------------------------------------------------------------
# body form (the clothed figure; garments layer on top)
# ---------------------------------------------------------------------------


def body_sculpt(b: Body, res=0.009, legs=True, arms=True) -> Sculpt:
    sc = Sculpt("BodyForm", res=res)
    cx, cy, cz = b.chest
    # ribcage + shoulders girdle
    sc.ellipsoid((0, 0.004, b.chest_z + cz * 0.25), (cx, cy, cz), "torso")
    sc.ellipsoid((0, 0.01, b.neck_base - 0.03), (b.shoulder * 0.82, cy * 0.7, 0.045), "torso")
    if b.bust > 0:
        for s in (1, -1):
            sc.ball((s * cx * 0.42, -cy * 0.62, b.chest_z + cz * 0.05), cx * 0.3 * (0.6 + 0.4 * b.bust), "torso")
    # waist / belly
    wz = (b.hip_z + b.chest_z) * 0.5 + 0.01
    sc.ellipsoid((0, 0.0, wz), (b.waist[0], b.waist[1], (b.chest_z - b.hip_z) * 0.45), "torso")
    if b.belly > 0:
        sc.ellipsoid((0, -b.waist[1] * 0.35 * b.belly, wz - 0.01), (b.waist[0] * (1 + 0.25 * b.belly), b.waist[1] * (1 + 0.6 * b.belly), (b.chest_z - b.hip_z) * 0.42), "torso")
    # pelvis + seat
    sc.ellipsoid((0, 0.008, b.hip_z + 0.005), (b.pelvis[0], b.pelvis[1], 0.075 * b.height / 1.4), "pelvis")
    for s in (1, -1):
        sc.ball((s * b.pelvis[0] * 0.45, b.pelvis[1] * 0.45, b.hip_z - 0.02), b.pelvis[0] * 0.5, "pelvis")
    # neck
    sc.tube((0, 0.006, b.neck_base - 0.04), (0, 0.004, b.head_base + 0.02), b.r_neck, b.r_neck * 0.92, "neck")
    for s, x in ((1, ".L"), (-1, ".R")):
        if arms:
            sh = b.shoulder_j(s)
            sc.ball(sh + Vector((s * -0.004, 0, 0.004)), b.r_uarm[0] * 1.22, "uarm" + x)
            sc.tube(sh, b.elbow_j(s), b.r_uarm[0], b.r_uarm[1], "uarm" + x, bulge=0.12)
            sc.tube(b.elbow_j(s), b.wrist_j(s), b.r_farm[0], b.r_farm[1], "farm" + x, bulge=0.1)
        if legs:
            sc.tube(b.hip_j(s) + Vector((0, 0, 0.02)), b.knee_j(s), b.r_thigh[0], b.r_thigh[1], "thigh" + x, bulge=0.08)
            sc.tube(b.knee_j(s), b.ankle_j(s) + Vector((0, 0, 0.03)), b.r_shin[0], b.r_shin[1], "shin" + x, bulge=0.22)
    return sc


def hand_sculpt(b: Body, s: int, mitt=False) -> tuple[Sculpt, Matrix]:
    """Sculpt a left hand in a canonical frame (fingers -Z, palm normal -X,
    thumb -Y), returned with the matrix that places it at the wrist."""
    L = b.hand_len
    sc = Sculpt("Hand", res=L * 0.03)
    sc.ball((0, 0, 0.02 * L), L * 0.15, "wrist")
    sc.ellipsoid((0.0, 0.0, -0.3 * L), (0.11 * L, 0.24 * L, 0.24 * L), "palm")
    sc.ellipsoid((-0.01 * L, -0.08 * L, -0.2 * L), (0.1 * L, 0.12 * L, 0.14 * L), "palm")  # thumb pad
    fy = [-0.17, -0.055, 0.06, 0.17]
    fl = [0.42, 0.46, 0.43, 0.34]
    fr = 0.06 * L
    for i, (y, l) in enumerate(zip(fy, fl)):
        k = Vector((0.0, y * L, -0.5 * L))
        m = k + Vector((-0.04 * L, y * L * 0.08, -l * L * 0.55))
        t = m + Vector((-0.08 * L, y * L * 0.05, -l * L * 0.42))
        if mitt:
            sc.tube(k, t, fr * 1.6, fr * 1.3, "f")
            continue
        sc.tube(k, m, fr * 1.05, fr * 0.95, f"fa{i}", step=0.5)
        sc.tube(m, t, fr * 0.92, fr * 0.8, f"fb{i}", step=0.5)
    tb = Vector((-0.05 * L, -0.2 * L, -0.15 * L))
    tm = tb + Vector((-0.06 * L, -0.13 * L, -0.18 * L))
    tt = tm + Vector((-0.04 * L, -0.06 * L, -0.14 * L))
    sc.tube(tb, tm, fr * 1.25, fr * 1.05, "thumb", step=0.5)
    sc.tube(tm, tt, fr * 1.05, fr * 0.85, "thumb", step=0.5)
    for e in sc.els:
        if e["tag"].startswith("f"):
            e["s"] = 4.0
            e["r"] = e["R"] / 0.684
    # frame: canonical -Z → arm direction, -X → toward the body (palm in)
    d = b.arm_dir(s)
    z_axis = -d
    x_axis = Vector((s * math.cos(D(b.spread)), 0, s * math.sin(D(b.spread))))
    # palm normal is -X canonical; for the left hand it points to -X world (towards body)
    y_axis = z_axis.cross(x_axis)
    rot = Matrix((x_axis, y_axis, z_axis)).transposed()
    if s < 0:
        rot = rot @ Matrix.Scale(-1, 3, Vector((1, 0, 0)))
    M = Matrix.Translation(b.wrist_j(s)) @ rot.to_4x4()
    return sc, M


def shoe_sculpt(b: Body, s: int, kind="shoe", r_scale=1.0) -> Sculpt:
    a = b.ankle_j(s)
    L = b.foot_len
    sc = Sculpt("Shoe", res=L * 0.035)
    w = L * 0.2 * r_scale
    sc.tube(a + Vector((0, 0.0, 0.035)), Vector((a.x, a.y + L * 0.05, L * 0.12)), b.r_shin[1] * 1.08, w * 1.05, "ankle")
    sc.ellipsoid((a.x, a.y + L * 0.08, L * 0.085), (w * 0.95, L * 0.2, L * 0.09), "heel")
    sc.ellipsoid((a.x + s * w * 0.1, a.y - L * 0.25, L * 0.08), (w * 1.05, L * 0.3, L * 0.08), "mid")
    sc.ellipsoid((a.x + s * w * 0.15, a.y - L * 0.5, L * 0.065), (w * 1.0, L * 0.18, L * 0.065), "toe")
    if kind == "boot":
        sc.tube(a + Vector((0, 0.005, 0.03)), a + Vector((0, 0.01, L * 0.6)), b.r_shin[1] * 1.3, b.r_shin[1] * 1.45, "ankle")
    return sc


# ---------------------------------------------------------------------------
# head
# ---------------------------------------------------------------------------


@dataclass
class Face:
    """Head design in head-height units (H = crown→chin)."""

    cranium: tuple = (0.41, 0.44, 0.44)
    cranium_z: float = 0.1
    face: tuple = (0.3, 0.31, 0.33)
    cheek_r: float = 0.105
    cheek_pos: tuple = (0.16, -0.27, -0.15)
    jaw: tuple = (0.2, 0.17, 0.12)
    jaw_z: float = -0.27
    chin_r: float = 0.06
    chin_y: float = -0.28
    chin_z: float = -0.37
    jaw_corners: float = 0.0  # square jaw (0..1)
    nose: str = "button"  # button | long | broad | hook | snub
    nose_size: float = 1.0
    nose_z: float = -0.1
    ears: float = 1.0
    ear_out: float = 0.0
    eye_x: float = 0.15
    eye_z: float = -0.02
    eye_y: float = -0.3  # eyeball centre depth (H)
    eye_r: float = 0.1
    eye_tilt: float = 4.0  # degrees, outer corner up
    lid_open: float = -40.0  # upper-lid edge angle (deg); more negative = more open
    lid_low: float = 48.0
    iris: str = "#5A3517"
    iris_size: float = 0.56  # iris radius / eye radius (front view)
    brow_col: str = "#2A1A12"
    brow_w: float = 0.036
    brow_arch: float = 0.04
    brow_z: float = 0.15
    brow_len: float = 0.2
    brow_tilt: float = 0.0  # deg, positive raises the inner end
    mouth_w: float = 0.11
    mouth_z: float = -0.25
    lip_col: str = "#B0584F"
    lip_upper: float = 0.016
    lip_lower: float = 0.024
    smile: float = 0.08  # resting smile curve
    socket_depth: float = 1.0
    extra: list = field(default_factory=list)  # [(kind, centre, size/semi, tag)] in H units


class HeadParts:
    def __init__(self):
        self.head = None
        self.eyes = None
        self.lids = None
        self.brows = None
        self.mouth = None
        self.eye_centres = {}
        self.eye_r = 0.0
        self.bvh = None
        self.face_tile: Tile | None = None
        self.face_map = None  # (origin, right, up, su, sv) for the face tile planar projection


def project_radial(bvh, c, H, x, z, inner_y=0.05, front_y=-0.6):
    """Project a face-plane point (x, z in metres relative to the head centre)
    onto the skin along a ray aimed at a point inside the head, so features
    wrap around the curve of the face instead of shooting past it."""
    p0 = c + Vector((x, front_y * H, z))
    q = c + Vector((x * 0.25, inner_y * H, z * 0.6))
    d = (q - p0).normalized()
    hit = bvh.ray_cast(p0, d)
    if hit[0] is None:
        return c + Vector((x, -0.42 * H, z))
    return hit[0]


def head_sculpt(b: Body, f: Face) -> Sculpt:
    H = b.head
    c = b.hc
    sc = Sculpt("Head", res=H * 0.022)

    def P(x, y, z):
        return c + Vector((x * H, y * H, z * H))

    sc.ellipsoid(P(0, 0.03, f.cranium_z), tuple(v * H for v in f.cranium), "cranium")
    sc.ellipsoid(P(0, -0.07, -0.1), tuple(v * H for v in f.face), "face")
    for s in (1, -1):
        sc.ball(P(s * f.cheek_pos[0], f.cheek_pos[1], f.cheek_pos[2]), f.cheek_r * H, "cheek")
    sc.ellipsoid(P(0, -0.17, f.jaw_z), tuple(v * H for v in f.jaw), "jaw")
    sc.ball(P(0, f.chin_y, f.chin_z), f.chin_r * H, "chin")
    if f.jaw_corners > 0:
        for s in (1, -1):
            sc.ball(P(s * f.jaw[0] * 0.85, -0.08, f.jaw_z - 0.02), f.jaw_corners * 0.09 * H, "jaw")
    # nose
    n = f.nose_size
    ny = -0.42
    if f.nose == "button":
        sc.ellipsoid(P(0, ny + 0.02, f.nose_z + 0.03), (0.035 * H * n, 0.05 * H * n, 0.07 * H * n), "nose")
        sc.ball(P(0, ny - 0.03 * n, f.nose_z - 0.02), 0.05 * H * n, "nose")
        for s in (1, -1):
            sc.ball(P(s * 0.04 * n, ny - 0.0, f.nose_z - 0.035), 0.033 * H * n, "nose")
    elif f.nose == "snub":
        sc.ellipsoid(P(0, ny + 0.02, f.nose_z + 0.02), (0.03 * H * n, 0.045 * H * n, 0.06 * H * n), "nose")
        sc.ball(P(0, ny - 0.025 * n, f.nose_z - 0.01), 0.045 * H * n, "nose")
    elif f.nose == "broad":
        sc.ellipsoid(P(0, ny + 0.03, f.nose_z + 0.04), (0.04 * H * n, 0.05 * H * n, 0.09 * H * n), "nose")
        sc.ball(P(0, ny - 0.035 * n, f.nose_z - 0.03), 0.058 * H * n, "nose")
        for s in (1, -1):
            sc.ball(P(s * 0.055 * n, ny - 0.0, f.nose_z - 0.045), 0.042 * H * n, "nose")
    elif f.nose in ("long", "hook"):
        sc.tube(P(0, ny + 0.03, f.nose_z + 0.1), P(0, ny - 0.07 * n, f.nose_z - 0.05), 0.032 * H * n, 0.04 * H * n, "nose")
        if f.nose == "hook":
            sc.ball(P(0, ny - 0.02 * n, f.nose_z + 0.03), 0.04 * H * n, "nose")
        for s in (1, -1):
            sc.ball(P(s * 0.045 * n, ny - 0.01, f.nose_z - 0.06), 0.035 * H * n, "nose")
    # ears
    if f.ears > 0:
        for s in (1, -1):
            q = Quaternion((0, 0, 1), s * D(-12 - 25 * f.ear_out))
            sc.ellipsoid(P(s * (f.cranium[0] - 0.02 + 0.03 * f.ear_out), 0.03, -0.05), (0.035 * H, 0.085 * H * f.ears, 0.12 * H * f.ears), "ear", rot=q)
    # eye sockets
    for s in (1, -1):
        # carve a seat for the eyeball; the lids, not the skull, frame the eye
        sc.ellipsoid(P(s * f.eye_x, f.eye_y - 0.02, f.eye_z), (f.eye_r * 1.25 * H, f.eye_r * 1.05 * H * f.socket_depth, f.eye_r * 1.12 * H), "socket", neg=True)
    for kind, cen, size, tag in f.extra:
        if kind == "ball":
            sc.ball(P(*cen), size * H, tag)
        else:
            sc.ellipsoid(P(*cen), tuple(v * H for v in size), tag)
    return sc


# --- eyes -------------------------------------------------------------------


def _sphere(bm, centre, r, segs=18, rings=12):
    out = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    for v in out["verts"]:
        v.co += centre
    return out["verts"]


def build_eyes(b: Body, f: Face, hp: HeadParts, eye_tile: Tile):
    """Eyeballs facing -Y with azimuthal UVs into the eye tile (front pole at centre)."""
    bm = bmesh.new()
    uvl = uv_layer(bm)
    R = hp.eye_r
    for s, cen in hp.eye_centres.items():
        vs = _sphere(bm, Vector((0, 0, 0)), R, 20, 14)
        # rotate so the poles point along Y (front pole = -Y)
        rot = Matrix.Rotation(D(90), 4, "X")
        for v in vs:
            v.co = rot @ v.co + cen
        faces = {f2 for v in vs for f2 in v.link_faces}
        for fc in faces:
            for lp in fc.loops:
                p = (lp.vert.co - cen) / R
                ang = math.acos(max(-1, min(1, -p.y)))  # 0 at the front pole
                rr = ang / math.pi  # 0..1
                phi = math.atan2(p.z, p.x)
                u = 0.5 + 0.5 * rr * math.cos(phi)
                v = 0.5 + 0.5 * rr * math.sin(phi)
                lp[uvl].uv = eye_tile.uv(u, v)
    return mesh_obj("Eyes", bm)


def paint_eye(t: Tile, f: Face, glow=None):
    from .kit import hex_rgb, shade

    t.rect(0, 0, 1, 1, (246, 240, 232), 128)
    # sclera shading toward the back
    for k in range(10):
        r = 0.5 - k * 0.012
        c = int(246 - (10 - k) * 5)
        t.ellipse(0.5, 0.5, r * 1.0, r, (c, c - 4, c - 10)) if k < 4 else None
    t.ellipse(0.5, 0.5, 0.36, 0.36, (250, 246, 240))
    # visible-front angle of the iris: rr = angle/pi, iris spans ~ iris_size * 50 degrees
    ir = 0.5 * (math.asin(min(0.99, f.iris_size)) / math.pi) * 1.15
    base = hex_rgb(f.iris)
    t.ellipse(0.5, 0.5, ir * 1.04, ir * 1.04, shade(base, 0.35))
    t.ellipse(0.5, 0.5, ir * 0.97, ir * 0.97, base)
    # radial fibres
    for k in range(48):
        a = 2 * math.pi * k / 48
        c = shade(base, 1.45 if k % 2 else 0.75)
        t.line([(0.5 + math.cos(a) * ir * 0.42, 0.5 + math.sin(a) * ir * 0.42), (0.5 + math.cos(a) * ir * 0.92, 0.5 + math.sin(a) * ir * 0.92)], c, 1.2)
    t.ellipse(0.5, 0.5, ir * 0.62, ir * 0.62, shade(base, 1.25))
    t.ellipse(0.5, 0.5, ir * 0.48, ir * 0.48, (14, 10, 12))
    # catch-lights (upper outer + small lower)
    t.ellipse(0.5 + ir * 0.38, 0.5 + ir * 0.4, ir * 0.22, ir * 0.22, (255, 255, 255))
    t.ellipse(0.5 - ir * 0.3, 0.5 - ir * 0.36, ir * 0.09, ir * 0.09, (255, 252, 240))
    if glow:
        em = t.a.emissive_layer()
        from PIL import ImageDraw

        d = ImageDraw.Draw(em)
        g = hex_rgb(glow)
        box = [t.X(0.5 - ir), t.Y(0.5 + ir), t.X(0.5 + ir), t.Y(0.5 - ir)]
        d.ellipse(box, fill=tuple(int(v * 0.55) for v in g))
        box = [t.X(0.5 - ir * 0.5), t.Y(0.5 + ir * 0.5), t.X(0.5 + ir * 0.5), t.Y(0.5 - ir * 0.5)]
        d.ellipse(box, fill=(0, 0, 0))
    t.finish()


# --- eyelids ----------------------------------------------------------------


def _lid_points(cen, R, s, tilt, psi0, psi1, rows, cols, thick, span=84):
    """Grid on a sphere shell: arc across the eye (azimuth) rotated about X from psi0 to psi1."""
    rows_out = []
    for i in range(rows):
        t = i / (rows - 1)
        psi = D(psi0 + (psi1 - psi0) * t)
        row = []
        for j in range(cols):
            a = D(-span + 2 * span * j / (cols - 1))
            p = Vector((R * math.sin(a), -R * math.cos(a), 0))
            # lid edge lies a little higher at the outer corner for a gentle almond shape
            p = Matrix.Rotation(psi, 3, "X") @ p
            p = Matrix.Rotation(D(tilt) * s * -1, 3, "Y") @ p
            row.append(cen + p * thick)
        rows_out.append(row)
    return rows_out


def build_lids(b: Body, f: Face, hp: HeadParts, skin_tile_uv, lash_uv):
    """Upper and lower lid shells for both eyes with shape keys.
    Rows: back (hidden in the socket) → edge; the last row is the dark lash rim."""
    R = hp.eye_r
    rows, cols = 7, 13
    poses = {
        "Basis": (f.lid_open, f.lid_low),
        "blink": (10.0, 14.0),
        "squint": (f.lid_open + 14, 20.0),
        "wide": (f.lid_open - 16, f.lid_low + 8),
    }
    bm = bmesh.new()
    uvl = uv_layer(bm)
    layout = []  # (verts grid) per lid
    for s, cen in hp.eye_centres.items():
        for upper in (True, False):
            grid = []
            for i in range(rows + 1):
                grid.append([bm.verts.new((0, 0, 0)) for _ in range(cols)])
            for i in range(rows):
                for j in range(cols - 1):
                    if upper:
                        q = (grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j])
                    else:
                        q = (grid[i][j + 1], grid[i][j], grid[i + 1][j], grid[i + 1][j + 1])
                    fc = bm.faces.new(q)
                    uv = lash_uv if i >= rows - 2 else skin_tile_uv
                    for lp in fc.loops:
                        lp[uvl].uv = uv
            layout.append((s, cen, upper, grid))
    bm.verts.index_update()
    layout = [(s, cen, upper, [[v.index for v in row] for row in grid]) for s, cen, upper, grid in layout]
    obj = mesh_obj("Lids", bm)
    me = obj.data

    def coords(pose):
        up_edge, lo_edge = poses[pose]
        out = {}
        for s, cen, upper, grid in layout:
            if upper:
                pts = _lid_points(cen, R, s, f.eye_tilt, -112, up_edge, rows, cols, 1.06)
            else:
                pts = _lid_points(cen, R, s, f.eye_tilt * 0.5, 100, lo_edge, rows, cols, 1.05)
            # inner rim row tucks back to the eyeball (gives lid thickness + lash line)
            rim = _lid_points(cen, R, s, f.eye_tilt if upper else f.eye_tilt * 0.5, -112 if upper else 100, up_edge if upper else lo_edge, rows, cols, 0.99)
            for i in range(rows):
                for j in range(cols):
                    out[grid[i][j]] = pts[i][j]
            for j in range(cols):
                out[grid[rows][j]] = rim[rows - 1][j]
        return out

    base = coords("Basis")
    for idx, co in base.items():
        me.vertices[idx].co = co
    obj.shape_key_add(name="Basis")
    for name in ("blink", "squint", "wide"):
        k = obj.shape_key_add(name=name)
        for idx, co in coords(name).items():
            k.data[idx].co = co
    from .kit import shade_smooth

    shade_smooth(obj)
    return obj


# --- brows ------------------------------------------------------------------


def build_brows(b: Body, f: Face, hp: HeadParts, hair_uv):
    H = b.head
    c = b.hc
    bvh = hp.bvh
    n = 9
    poses = {
        "Basis": (0.0, 0.0, 0.0),  # (lift, inner_drop, outer_drop) in H
        "brow_up": (0.045, -0.005, 0.0),
        "brow_angry": (-0.01, 0.04, -0.02),
        "brow_sad": (0.005, -0.045, 0.02),
    }

    def strip(s, pose):
        lift, inner, outer = poses[pose]
        pts = []
        for i in range(n):
            t = i / (n - 1)  # 0 inner → 1 outer
            x = s * (f.eye_x - f.brow_len * 0.45 + f.brow_len * t)
            z = f.eye_z + f.brow_z + f.brow_arch * math.sin(math.pi * min(1, t * 1.15)) - D(f.brow_tilt) * 0.12 * (1 - t)
            z += lift - inner * (1 - t) - outer * t
            w = f.brow_w * (0.85 + 0.35 * math.sin(math.pi * min(1, t * 0.9 + 0.1))) * (1 - 0.55 * t * t)
            pts.append((x, z, w))
        out = []
        for x, z, w in pts:
            col = []
            for dz in (-0.5, 0.5):
                col.append(project_radial(bvh, c, H, x * H, (z + dz * w) * H))
            out.append(col)
        return out

    bm = bmesh.new()
    uvl = uv_layer(bm)
    rows = []
    for s in (1, -1):
        grid = [[bm.verts.new((0, 0, 0)) for _ in range(4)] for _ in range(n)]  # lower-front, upper-front, upper-top, lower-top
        for i in range(n - 1):
            for k in range(4):
                a, bb = grid[i][k], grid[i][(k + 1) % 4]
                c2, d2 = grid[i + 1][(k + 1) % 4], grid[i + 1][k]
                fc = bm.faces.new((a, bb, c2, d2) if s > 0 else (d2, c2, bb, a))
                for lp in fc.loops:
                    lp[uvl].uv = hair_uv
        rows.append((s, grid))
    bm.verts.index_update()
    rows = [(s, [[v.index for v in r] for r in grid]) for s, grid in rows]
    obj = mesh_obj("Brows", bm)
    me = obj.data
    th = 0.012 * H

    def coords(pose):
        out = {}
        for s, grid in rows:
            st = strip(s, pose)
            for i, (lo, hi) in enumerate(st):
                nrm = Vector((0, -1, 0.15)).normalized()
                out[grid[i][0]] = lo + nrm * 0.002
                out[grid[i][1]] = hi + nrm * 0.002
                out[grid[i][2]] = hi + nrm * th
                out[grid[i][3]] = lo + nrm * th
        return out

    for idx, co in coords("Basis").items():
        me.vertices[idx].co = co
    obj.shape_key_add(name="Basis")
    for name in ("brow_up", "brow_angry", "brow_sad"):
        k = obj.shape_key_add(name=name)
        for idx, co in coords(name).items():
            k.data[idx].co = co
    from .kit import shade_smooth

    shade_smooth(obj)
    return obj


# --- mouth ------------------------------------------------------------------


def build_mouth(b: Body, f: Face, hp: HeadParts, uvs):
    """Elliptical mouth patch projected onto the face.
    Rings: 0 opening edge (inner lip line), 1 lip outer edge, 2..4 skin blend
    (the last ring never moves, so the patch stays seamless with the head).
    Inside the opening: a teeth row (upper half) and a cavity fan with a tongue.
    uvs = (lip_fn(x, z), face_fn(co), teeth_uv, cavity_uv, tongue_uv)."""
    H = b.head
    c = b.hc
    bvh = hp.bvh
    N = 24
    W = f.mouth_w
    lip_fn, face_fn, teeth_uv, cav_uv, tongue_uv = uvs

    poses = {
        #               w    up      lo     smile          O
        "Basis": (1.0, 0.0012, 0.0012, f.smile, 0.0),
        "mouth_open": (0.95, 0.03, 0.08, f.smile * 0.6, 0.0),
        "mouth_smile": (1.16, 0.004, 0.012, f.smile + 0.3, 0.0),
        "mouth_frown": (0.92, 0.0012, 0.0012, f.smile - 0.3, 0.0),
        "mouth_O": (0.6, 0.045, 0.055, 0.0, 1.0),
        "mouth_wide": (1.2, 0.018, 0.028, f.smile + 0.1, 0.0),
    }
    falloff = [1.0, 1.0, 0.55, 0.22, 0.0]
    widen = [1.0, 1.07, 1.3, 1.6, 1.95]

    def ring_pts(pose, k):
        w, up, lo, sm, O = poses[pose]
        bw, bup, blo, bsm, _ = poses["Basis"]
        t = falloff[k]
        w, up, lo, sm = bw + (w - bw) * t, bup + (up - bup) * t, blo + (lo - blo) * t, bsm + (sm - bsm) * t
        out = []
        for i in range(N):
            a = 2 * math.pi * i / N
            ca, sa = math.cos(a), math.sin(a)
            x = W * w * ca * widen[k]
            if k == 0:
                z = (up if sa >= 0 else lo) * sa
            elif k == 1:
                z = (up + f.lip_upper) * sa if sa >= 0 else (lo + f.lip_lower) * sa
            else:
                ext = W * 0.5 * (widen[k] - 1)
                z = (up * 0.6 + f.lip_upper + ext * 1.15) * sa if sa >= 0 else (lo * 0.7 + f.lip_lower + ext * 1.5) * sa
            z += sm * W * ca * ca * (1.0 if k <= 2 else 0.6)
            if k == 1 and sa > 0:
                z -= 0.005 * max(0.0, 1 - abs(ca) * 4) * sa  # cupid's bow dip
            out.append((x, z))
        return out

    def project(x, z, push=0.0):
        hit = project_radial(bvh, c, H, x * H, (f.mouth_z + z) * H)
        return hit + Vector((0, push, 0))

    def coords(pose):
        pts = [ring_pts(pose, k) for k in range(5)]
        w, up, lo, sm, O = poses[pose]
        depth = (up + lo) * H * 0.5
        rings = []
        for k in range(5):
            push = -0.0032 * (1 + O) if k == 1 else (-0.0014 * (1 + O) if k == 0 else -0.0004)
            rings.append([project(x, z, push) for x, z in pts[k]])
        half = N // 2
        teeth = []
        for i in range(half + 1):
            x, z = pts[0][i]
            edge = abs(math.cos(2 * math.pi * i / N))
            teeth.append(project(x * 0.94, z - up * (0.55 - 0.45 * edge), depth * 0.3 + 0.0015))
        centre = project(0, (up - lo) * 0.5, depth + 0.006)
        return rings, teeth, centre

    rings_co, teeth_co, centre_co = coords("Basis")
    bm = bmesh.new()
    uvl = uv_layer(bm)
    rings = [[bm.verts.new(p) for p in r] for r in rings_co]
    teeth = [bm.verts.new(p) for p in teeth_co]
    centre = bm.verts.new(centre_co)
    base_pts = [ring_pts("Basis", k) for k in range(5)]
    vert_xz = {}
    for k in range(5):
        for i in range(N):
            vert_xz[rings[k][i]] = base_pts[k][i]
    half = N // 2
    for k in range(4):
        for i in range(N):
            q = (rings[k + 1][i], rings[k + 1][(i + 1) % N], rings[k][(i + 1) % N], rings[k][i])
            fc = bm.faces.new(q)
            for lp in fc.loops:
                lp[uvl].uv = lip_fn(*vert_xz[lp.vert]) if k == 0 else face_fn(lp.vert.co)
    for i in range(half):
        fc = bm.faces.new((rings[0][i], rings[0][i + 1], teeth[i + 1], teeth[i]))
        for lp in fc.loops:
            lp[uvl].uv = teeth_uv if 3 <= i <= half - 4 else cav_uv
        fc = bm.faces.new((teeth[i], teeth[i + 1], centre))
        for lp in fc.loops:
            lp[uvl].uv = cav_uv
    for i in range(half, N):
        fc = bm.faces.new((rings[0][i], rings[0][(i + 1) % N], centre))
        for lp in fc.loops:
            lp[uvl].uv = tongue_uv if (half + 3) <= i <= (N - 4) else cav_uv
    bm.verts.index_update()
    order = [v.index for r in rings for v in r] + [v.index for v in teeth] + [centre.index]
    obj = mesh_obj("Mouth", bm)
    obj.shape_key_add(name="Basis")
    for name in ("mouth_open", "mouth_smile", "mouth_frown", "mouth_O", "mouth_wide"):
        k = obj.shape_key_add(name=name)
        r, t, cc = coords(name)
        flat = [p for row in r for p in row] + t + [cc]
        for idx, co in zip(order, flat):
            k.data[idx].co = co
    from .kit import shade_smooth

    shade_smooth(obj)
    return obj


def place_eyes(b: Body, f: Face, hp: HeadParts):
    H = b.head
    c = b.hc
    hp.eye_r = f.eye_r * H
    for s in (1, -1):
        hp.eye_centres[s] = c + Vector((s * f.eye_x * H, f.eye_y * H, f.eye_z * H))


def cut_mouth_hole(head, mouth, b: Body, f: Face):
    """Remove head faces behind the mouth so the cavity shows when it opens:
    the hole is the union of the opening (ring 0) over every mouth pose,
    so it always lies under the patch's skin rings."""
    import bmesh as _bm

    N = 24
    polys = []
    keys = mouth.data.shape_keys.key_blocks
    for kb in keys:
        pts = [(kb.data[i].co.x, kb.data[i].co.z) for i in range(N)]
        cx = sum(p[0] for p in pts) / N
        cz = sum(p[1] for p in pts) / N
        polys.append([(cx + (x - cx) * 1.04, cz + (z - cz) * 1.08) for x, z in pts])

    def inside(poly, x, z):
        ins = False
        j = len(poly) - 1
        for i in range(len(poly)):
            xi, zi = poly[i]
            xj, zj = poly[j]
            if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi:
                ins = not ins
            j = i
        return ins

    H = b.head
    c = b.hc
    bm = _bm.new()
    bm.from_mesh(head.data)
    kill = []
    for fc in bm.faces:
        p = fc.calc_center_median()
        if p.y > c.y - 0.2 * H:
            continue
        if any(inside(poly, p.x, p.z) for poly in polys):
            kill.append(fc)
    _bm.ops.delete(bm, geom=kill, context="FACES")
    bm.to_mesh(head.data)
    bm.free()
    head.data.update()
    return len(kill)
