"""
Procedural, personality-driven animation for the cast.

Poses are written as rotations in *armature axes* (X pitch: + swings a hanging
limb back / tips the head forward; Y roll about the forward axis; Z yaw), applied
hierarchically (a child's rotation is expressed in its rest frame, then carried
by its parents). Arms can instead be solved with analytic two-bone IK to hand
targets, with a palm/finger orientation for the hand, which is how instrument
grips are authored: the targets live in the instrument's frame, which rides on
the chest, so fingers stay on the fretboard while the body sways.

Every clip layers breathing, weight shift, follow-through on the head and
hands, and the character's personality (energy, posture, gait, gesture size).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

from .kit import Rig

D = math.radians
FPS = 30
TAU = 2 * math.pi


def E(x=0.0, y=0.0, z=0.0) -> Matrix:
    return Euler((D(x), D(y), D(z)), "XYZ").to_matrix()


def rot_between(a: Vector, b: Vector) -> Matrix:
    return a.normalized().rotation_difference(b.normalized()).to_matrix()


def frame(f: Vector, n: Vector) -> Matrix:
    f = f.normalized()
    n = (n - f * n.dot(f)).normalized()
    return Matrix((f, n, f.cross(n))).transposed()


# ---------------------------------------------------------------------------
# personality
# ---------------------------------------------------------------------------


@dataclass
class Persona:
    energy: float = 1.0  # overall amplitude
    tempo: float = 1.0  # speed multiplier for idles
    slouch: float = 0.0  # deg forward lean of the upper back
    head_fwd: float = 0.0  # deg head pitched forward (elders, shy)
    chin_up: float = 0.0  # deg (proud)
    stride: float = 1.0  # walk leg swing
    bounce: float = 1.0  # walk vertical bob
    sway: float = 1.0  # hip sway
    arm_swing: float = 1.0
    elbow_bend: float = 12.0
    spread: float = 7.0  # arms away from body at rest (deg)
    idle: str = "plain"  # plain | hands_back | hands_hips | hands_front | fidget | arms_crossed
    talk: str = "open"  # open | precise | big | gentle
    gait: str = "normal"  # normal | skip | shuffle | stride | waddle | glide
    lean_walk: float = 4.0
    feminine: bool = False
    tilt: float = 0.0  # resting head tilt (deg, roll)
    extra: dict = field(default_factory=dict)


# ---------------------------------------------------------------------------
# skeleton maths
# ---------------------------------------------------------------------------


class Skeleton:
    def __init__(self, rig: Rig):
        self.rig = rig
        self.head = {n: rig.bones[n][0].copy() for n in rig.order}
        self.tail = {n: rig.bones[n][1].copy() for n in rig.order}
        self.parent = {n: rig.bones[n][2] for n in rig.order}
        self.order = list(rig.order)
        self.dims: dict = {}

    def solve(self, R: dict, hips_loc=Vector()):
        """Global rotation G and posed head position P for every bone."""
        G, P = {}, {}
        for n in self.order:
            p = self.parent[n]
            r = R.get(n, Matrix.Identity(3))
            if p is None:
                G[n] = r.copy()
                P[n] = self.head[n].copy()
            else:
                G[n] = G[p] @ r
                P[n] = P[p] + G[p] @ (self.head[n] - self.head[p])
            if n == "hips":
                P[n] = P[n] + Vector(hips_loc)
        return G, P

    def point(self, G, P, bone, rest_point: Vector) -> Vector:
        """Where a rest-pose point rigidly attached to `bone` ends up."""
        return P[bone] + G[bone] @ (Vector(rest_point) - self.head[bone])

    def ik_arm(self, R: dict, side: str, target: Vector, pole: Vector, hips_loc=Vector(), hand_dir=None, palm=None):
        """Two-bone IK: set R[upper_arm/forearm(/hand)] so the wrist reaches `target`."""
        ua, fa, hd = "upper_arm" + side, "forearm" + side, "hand" + side
        G, P = self.solve(R, hips_loc)
        S = P[ua]
        a = (self.head[fa] - self.head[ua]).length
        b = (self.head[hd] - self.head[fa]).length
        to = target - S
        d = min(max(to.length, abs(a - b) + 1e-4), (a + b) * 0.999)
        u = to.normalized()
        cosA = (a * a + d * d - b * b) / (2 * a * d)
        sinA = math.sqrt(max(0.0, 1 - cosA * cosA))
        v = pole - u * pole.dot(u)
        if v.length < 1e-5:
            v = Vector((0, 0, -1)) - u * (-u.z)
        v.normalize()
        Epos = S + (u * cosA + v * sinA) * a
        Wpos = S + u * d
        Gp = G["shoulder" + side]
        rest_ua = self.head[fa] - self.head[ua]
        G_ua = rot_between(rest_ua, Epos - S)
        R[ua] = Gp.inverted() @ G_ua
        rest_fa = self.head[hd] - self.head[fa]
        cur = G_ua @ rest_fa
        G_fa = rot_between(cur, Wpos - Epos) @ G_ua
        R[fa] = G_ua.inverted() @ G_fa
        if hand_dir is not None and palm is not None:
            rf, rp = self.hand_rest(side)
            G_hd = frame(hand_dir, palm) @ frame(rf, rp).inverted()
            R[hd] = G_fa.inverted() @ G_hd
        return R

    def hand_rest(self, side):
        """Rest finger direction and palm normal of a hand."""
        hd = "hand" + side
        f = (self.tail[hd] - self.head[hd]).normalized()
        s = 1 if side == ".L" else -1
        # palm faces the body midline, perpendicular to the fingers, in the XZ plane
        across = Vector((-s, 0, 0))
        palm = (across - f * across.dot(f)).normalized()
        return f, palm


# ---------------------------------------------------------------------------
# pose container
# ---------------------------------------------------------------------------


class Pose:
    def __init__(self):
        self.R: dict[str, Matrix] = {}
        self.loc = Vector()
        self.locs: dict[str, Vector] = {}  # translations for prop_* helper bones (armature-rest axes, parent-relative)
        self.ik: list = []  # (side, target_fn(G,P)->Vector, pole, hand_dir_fn, palm_fn)

    def add(self, bone, x=0.0, y=0.0, z=0.0):
        m = E(x, y, z)
        self.R[bone] = m @ self.R[bone] if bone in self.R else m
        return self

    def sym(self, bone, x=0.0, y=0.0, z=0.0, side_sign=1):
        """Add the same pose to .L and its mirror to .R."""
        self.add(bone + ".L", x, y, z)
        self.add(bone + ".R", x, -y, -z)
        return self

    def side(self, bone, side, x=0.0, y=0.0, z=0.0):
        s = 1 if side == ".L" else -1
        return self.add(bone + side, x, y * s, z * s)


# ---------------------------------------------------------------------------
# keying
# ---------------------------------------------------------------------------


class Animator:
    def __init__(self, rig_obj, rig: Rig):
        self.obj = rig_obj
        self.sk = Skeleton(rig)
        self.rest = {pb.name: pb.bone.matrix_local.to_3x3() for pb in rig_obj.pose.bones}
        for pb in rig_obj.pose.bones:
            pb.rotation_mode = "QUATERNION"
        rig_obj.animation_data_create()

    def key(self, frame_no, pose: Pose):
        R = dict(pose.R)
        for side, tgt, pole, fdir, palm in pose.ik:
            G, P = self.sk.solve(R, pose.loc)
            self.sk.ik_arm(R, side, tgt(G, P), pole(G, P) if callable(pole) else pole, pose.loc, fdir(G, P) if fdir else None, palm(G, P) if palm else None)
        for pb in self.obj.pose.bones:
            r = R.get(pb.name, Matrix.Identity(3))
            m = self.rest[pb.name]
            pb.rotation_quaternion = (m.inverted() @ r @ m).to_quaternion()
            pb.keyframe_insert("rotation_quaternion", frame=frame_no)
            if pb.name == "hips":
                pb.location = m.inverted() @ pose.loc
                pb.keyframe_insert("location", frame=frame_no)
            elif pb.name.startswith("prop_"):
                pb.location = m.inverted() @ Vector(pose.locs.get(pb.name, (0, 0, 0)))
                pb.keyframe_insert("location", frame=frame_no)

    def clip(self, name, seconds, fn, step=2, loop=True):
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        self.obj.animation_data.action = act
        n = max(2, int(round(seconds * FPS)))
        for f in range(0, n + 1, step):
            t = (f / n) if loop else min(1.0, f / n)
            self.key(f, fn(t % 1.0 if loop and f < n else (0.0 if loop else t)))
        if (n % step) and loop:
            self.key(n, fn(0.0))
        self.obj.animation_data.action = None
        return act


# ---------------------------------------------------------------------------
# motion library
# ---------------------------------------------------------------------------


def s_(t, k=1.0, ph=0.0):
    return math.sin(TAU * (t * k + ph))


def c_(t, k=1.0, ph=0.0):
    return math.cos(TAU * (t * k + ph))


def base_pose(p: Persona, t=0.0, breath=1.0, rest_arms=True) -> Pose:
    """Neutral standing pose for this persona with breathing at phase t (one breath per cycle)."""
    po = Pose()
    br = s_(t) * breath
    po.add("spine", p.slouch * 0.4 - br * 0.8, 0, 0)
    po.add("chest", p.slouch * 0.6 - br * 1.6, 0, 0)
    po.add("neck", p.head_fwd * 0.5 - p.chin_up * 0.4 + br * 0.6, 0, 0)
    po.add("head", p.head_fwd * 0.5 - p.chin_up * 0.6 - p.slouch * 0.8 + br * 0.8, p.tilt, 0)
    po.sym("shoulder", 0, br * 1.2, 0)
    po.loc = Vector((0, 0, br * 0.002))
    if rest_arms:
        hang(po, p)
    # hands relaxed: fingers softly curled, thumb tucked
    po.sym("fingers", 0, 14, 0)
    po.sym("fingers2", 0, 16, 0)
    po.sym("thumb", 0, 8, 0)
    return po


def hang(po: Pose, p: Persona, swing_l=0.0, swing_r=0.0):
    """Arms from the A-pose down to the sides (+ optional swing in degrees)."""
    spread_rest = 38.0
    down = spread_rest - p.spread
    po.add("upper_arm.L", swing_l, down, 0)
    po.add("upper_arm.R", swing_r, -down, 0)
    po.add("forearm.L", -p.elbow_bend - max(0, -swing_l) * 0.5, 0, 0)
    po.add("forearm.R", -p.elbow_bend - max(0, -swing_r) * 0.5, 0, 0)
    po.sym("hand", 0, 4, 0)
    return po


def legs_stand(po: Pose, p: Persona, shift=0.0):
    """Contrapposto: weight shifts to one leg (shift -1..1), the other knee softens."""
    sh = shift * p.sway
    po.add("hips", 0, sh * 3.5, 0)
    po.loc += Vector((sh * 0.012, 0, -abs(sh) * 0.004))
    po.add("spine", 0, -sh * 2.5, 0)
    po.add("chest", 0, -sh * 1.5, 0)
    po.add("thigh.L", -max(0, -sh) * 6, -sh * 3.5, 0)
    po.add("thigh.R", -max(0, sh) * 6, -sh * 3.5, 0)
    po.add("shin.L", max(0, -sh) * 10, 0, 0)
    po.add("shin.R", max(0, sh) * 10, 0, 0)
    po.add("foot.L", -max(0, -sh) * 4, sh * 3.5, 0)
    po.add("foot.R", -max(0, sh) * 4, sh * 3.5, 0)
    return po


def _hold(po: Pose, sk: Skeleton, side, bone, rest_pt, pole, fdir=None, palm=None):
    po.ik.append((side, lambda G, P: sk.point(G, P, bone, rest_pt), pole, fdir, palm))


def idle_arms(po: Pose, p: Persona, t, sk: Skeleton):
    kind = p.idle
    hang(po, p, 0, 0)
    hz = sk.head["hips"].z
    cz = sk.head["chest"].z
    W = sk.dims.get("waist", (0.12, 0.09))
    Pv = sk.dims.get("pelvis", (0.13, 0.1))
    C = sk.dims.get("chest", (0.15, 0.11, 0.12))
    for side, s in ((".L", 1), (".R", -1)):
        if kind == "hands_back":
            _hold(po, sk, side, "hips", Vector((s * 0.03, Pv[1] + 0.05, hz + 0.03)), Vector((s * 1, 0.6, 0)), lambda G, P, s=s: Vector((-s, 0.3, -0.4)), lambda G, P: Vector((0, 1, 0)))
        elif kind == "hands_hips":
            _hold(po, sk, side, "hips", Vector((s * (W[0] + 0.035), -0.01, hz + 0.06)), Vector((s * 1, 0.5, 0.2)), lambda G, P, s=s: Vector((-s * 0.3, 0.5, -1)), lambda G, P, s=s: Vector((-s, 0, 0)))
        elif kind == "hands_front":
            _hold(po, sk, side, "hips", Vector((s * 0.035, -(W[1] + 0.07), hz + 0.05)), Vector((s * 1, 0.3, -0.2)), lambda G, P, s=s: Vector((-s, -0.3, -0.5)), lambda G, P: Vector((0, 1, 0.2)))
        elif kind == "arms_crossed":
            _hold(po, sk, side, "chest", Vector((-s * (C[0] * 0.55), -(C[1] + 0.06), cz - 0.01 + s * 0.015)), Vector((s * 1, 0.2, -0.6)), lambda G, P, s=s: Vector((-s, 0, 0.15)), lambda G, P: Vector((0, 1, 0)))
    if kind == "arms_crossed":
        po.sym("fingers", 0, 30, 0)
    if kind == "hands_front":
        po.sym("fingers", 0, 25, 0)
    if kind == "fidget":
        k = 0.5 + 0.5 * s_(t, 2)
        _hold(po, sk, ".R", "chest", Vector((-0.04, -(C[1] + 0.05), cz + 0.03 + 0.015 * k)), Vector((-1, 0.3, -0.5)), lambda G, P: Vector((0.7, 0, 0.6)), lambda G, P: Vector((0, 1, 0)))
        po.side("fingers", ".R", 0, 30 + 25 * k, 0)
    return po


def idle(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t * 2, 1.0, rest_arms=False)
        shift = 0.6 * s_(t, 1, 0.1)
        legs_stand(po, p, shift)
        idle_arms(po, p, t, sk)
        # slow look around + settle
        po.add("head", 2 * s_(t, 1, 0.3) * p.energy, 0, 8 * s_(t, 1, 0.55) * p.energy)
        po.add("neck", 0, 0, 3 * s_(t, 1, 0.5) * p.energy)
        po.sym("fingers", 0, 3 * s_(t, 2), 0)
        return po

    return fn


def look_around(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t * 2, 1.0, rest_arms=False)
        legs_stand(po, p, 0.4)
        idle_arms(po, p, t, sk)
        # glance left, hold, glance right, hold, back (eased)
        k = (0.0, 0.0, 1.0, 1.0, 0.0, -1.0, -1.0, 0.0, 0.0)
        x = t * (len(k) - 1)
        i = int(x)
        f = x - i
        f = f * f * (3 - 2 * f)
        yaw = k[i] + (k[min(i + 1, len(k) - 1)] - k[i]) * f
        po.add("head", -3 * abs(yaw), 0, 32 * yaw * p.energy)
        po.add("neck", 0, 0, 10 * yaw * p.energy)
        po.add("chest", 0, 0, 6 * yaw * p.energy)
        return po

    return fn


def walk(p: Persona, sk: Skeleton, run=False):
    amp = (1.5 if run else 1.0)

    def fn(t):
        ph = t  # one full stride (left + right step)
        po = base_pose(p, t * 2, 0.4, rest_arms=False)
        st = p.stride * (1.3 if run else 1.0)
        lean = p.lean_walk * (2.2 if run else 1.0)
        po.add("spine", lean * 0.5, 0, 0).add("chest", lean * 0.5, 0, 0).add("head", -lean * 0.6, 0, 0)
        # legs: thigh swing, knee bend on the passing/recovery phase, foot roll
        for side, off in ((".L", 0.0), (".R", 0.5)):
            a = TAU * (ph + off)
            swing = math.sin(a)
            th = -28 * st * swing * amp
            knee = 8 + (32 if not run else 60) * max(0.0, math.sin(a + 1.2)) * st
            foot = 12 * math.sin(a - 0.6) * st
            if p.gait == "shuffle":
                th *= 0.6
                knee *= 0.6
                foot *= 0.5
            po.add("thigh" + side, th, 0, 0)
            po.add("shin" + side, knee, 0, 0)
            po.add("foot" + side, -foot - 4, 0, 0)
            po.add("toe" + side, max(0, -math.sin(a)) * 18, 0, 0)
        # pelvis: bob twice per cycle, sway, twist
        bob = (0.016 if not run else 0.03) * p.bounce * abs(math.cos(TAU * ph))
        if p.gait == "skip":
            bob *= 1.6
        po.loc = Vector((0.012 * p.sway * math.sin(TAU * ph), 0, -bob + (0.01 if p.gait == "skip" else 0.0)))
        po.add("hips", 0, 5 * p.sway * math.sin(TAU * ph), 7 * math.sin(TAU * ph) * st)
        po.add("chest", 0, -3 * p.sway * math.sin(TAU * ph), -10 * math.sin(TAU * ph) * st)
        # arms counter-swing with lag
        sw = 22 * p.arm_swing * amp
        l = sw * math.sin(TAU * (ph + 0.5) - 0.3)
        r = sw * math.sin(TAU * ph - 0.3)
        if p.idle in ("hands_back",) and not run:
            idle_arms(po, p, t, sk)
        else:
            hang(po, p, l, r)
            if run:
                po.add("forearm.L", -55, 0, 0).add("forearm.R", -55, 0, 0)
                po.sym("fingers", 0, 40, 0)
        po.add("head", 2 * abs(math.cos(TAU * ph)), 0, 3 * math.sin(TAU * ph))
        return po

    return fn


def jump(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, 0, 0, rest_arms=False)
        up = math.sin(math.pi * min(1, t * 1.25))
        crouch = max(0.0, 1 - t * 4) * 0.6 + max(0.0, t - 0.85) * 4 * 0.5
        po.add("thigh.L", -30 * up - 20 * crouch, -4, 0).add("thigh.R", -10 * up - 20 * crouch, 4, 0)
        po.add("shin.L", 60 * up + 40 * crouch, 0, 0).add("shin.R", 25 * up + 40 * crouch, 0, 0)
        po.add("foot.L", -20 * up, 0, 0).add("foot.R", 10 * up, 0, 0)
        po.add("spine", 10 * crouch - 6 * up, 0, 0)
        hang(po, p, -40 * up, -55 * up)
        po.add("upper_arm.L", 0, -30 * up, 0).add("upper_arm.R", 0, 30 * up, 0)
        po.sym("fingers", 0, -10 * up, 0)
        po.add("head", -8 * up, 0, 0)
        po.loc = Vector((0, 0, -0.06 * crouch))
        return po

    return fn


def talk(p: Persona, sk: Skeleton):
    big = {"open": 1.0, "precise": 0.6, "big": 1.5, "gentle": 0.7}[p.talk] * p.energy

    def fn(t):
        po = base_pose(p, t * 2, 1.0, rest_arms=False)
        legs_stand(po, p, 0.35 * s_(t, 1, 0.2))
        # beat gestures: right hand explains twice, left hand opens once
        g1 = max(0.0, s_(t, 2, 0.05)) ** 1.5
        g2 = max(0.0, s_(t, 1, 0.55)) ** 1.5
        hang(po, p, 0, 0)
        po.add("upper_arm.R", -30 * g1 * big, 10 * g1 * big, -10 * g1)
        po.add("forearm.R", -55 * g1 * big, 0, -25 * g1)
        po.side("hand", ".R", -20 * g1, 0, 30 * g1)
        po.side("fingers", ".R", 0, -14 * g1, 0)
        po.side("thumb", ".R", 0, -12 * g1, 0)
        po.add("upper_arm.L", -22 * g2 * big, -14 * g2 * big, 12 * g2)
        po.add("forearm.L", -45 * g2 * big, 0, 20 * g2)
        po.side("hand", ".L", -15 * g2, 0, -35 * g2)
        po.side("fingers", ".L", 0, -12 * g2, 0)
        # head nods on beats, slight tilt changes
        po.add("head", 5 * s_(t, 4) * big - 2, 4 * s_(t, 1, 0.3), 6 * s_(t, 1, 0.1))
        po.add("chest", 2 * s_(t, 2, 0.1), 0, 4 * s_(t, 1))
        return po

    return fn


def wave(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t, 1.0, rest_arms=False)
        legs_stand(po, p, -0.4)
        hang(po, p, 0, 0)
        w = s_(t, 3)
        po.add("upper_arm.R", -10, 120 * p.energy ** 0.3, 20)
        po.add("forearm.R", -30, 0, -40 + 25 * w)
        po.side("hand", ".R", 0, 0, 12 * w)
        po.side("fingers", ".R", 0, -14, 0)
        po.side("thumb", ".R", 0, -20, 0)
        po.add("head", -4, -6, -10)
        po.add("chest", 0, -4, -6)
        return po

    return fn


def cheer(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, 0, 0, rest_arms=False)
        hop = abs(s_(t, 2))
        po.loc = Vector((0, 0, 0.04 * hop * p.energy - 0.02))
        po.add("thigh.L", -14 * hop, 0, 0).add("thigh.R", -14 * hop, 0, 0)
        po.add("shin.L", 26 * hop, 0, 0).add("shin.R", 26 * hop, 0, 0)
        po.add("upper_arm.L", -20, -135 + 8 * hop, 0).add("upper_arm.R", -20, 135 - 8 * hop, 0)
        po.add("forearm.L", -25, 0, 0).add("forearm.R", -25, 0, 0)
        po.sym("fingers", 0, 55, 0)
        po.sym("fingers2", 0, 60, 0)
        po.add("head", -14, 0, 6 * s_(t, 1))
        po.add("chest", -8, 0, 0)
        return po

    return fn


def sad(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t, 1.4, rest_arms=False)
        legs_stand(po, p, 0.3)
        po.add("chest", 10, 0, 0).add("spine", 6, 0, 0)
        po.add("head", 18 + 2 * s_(t, 1), 6, 0)
        po.sym("shoulder", 0, -6, 4)
        hang(po, p, 6, 6)
        po.add("upper_arm.L", -10, 8, 10).add("upper_arm.R", -10, -8, -10)
        po.add("forearm.L", -45, 0, 30).add("forearm.R", -40, 0, -30)
        return po

    return fn


def dance(p: Persona, sk: Skeleton):
    """Festival two-step: side steps on the beat, skirt-friendly hips, arms up and around."""

    def fn(t):
        po = base_pose(p, t * 2, 0.3, rest_arms=False)
        e = p.energy
        beat = s_(t, 2)
        step = s_(t, 1)
        po.loc = Vector((0.05 * step * e, 0, -0.025 * abs(beat) * e))
        for side, sgn in ((".L", 1), (".R", -1)):
            lift = max(0.0, sgn * step)
            po.add("thigh" + side, -26 * lift * e, sgn * 3, 0)
            po.add("shin" + side, 44 * lift * e, 0, 0)
            po.add("foot" + side, -10 * lift, 0, 0)
        po.add("hips", 0, 7 * step * e, 12 * s_(t, 1, 0.25) * e)
        po.add("chest", 0, -5 * step * e, -10 * s_(t, 1, 0.25) * e)
        po.add("upper_arm.L", -40 - 15 * beat, -60 - 20 * step, 10).add("upper_arm.R", -40 + 15 * beat, 60 - 20 * step, -10)
        po.add("forearm.L", -70 - 15 * beat, 0, 25).add("forearm.R", -70 + 15 * beat, 0, -25)
        po.sym("hand", 0, 0, 20 * beat)
        po.sym("fingers", 0, -8, 0)
        po.add("head", -4, 6 * step, -8 * step)
        return po

    return fn


def nod(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t, 0.6, rest_arms=False)
        legs_stand(po, p, 0.3)
        idle_arms(po, p, t, sk)
        k = math.sin(math.pi * min(1, t * 1.6)) * (1 if t < 0.62 else 0)
        po.add("head", 14 * k * s_(t, 2.5) ** 2 + 8 * k, 0, 0)
        po.add("neck", 6 * k, 0, 0)
        return po

    return fn


def surprised(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t, 0.5, rest_arms=False)
        k = min(1.0, t * 6) * (1 - max(0.0, t - 0.7) / 0.3 * 0.6)
        po.add("spine", -6 * k, 0, 0).add("chest", -8 * k, 0, 0)
        po.add("head", -10 * k, 0, 0)
        po.sym("shoulder", 0, 10 * k, 0)
        hang(po, p, -20 * k, -20 * k)
        po.add("upper_arm.L", 0, -25 * k, 0).add("upper_arm.R", 0, 25 * k, 0)
        po.add("forearm.L", -60 * k, 0, 30 * k).add("forearm.R", -60 * k, 0, -30 * k)
        po.sym("fingers", 0, -20 * k, 0)
        po.loc = Vector((0, 0.02 * k, 0))
        legs_stand(po, p, -0.2)
        return po

    return fn


def laugh(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t, 0.0, rest_arms=False)
        legs_stand(po, p, 0.4)
        sh = s_(t, 6) * (1 - t * 0.5)
        po.add("chest", -6 + 4 * sh, 0, 0).add("spine", 4 * sh, 0, 0)
        po.add("head", -16 + 6 * sh, 4, 6)
        po.sym("shoulder", 0, 6 * sh, 0)
        hang(po, p, -10, 0)
        po.add("upper_arm.L", -20, -20, 20).add("forearm.L", -80, 0, 40)
        return po

    return fn


def think(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t, 1.0, rest_arms=False)
        legs_stand(po, p, -0.5)
        hang(po, p, 0, 0)
        po.add("upper_arm.R", -45, 25, -20).add("forearm.R", -120, 0, -30)
        po.side("hand", ".R", -10, 0, 20)
        po.side("fingers", ".R", 0, 35, 0)
        po.add("upper_arm.L", -15, -20, 30).add("forearm.L", -75, 0, 50)
        po.add("head", -6 + 2 * s_(t, 1), 10, 14)
        return po

    return fn


def turn(p: Persona, sk: Skeleton, sign=1):
    """In-place turn step: lead with the head, then shoulders, hips and a foot shuffle."""

    def fn(t):
        po = base_pose(p, 0, 0.3, rest_arms=False)
        k = math.sin(math.pi * t)
        lead = math.sin(math.pi * min(1, t * 1.6))
        po.add("head", 0, 0, 28 * sign * lead * p.energy)
        po.add("chest", 0, 0, 14 * sign * k)
        po.add("hips", 0, 0, 6 * sign * k)
        side = ".L" if sign > 0 else ".R"
        other = ".R" if sign > 0 else ".L"
        po.add("thigh" + side, -20 * k, 0, 10 * sign * k)
        po.add("shin" + side, 30 * k, 0, 0)
        po.add("thigh" + other, 0, 0, -6 * sign * k)
        hang(po, p, -8 * k, -8 * k)
        po.loc = Vector((0, 0, -0.01 * k))
        return po

    return fn


# ---------------------------------------------------------------------------
# instruments: grips authored in the instrument's rest frame
# ---------------------------------------------------------------------------


@dataclass
class Grip:
    """Rest-pose instrument frame riding on `bone`: origin + axes (along, across, out)."""

    bone: str
    origin: Vector
    along: Vector  # neck direction / main axis
    out: Vector  # string-face normal / facing direction

    @property
    def across(self):
        return self.out.cross(self.along).normalized()

    def at(self, a, c, o):
        return self.origin + self.along.normalized() * a + self.across * c + self.out.normalized() * o


def play_guitar(p: Persona, sk: Skeleton, g: Grip, neck_len=0.26, strum_at=0.06, tempo=1.0, neck_start=0.12):
    """Strum with the right hand over the soundhole; the left hand frets along
    the neck, changing chords every bar; head drops to the fretboard now and then."""

    def fn(t):
        po = base_pose(p, t * 2, 0.6, rest_arms=False)
        legs_stand(po, p, 0.3 * s_(t, 1, 0.2))
        beat = s_(t, 8 * tempo)
        po.add("chest", 2 + 1.5 * abs(beat), 0, 3 * s_(t, 1))
        po.add("head", 10 + 6 * max(0, s_(t, 1, 0.1)), 6, -16 + 8 * s_(t, 1))
        po.add("foot.R", -8 * max(0.0, beat), 0, 0)
        chord = [0.55, 0.42, 0.62, 0.48][int(t * 4) % 4]
        slide = chord + 0.02 * s_(t, 16)

        def bone_point(G, P, rest):
            return sk.point(G, P, g.bone, rest)

        def gdir(G, v):
            return (G[g.bone] @ v).normalized()

        # strumming wrist travels across the strings
        sweep = 0.05 * beat
        po.ik.append(
            (
                ".R",
                lambda G, P: bone_point(G, P, g.at(strum_at - 0.05, sweep - 0.02, 0.06)),
                lambda G, P: Vector((0, 0.6, -1)),
                lambda G, P: gdir(G, -g.across * 0.6 - g.out * 0.4 + g.along * -0.2),
                lambda G, P: gdir(G, -g.out),
            )
        )
        po.ik.append(
            (
                ".L",
                lambda G, P: bone_point(G, P, g.at(neck_start + neck_len * slide, -0.05, -0.02)),
                lambda G, P: Vector((0.2, 0.3, -1)),
                lambda G, P: gdir(G, g.across * 0.9 + g.out * 0.4),
                lambda G, P: gdir(G, -g.along * 0.4 + g.out * 0.6),
            )
        )
        po.side("fingers", ".L", 0, 45 + 10 * s_(t, 4), 0)
        po.side("fingers2", ".L", 0, 50, 0)
        po.side("thumb", ".L", 0, 20, 0)
        po.side("fingers", ".R", 0, 30 + 15 * beat, 0)
        po.side("fingers2", ".R", 0, 35, 0)
        return po

    return fn


def play_accordion(p: Persona, sk: Skeleton, centre_rest: Vector, half_w=0.16, tempo=1.0):
    """Hands on the two ends; the bellows open and close with the phrase."""

    def fn(t):
        po = base_pose(p, t * 2, 0.6, rest_arms=False)
        legs_stand(po, p, 0.4 * s_(t, 1))
        push = s_(t, 2 * tempo)
        po.add("chest", 3, 0, 5 * s_(t, 1))
        po.add("head", 4 + 4 * abs(s_(t, 4)), 8 * s_(t, 1), -10 * s_(t, 1, 0.3))
        w = half_w + 0.05 * push
        po.locs["prop_acc.L"] = Vector((w - half_w, 0, 0.015 * push))
        po.locs["prop_acc.R"] = Vector((-(w - half_w), 0, -0.015 * push))

        def tgt(side):
            sx = 1 if side == ".L" else -1

            def f(G, P):
                return sk.point(G, P, "chest", centre_rest + Vector((sx * w, -0.02, -0.04 + 0.015 * push * sx)))

            return f

        for side in (".L", ".R"):
            sx = 1 if side == ".L" else -1
            po.ik.append((side, tgt(side), Vector((sx * 0.4, 0.4, -1)), lambda G, P, sx=sx: Vector((0, -0.3, 1)), lambda G, P, sx=sx: Vector((-sx, 0, 0))))
        po.sym("fingers", 0, 30, 0)
        po.side("fingers", ".R", 0, 10 * max(0, s_(t, 8)), 0)
        return po

    return fn


def play_trumpet(p: Persona, sk: Skeleton, g: Grip, tempo=1.0):
    """The trumpet rides on the head (mouthpiece at the lips); the right hand
    works the valves, the left cradles the casing; phrases lift the bell."""

    def fn(t):
        po = base_pose(p, t * 2, 0.4, rest_arms=False)
        legs_stand(po, p, 0.4)
        phrase = s_(t, 1)
        po.add("chest", -4 - 4 * phrase, 0, 0).add("spine", -3 * phrase, 0, 0)
        po.add("head", -6 - 8 * phrase, 0, 4 * s_(t, 1, 0.3))
        po.add("neck", -3 * phrase, 0, 0)
        po.ik.append((".R", lambda G, P: sk.point(G, P, g.bone, g.at(0.0, -0.035, -0.02)), Vector((-1, 0.2, -0.6)),
                      lambda G, P: (G[g.bone] @ (g.along * 0.4 + g.out * 0.9)).normalized(), lambda G, P: (G[g.bone] @ g.across).normalized()))
        po.ik.append((".L", lambda G, P: sk.point(G, P, g.bone, g.at(0.02, 0.04, -0.035)), Vector((1, 0.2, -0.6)),
                      lambda G, P: (G[g.bone] @ (g.along * 0.5 + g.out * 0.8)).normalized(), lambda G, P: (G[g.bone] @ -g.across).normalized()))
        po.side("fingers", ".R", 0, 25 + 30 * max(0, s_(t, 8 * tempo)), 0)
        po.side("fingers", ".L", 0, 55, 0).side("fingers2", ".L", 0, 50, 0)
        return po

    return fn


def play_drum(p: Persona, sk: Skeleton, g: Grip, tempo=1.0):
    """Drum on a strap: alternating strikes onto the head with a little lift between."""

    def fn(t):
        po = base_pose(p, t * 2, 0.4, rest_arms=False)
        legs_stand(po, p, 0.4 * s_(t, 1))
        for side, s, ph in ((".R", -1, 0.0), (".L", 1, 0.5)):
            hit = max(0.0, s_(t, 4 * tempo, ph))
            lift = 0.02 + 0.09 * hit ** 0.6

            def tgt(G, P, s=s, lift=lift):
                return sk.point(G, P, g.bone, g.at(s * 0.06, 0.0, lift + 0.03))

            po.ik.append((side, tgt, Vector((-s * 1, 0.3, -0.5)), lambda G, P: (G[g.bone] @ (-g.out * 0.4 + Vector((0, -1, 0)))).normalized(), lambda G, P, s=s: Vector((-s, 0, 0))))
        po.sym("fingers", 0, 60, 0).sym("fingers2", 0, 60, 0)
        po.add("head", 8 + 4 * abs(s_(t, 4 * tempo)), 0, 0)
        return po

    return fn


def conduct(p: Persona, sk: Skeleton, tempo=1.0):
    """Baton in the right hand drawing a 3/4 pattern, left hand shaping dynamics."""

    def fn(t):
        po = base_pose(p, t * 2, 0.6, rest_arms=False)
        legs_stand(po, p, 0.2)
        a = TAU * t * 2 * tempo
        x = math.sin(a) * 25
        y = math.cos(a * 1.5) * 18
        po.add("upper_arm.R", -60 + y, 35 + x * 0.6, -20).add("forearm.R", -50 - y * 0.5, 0, -30)
        po.side("hand", ".R", -15, 0, 0)
        po.side("fingers", ".R", 0, 40, 0)
        swell = s_(t, 1)
        po.add("upper_arm.L", -50 - 20 * swell, -40, 15).add("forearm.L", -60, 0, 25)
        po.side("hand", ".L", 0, 0, -30 * swell)
        po.add("chest", -4, 0, 6 * math.sin(a)).add("head", -8, 0, 8 * math.sin(a))
        return po

    return fn


def sing(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t * 2, 1.5, rest_arms=False)
        legs_stand(po, p, 0.6 * s_(t, 1))
        swell = 0.5 + 0.5 * s_(t, 1)
        po.add("chest", -6 * swell, 0, 3 * s_(t, 1))
        po.add("head", -12 * swell, 5 * s_(t, 1), 6 * s_(t, 1, 0.3))
        hang(po, p, 0, 0)
        po.add("upper_arm.L", -40 * swell, -30 * swell, 20).add("forearm.L", -50 * swell, 0, 30 * swell)
        po.add("upper_arm.R", -45 * swell, 25 * swell, -15).add("forearm.R", -40 * swell, 0, -20 * swell)
        po.sym("fingers", 0, -10, 0)
        return po

    return fn


def hold_lantern(p: Persona, sk: Skeleton):
    def fn(t):
        po = base_pose(p, t * 2, 1.0, rest_arms=False)
        legs_stand(po, p, 0.5 * s_(t, 1, 0.1))
        hang(po, p, 0, 0)
        po.add("upper_arm.L", -35, -10, 10).add("forearm.L", -70, 0, 20)
        po.side("fingers", ".L", 0, 70, 0).side("fingers2", ".L", 0, 70, 0)
        po.add("head", 4 * s_(t, 1), 0, 10 * s_(t, 1, 0.3))
        return po

    return fn
