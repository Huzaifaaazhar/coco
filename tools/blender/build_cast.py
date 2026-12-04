"""
Songs Beyond the Marigold Bridge — build the cast in Blender.

    python tools/blender/build_cast.py                 # every design
    python tools/blender/build_cast.py nico celestina  # some
    python tools/blender/build_cast.py nico --render   # + turnaround / face sheet PNGs

Works with Blender's bundled Python (`blender -b --python tools/blender/build_cast.py -- nico`)
or the `bpy` module from PyPI. Output: public/assets/characters/<id>.glb and,
with --render, docs/images/cast/<id>_*.png.
"""

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from cast import kit  # noqa: E402
from cast.designs import DESIGNS  # noqa: E402
from cast.cast2 import DESIGNS2  # noqa: E402
from cast.cast3 import DESIGNS3  # noqa: E402
from cast.cast4 import DESIGNS4  # noqa: E402
from cast.cast5 import DESIGNS5  # noqa: E402

DESIGNS = {**DESIGNS, **DESIGNS2, **DESIGNS3, **DESIGNS4, **DESIGNS5}

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))


def pose_at(rig_obj, action_name, frame):
    import bpy

    rig_obj.animation_data.action = bpy.data.actions[action_name]
    try:
        slots = rig_obj.animation_data.action.slots
        if len(slots):
            rig_obj.animation_data.action_slot = slots[0]
    except AttributeError:
        pass
    bpy.context.scene.frame_set(frame)


def show_props(cb, play):
    for m in cb.meshes:
        if m.name.startswith("Prop_"):
            vis = ("Play" in m.name) == play if ("Play" in m.name or "Back" in m.name or "Rest" in m.name) else True
            m.hide_render = not vis


def zero_keys(cb):
    import bpy

    for o in cb.morph:
        for kb in o.data.shape_keys.key_blocks[1:]:
            kb.value = 0.0
        o.active_shape_key_index = 0
    bpy.context.view_layer.update()


def render_sheet(cid, cb):
    import bpy
    from PIL import Image
    from cast import render

    out = os.path.join(ROOT, "docs", "images", "cast")
    os.makedirs(out, exist_ok=True)
    tmp = os.path.join(kit.BUILD, "render")
    os.makedirs(tmp, exist_ok=True)
    b = cb.b
    render.stage(b.height)
    shots = []
    zero_keys(cb)
    show_props(cb, False)
    pose_at(cb.rig_obj, "Idle", 0)
    for yaw in (-30, 25, 90, 180):
        p = os.path.join(tmp, f"{cid}_idle_{yaw}.png")
        render.shoot(p, (0, 0, b.height * 0.5), b.height * 2.3, yaw, b.height * 0.62, res=(420, 700), lens=50)
        shots.append(p)
    show_props(cb, True)
    pose_at(cb.rig_obj, "Play", 12)
    p = os.path.join(tmp, f"{cid}_play.png")
    render.shoot(p, (0, 0, b.height * 0.55), b.height * 2.0, -20, b.height * 0.7, res=(420, 700), lens=50)
    shots.append(p)
    ims = [Image.open(s) for s in shots]
    sheet = Image.new("RGB", (sum(i.width for i in ims), ims[0].height))
    x = 0
    for i in ims:
        sheet.paste(i, (x, 0))
        x += i.width
    sheet.save(os.path.join(out, f"{cid}_turnaround.jpg"), quality=88)
    # face sheet: neutral / talk / smile / sad / surprised
    show_props(cb, False)
    pose_at(cb.rig_obj, "Idle", 0)
    faces = []
    for name, keys in (("neutral", {}), ("talk", dict(mouth_open=0.6, brow_up=0.4)), ("smile", dict(mouth_smile=1.0, squint=0.5)), ("sad", dict(mouth_frown=0.8, brow_sad=1.0)), ("surprised", dict(mouth_O=0.8, wide=1.0, brow_up=1.0))):
        for o in cb.morph:
            for kb in o.data.shape_keys.key_blocks[1:]:
                kb.value = keys.get(kb.name, 0.0)
        bpy.context.view_layer.update()
        head = cb.rig_obj.pose.bones["head"]
        hc = cb.rig_obj.matrix_world @ head.head
        hc = hc.copy()
        hc.z += b.head * 0.45
        p = os.path.join(tmp, f"{cid}_face_{name}.png")
        render.portrait(p, hc, b.head, yaw=18, res=(360, 360))
        faces.append(p)
    ims = [Image.open(s) for s in faces]
    sheet = Image.new("RGB", (sum(i.width for i in ims), ims[0].height))
    x = 0
    for i in ims:
        sheet.paste(i, (x, 0))
        x += i.width
    sheet.save(os.path.join(out, f"{cid}_faces.jpg"), quality=88)
    for o in cb.morph:
        for kb in o.data.shape_keys.key_blocks[1:]:
            kb.value = 0.0


def main(argv):
    args = [a for a in argv if not a.startswith("--")]
    ids = args or list(DESIGNS)
    do_render = "--render" in argv
    for cid in ids:
        t0 = time.time()
        kit.reset()
        cb, clips = DESIGNS[cid]()
        cb.assemble(clips)
        path = cb.export()
        tris = sum(sum(len(p.vertices) - 2 for p in m.data.polygons) for m in cb.meshes)
        print(f"{cid}: {os.path.getsize(path) / 1e6:.2f} MB, {tris} tris, {time.time() - t0:.1f}s")
        if do_render:
            render_sheet(cid, cb)


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    main(argv)
