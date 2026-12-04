"""Cycles preview renders: turnarounds and face close-ups for the quality gate."""

from __future__ import annotations

import math

import bpy
from mathutils import Vector

from .kit import lin, link

D = math.radians


def _light(name, kind, loc, energy, color, size=1.0, target=(0, 0, 0.9)):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = lin(color)[:3]
    if kind == "AREA":
        ld.size = size
    o = link(bpy.data.objects.new(name, ld))
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return o


def stage(height=1.4, bg="#1A1838"):
    """Festival-night key (warm candle) / fill (violet sky) / rim (marigold)."""
    scene = bpy.context.scene
    for o in list(scene.objects):
        if o.type in ("LIGHT", "CAMERA") or o.name.startswith("_floor"):
            bpy.data.objects.remove(o)
    h = height
    _light("Key", "AREA", (-1.6 * h, -2.0 * h, 1.9 * h), 260 * h * h, "#FFC98A", 1.2 * h, (0, 0, 0.6 * h))
    _light("Fill", "AREA", (2.2 * h, -1.6 * h, 1.0 * h), 90 * h * h, "#8C86E8", 2.0 * h, (0, 0, 0.6 * h))
    _light("Rim", "AREA", (0.6 * h, 2.2 * h, 1.8 * h), 260 * h * h, "#FF9A3C", 0.8 * h, (0, 0, 0.8 * h))
    world = bpy.data.worlds.new("W")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = lin(bg)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.5
    scene.world = world
    bpy.ops.mesh.primitive_plane_add(size=20 * h, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.name = "_floor"
    m = bpy.data.materials.new("_floor")
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = lin("#3B2A44")
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    fl.data.materials.append(m)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 20
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"


def shoot(path, target, dist, yaw_deg, height, res=(720, 720), lens=60, pitch_target=None):
    scene = bpy.context.scene
    cam_d = bpy.data.cameras.new("Cam")
    cam_d.lens = lens
    cam = link(bpy.data.objects.new("Cam", cam_d))
    y = D(yaw_deg)
    t = Vector(target)
    cam.location = t + Vector((math.sin(y) * dist, -math.cos(y) * dist, height - t.z))
    d = (Vector(pitch_target) if pitch_target else t) - cam.location
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)


def turnaround(path_prefix, height, yaws=(0, 35, 90, 180), res=(560, 900)):
    out = []
    for y in yaws:
        p = f"{path_prefix}_{y:03d}.png"
        shoot(p, (0, 0, height * 0.52), height * 2.4, y, height * 0.62, res=res, lens=50)
        out.append(p)
    return out


def portrait(path, head_centre, head_h, yaw=20, res=(640, 640)):
    hc = Vector(head_centre)
    shoot(path, hc, head_h * 3.2, yaw, hc.z + head_h * 0.1, res=res, lens=70)
    return path
