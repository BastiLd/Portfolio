"""Akt-1-Anfang: Bauplatte mit Loch, Figur laeuft hin und springt hinein.
Gemeinsamer Aufbau fuer Vorschau-Renders und GLB-Export."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

import build_figure as bf  # noqa: E402

FPS = 24
PITCH = 8.0
HOLE_R = 34.0
PLATE_H = 3.2
WALK_START_Y = 72.0
EDGE_Y = HOLE_R + 4.0
F_WALK_END = 56     # Ankunft an der Kante
F_CROUCH = 66       # Ausholen
F_TAKEOFF = 72
F_APEX = 82
F_END = 132


def make_plate(size=24):
    """Gruene Bauplatte (size x size Noppen) mit rundem Loch in der Mitte."""
    half = size * PITCH / 2
    bm = bmesh.new()
    # Platte als Ring-Raster: Quadrate ausserhalb des Lochs, Lochrand als Kreis
    bmesh.ops.create_grid(bm, x_segments=size * 4, y_segments=size * 4, size=half)
    for f in list(bm.faces):
        c = f.calc_center_median()
        if c.length < HOLE_R:
            bm.faces.remove(f)
    for v in list(bm.verts):
        if not v.link_faces:
            bm.verts.remove(v)
    # Rand-Vertices auf den Kreis ziehen
    for v in bm.verts:
        if v.is_boundary and v.co.length < HOLE_R + PITCH:
            v.co.xy = v.co.xy.normalized() * HOLE_R
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    nv = [e for e in ret["geom"] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, 0, -PLATE_H))
    bmesh.ops.reverse_faces(bm, faces=[f for f in bm.faces if f.normal.z > 0.5 and all(v in nv for v in f.verts)])
    # Noppen
    n = 0
    for i in range(size):
        for j in range(size):
            x = -half + PITCH * (i + 0.5)
            y = -half + PITCH * (j + 0.5)
            if math.hypot(x, y) < HOLE_R + 2.6:
                continue
            bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=2.4, radius2=2.4, depth=1.7,
                                  matrix=Matrix.Translation((x, y, 0.85)))
            n += 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new("plate")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("plate", me)
    bpy.context.scene.collection.objects.link(ob)
    m = bf.plastic("M_plate", None, (0.08, 0.32, 0.08), 0.35)
    me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = False
    b = ob.modifiers.new("bevel", "BEVEL")
    b.width = 0.25
    b.segments = 2
    b.limit_method = "ANGLE"
    # Schacht unter dem Loch: dunkler Zylinder ohne Deckel
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=48, radius1=HOLE_R, radius2=HOLE_R, depth=400,
                          matrix=Matrix.Translation((0, 0, -PLATE_H - 200)))
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    me2 = bpy.data.meshes.new("shaft")
    bm.to_mesh(me2)
    bm.free()
    sh = bpy.data.objects.new("shaft", me2)
    bpy.context.scene.collection.objects.link(sh)
    ms = bpy.data.materials.new("M_shaft")
    ms.use_nodes = True
    ms.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.02, 0.02, 0.03, 1)
    ms.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    me2.materials.append(ms)
    return ob, n


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def pose_at(f):
    """Gibt (root_pos, root_rot, legL, legR, armL, armR, head_rot, handL, handR) fuer Frame f zurueck."""
    # --- Laufen
    if f <= F_WALK_END:
        t = f / F_WALK_END
        # sanft anfahren, an der Kante abbremsen
        s = t if t < 0.85 else 0.85 + (1 - (1 - (t - 0.85) / 0.15) ** 2) * 0.15
        y = lerp(WALK_START_Y, EDGE_Y, s)
        phase = (f / 14.0) * 2 * math.pi        # ca. 1.7 Schritte pro Sekunde
        damp = 1.0 if t < 0.85 else max(0.0, 1 - (t - 0.85) / 0.15)
        sw = math.sin(phase) * damp
        legL, legR = math.radians(32) * sw, -math.radians(32) * sw
        armL, armR = -math.radians(28) * sw, math.radians(28) * sw
        bob = abs(math.cos(phase)) * 0.7 * damp
        sway = math.radians(4) * math.sin(phase) * damp   # Watschelgang
        return dict(pos=(0, y, bob), rot=(0, sway, 0), legL=legL, legR=legR, armL=armL, armR=armR,
                    head=(0, 0, math.radians(-6) * sw), lean=0)
    # --- Ausholen: Blick ins Loch, Arme nach hinten, leicht nach vorn gebeugt
    if f <= F_TAKEOFF:
        t = ease((f - F_WALK_END) / (F_TAKEOFF - F_WALK_END))
        k = ease((f - F_WALK_END) / (F_CROUCH - F_WALK_END))
        back = math.radians(55) * k
        up = 0
        if f > F_CROUCH:
            u = ease((f - F_CROUCH) / (F_TAKEOFF - F_CROUCH))
            back = lerp(math.radians(55), math.radians(-170), u)
            up = u * 1.5
        return dict(pos=(0, EDGE_Y - 1.0 * t, up), rot=(math.radians(10) * k, 0, 0), legL=math.radians(-12) * k,
                    legR=math.radians(-12) * k, armL=back, armR=back, head=(math.radians(18) * k, 0, 0), lean=0)
    # --- Flug: Bogen nach vorne-oben, dann in den Schacht
    t = (f - F_TAKEOFF) / FPS
    vy, vz, g = -66.0, 85.0, 420.0
    y = EDGE_Y - 1.0 + vy * t
    z = 1.5 + vz * t - 0.5 * g * t * t
    # nicht seitlich durch die Lochwand: ab Lochrand Richtung Mitte einfangen
    y = max(y, 3.0)
    tilt = math.radians(10) + min(math.radians(170), t * math.radians(330))   # Kopfsprung: senkrecht ins Loch
    flail = math.sin(t * 18) * math.radians(6)
    return dict(pos=(0, y, z), rot=(tilt, 0, math.sin(t * 5) * 0.15), legL=math.radians(8) + flail,
                legR=math.radians(-8) - flail, armL=math.radians(-172) + flail, armR=math.radians(-172) - flail,
                head=(math.radians(-15), 0, 0), lean=0)


def animate(parts):
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start = 0
    sc.frame_end = F_END
    root = parts["fig"]
    root.rotation_mode = "XYZ"
    base_arm = {k: parts[k].rotation_euler.copy() for k in ("arm_L", "arm_R")}
    for f in range(0, F_END + 1):
        p = pose_at(f)
        # Drehpunkt fuer Kippen auf Hueft-Hoehe: Wurzel liegt am Boden, daher Ausgleich
        tilt = p["rot"][0]
        pivot = Vector((0, 0, 12.0))
        off = pivot - Matrix.Rotation(tilt, 3, "X") @ pivot
        root.location = Vector(p["pos"]) + Vector((0, 0, PLATE_H - PLATE_H)) + off
        root.rotation_euler = p["rot"]
        root.keyframe_insert("location", frame=f)
        root.keyframe_insert("rotation_euler", frame=f)
        for k in ("leg_L", "leg_R"):
            parts[k].rotation_euler = (p["legL" if k == "leg_L" else "legR"], 0, 0)
            parts[k].keyframe_insert("rotation_euler", frame=f)
        for k in ("arm_L", "arm_R"):
            e = base_arm[k].copy()
            e.x = p["armL" if k == "arm_L" else "armR"]
            parts[k].rotation_euler = e
            parts[k].keyframe_insert("rotation_euler", frame=f)
        parts["head"].rotation_euler = p["head"]
        parts["head"].keyframe_insert("rotation_euler", frame=f)
    for ob in bpy.data.objects:
        if ob.animation_data and ob.animation_data.action:
            for fc in getattr(ob.animation_data.action, "fcurves", []):
                for kp in fc.keyframe_points:
                    kp.interpolation = "LINEAR"


def build_scene():
    bf.clear()
    parts = bf.build()
    plate, n = make_plate()
    animate(parts)
    return parts, plate
