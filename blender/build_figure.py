"""Baut die Klemmbaustein-Figur komplett prozedural in Blender (bpy).

Masse in mm (1 Blender-Einheit = 1 mm), Figur schaut nach -Y.
Teile mit eigenem Drehpunkt: head, torso, arm_L/R, hand_L/R, hips, leg_L/R.
Wird von render_*.py und export.py importiert.
"""
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

TEX = Path(__file__).resolve().parent.parent / "public" / "skins" / "pixel-miner"


# ---------------------------------------------------------------- Materialien
def plastic(name, tex=None, color=(0.8, 0.8, 0.8), rough=0.28):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Coat Weight"].default_value = 0.25
    bsdf.inputs["Coat Roughness"].default_value = 0.12
    bsdf.inputs["Subsurface Weight"].default_value = 0.04
    bsdf.inputs["Subsurface Radius"].default_value = (0.6, 0.6, 0.6)
    if tex:
        img = bpy.data.images.load(str(TEX / tex), check_existing=True)
        tn = nt.nodes.new("ShaderNodeTexImage")
        tn.image = img
        tn.interpolation = "Closest"
        nt.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (*color, 1)
    return m


def materials():
    return {
        "head": plastic("M_head", "head.png"),
        "torso": plastic("M_torso", "torso.png"),
        "sleeve": plastic("M_sleeve", "sleeve.png"),
        "skin": plastic("M_skin", None, (0.66, 0.36, 0.2)),
        "pants": plastic("M_pants", "pants.png"),
        "shoe": plastic("M_shoe", "shoe.png"),
        "hair": plastic("M_hair", "hair.png", rough=0.4),
    }


# ---------------------------------------------------------------- Helfer
def new_obj(name, bm, mats, parent=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for m in mats:
        me.materials.append(m)
    if parent:
        ob.parent = parent
    for p in me.polygons:
        p.use_smooth = True
    return ob


def add_bevel(ob, width=0.35, segs=3, angle=40):
    b = ob.modifiers.new("bevel", "BEVEL")
    b.width = width
    b.segments = segs
    b.limit_method = "ANGLE"
    b.angle_limit = math.radians(angle)
    b.harden_normals = True
    ob.modifiers.new("wn", "WEIGHTED_NORMAL").keep_sharp = True
    return ob


def box_uv(bm, uvl, fn):
    """Kastenprojektion; fn(face, vert_co, axis) -> (u,v)."""
    for f in bm.faces:
        n = f.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for loop in f.loops:
            loop[uvl].uv = fn(f, loop.vert.co, ax)


def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 2
    e.location = loc
    bpy.context.scene.collection.objects.link(e)
    if parent:
        e.parent = parent
    return e


# ---------------------------------------------------------------- Teile
def make_torso(M, root):
    # Trapez: unten 15.6 breit, oben 12.0, Hoehe 12.4, Tiefe 7.8
    bm = bmesh.new()
    zb, zt, d = 0.0, 12.4, 3.9
    wb, wt = 7.8, 6.0
    vs = [bm.verts.new(v) for v in [
        (-wb, -d, zb), (wb, -d, zb), (wb, d, zb), (-wb, d, zb),
        (-wt, -d, zt), (wt, -d, zt), (wt, d, zt), (-wt, d, zt)]]
    for idx in [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0), (4, 5, 6, 7)]:
        bm.faces.new([vs[i] for i in idx])
    bm.normal_update()
    # Hals
    neck = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=2.6, radius2=2.6, depth=1.4,
                                 matrix=Matrix.Translation((0, 0, zt + 0.7)))
    uvl = bm.loops.layers.uv.new()

    def fn(f, co, ax):
        if ax == 1:  # vorne/hinten -> linke/rechte Haelfte der Textur
            u = (co.x + wb) / (2 * wb) * 0.5
            if f.normal.y > 0:
                u = 0.5 + (wb - co.x) / (2 * wb) * 0.5
            return (u, co.z / zt)
        if ax == 0:  # Seiten: Saumbereich ohne Ausschnitt
            return (0.52 + (co.y + d) / (2 * d) * 0.1, co.z / zt)
        return (0.75 + co.x / 40, 0.5 + co.y / 40)
    box_uv(bm, uvl, fn)
    ob = new_obj("torso", bm, [M["torso"]], root)
    ob.location = (0, 0, 15.2)
    return add_bevel(ob, 0.45)


def make_hips(M, root):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((15.6, 7.2, 3.2, 1)) @ Matrix.Translation((0, 0, 0)))
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 1.6))
    # Schritt-Steg vorne
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, -2.6, -0.6)) @ Matrix.Diagonal((2.0, 2.0, 2.6, 1)))
    uvl = bm.loops.layers.uv.new()
    box_uv(bm, uvl, lambda f, co, ax: ((co.x + co.y) / 16, co.z / 16) if ax != 2 else (co.x / 16, co.y / 16))
    ob = new_obj("hips", bm, [M["pants"]], root)
    ob.location = (0, 0, 12.0)
    return add_bevel(ob, 0.35)


def make_leg(M, side, root):
    """side = +1 links (Figur-links = +X), -1 rechts. Drehpunkt auf Hueftachse."""
    bm = bmesh.new()
    w = 7.4
    # Oberschenkel-Block, oben gerundet um Drehachse (Zylinder entlang X)
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, -6.4)) @ Matrix.Diagonal((w, 6.8, 8.6, 1)))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=28, radius1=3.4, radius2=3.4, depth=w - 0.4,
                          matrix=Matrix.Translation((0, 0, -2.2)) @ Matrix.Rotation(math.radians(90), 4, "Y"))
    n_body = len(bm.faces)
    # Fuss: ragt nach vorne
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, -1.0, -10.4)) @ Matrix.Diagonal((w, 8.8, 3.2, 1)))
    uvl = bm.loops.layers.uv.new()
    box_uv(bm, uvl, lambda f, co, ax: ((co.x + co.y) / 14, co.z / 14) if ax != 2 else (co.x / 14, co.y / 14))
    for f in bm.faces:
        f.material_index = 1 if f.calc_center_median().z < -8.9 else 0
    ob = new_obj(f"leg_{'L' if side > 0 else 'R'}", bm, [M["pants"], M["shoe"]], root)
    ob.location = (side * 3.9, 0, 12.0)
    ob.modifiers.new("weld", "WELD")
    return add_bevel(ob, 0.35)


def tube_along(bm, pts, radii, segs=20):
    """Rohr entlang Polylinie mit runden Kappen (fuer Arme)."""
    rings = []
    n = len(pts)
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        a = Vector((1, 0, 0)) if abs(t.x) < 0.9 else Vector((0, 1, 0))
        u = t.cross(a).normalized()
        v = t.cross(u).normalized()
        ring = [bm.verts.new(p + radii[i] * (math.cos(k / segs * 2 * math.pi) * u + math.sin(k / segs * 2 * math.pi) * v))
                for k in range(segs)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(segs):
            bm.faces.new([a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]])
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    return rings


def make_arm(M, side, parent):
    """Arm mit Ellbogenknick. Drehpunkt = Schulter."""
    bm = bmesh.new()
    s = side
    # Schluesselpunkte relativ zur Schulter (x nach aussen)
    P = [Vector(v) for v in [(-1.6 * s, 0, -1.3), (0.2 * s, 0, -1.0), (1.4 * s, 0, -1.8), (2.4 * s, 0, -4.4),
                             (2.6 * s, -0.3, -6.6), (2.4 * s, -1.6, -8.4), (2.0 * s, -3.4, -9.6), (1.7 * s, -4.9, -10.2)]]
    # glattere Kurve: Catmull-Rom-Unterteilung
    pts = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
        for k in range(4):
            t = k / 4
            pts.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    pts.append(P[-1])
    n = len(pts)
    prof = [2.3, 2.6, 2.6, 2.5, 2.35, 2.2, 2.05, 1.95, 1.9]
    radii = [prof[min(int(i / (n - 1) * 8), 8)] for i in range(n)]
    radii[0] = 2.0
    tube_along(bm, pts, radii)
    bm.normal_update()
    uvl = bm.loops.layers.uv.new()
    box_uv(bm, uvl, lambda f, co, ax: ((co.x + co.y) / 12, co.z / 12))
    # Aermel bis kurz nach dem Ellbogen, danach Haut
    for f in bm.faces:
        f.material_index = 0 if f.calc_center_median().z > -5.8 else 1
    ob = new_obj(f"arm_{'L' if s > 0 else 'R'}", bm, [M["sleeve"], M["skin"]], parent)
    ob.location = (s * 6.2, 0, 9.6)  # relativ zum Torso
    ob.rotation_euler = (0, s * math.radians(-6), 0)
    return ob, pts[-1], (pts[-1] - pts[-3]).normalized()


def make_hand(M, side, arm, wrist, direction):
    """C-foermige Greifhand: Ring mit Oeffnung nach vorne-oben."""
    bm = bmesh.new()
    segs, gap = 40, math.radians(70)
    r_out, r_in, h = 2.9, 1.65, 2.6
    rings = []
    for k in range(segs + 1):
        a = gap / 2 + (2 * math.pi - gap) * k / segs
        c, s_ = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((r * c, z, r * s_)) for r, z in
                      [(r_out, -h / 2), (r_out, h / 2), (r_in, h / 2), (r_in, -h / 2)]])
    for a, b in zip(rings, rings[1:]):
        for i in range(4):
            bm.faces.new([a[i], b[i], b[(i + 1) % 4], a[(i + 1) % 4]])
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    # Handgelenk-Zapfen (zeigt zum Arm, +Y lokal = zum Arm hin nach Rotation)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=18, radius1=1.7, radius2=1.7, depth=3.2,
                          matrix=Matrix.Translation((0, 0, 3.9)))
    bm.normal_update()
    uvl = bm.loops.layers.uv.new()
    box_uv(bm, uvl, lambda f, co, ax: ((co.x + co.y) / 10, co.z / 10))
    ob = new_obj(f"hand_{arm.name[-1]}", bm, [M["skin"]], arm)
    # lokale Z-Achse des Zapfens soll entgegen der Armrichtung zeigen
    rot = (-direction).to_track_quat("Z", "Y")
    ob.matrix_parent_inverse = Matrix.Identity(4)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = rot
    ob.location = wrist + direction * 3.6
    b = ob.modifiers.new("bevel", "BEVEL"); b.width = 0.3; b.segments = 3
    b.limit_method = "ANGLE"; b.angle_limit = math.radians(50)
    ob.modifiers.new("sm", "SUBSURF").levels = 1
    return ob


def make_head(M, parent):
    bm = bmesh.new()
    r, h, segs = 4.9, 8.6, 48
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r, depth=h,
                          matrix=Matrix.Translation((0, 0, h / 2 + 0.3)))
    n_head = len(bm.faces)
    uvl = bm.loops.layers.uv.new()
    for i, f in enumerate(bm.faces):
        top = f.normal.z > 0.5
        bottom = f.normal.z < -0.5
        side = not top and not bottom
        for loop in f.loops:
            co = loop.vert.co
            if side and i < n_head:
                ang = math.atan2(co.x, co.y)  # 0 = hinten (+Y), pi = vorne
                u = (ang / (2 * math.pi)) % 1.0
                # Naht hinten: Faces, die ueber die Naht gehen, korrigieren
                v = 0.5 + 0.5 * (co.z - 0.3) / h
                loop[uvl].uv = (u, v)
            elif top or i >= n_head:
                loop[uvl].uv = (0.125 + co.x / (2 * r) * 0.24, 0.25 + co.y / (2 * r) * 0.48)
            else:
                loop[uvl].uv = (0.5, 0.52)
        if side and i < n_head:
            us = [lp[uvl].uv.x for lp in f.loops]
            if max(us) - min(us) > 0.5:
                for lp in f.loops:
                    if lp[uvl].uv.x < 0.5:
                        lp[uvl].uv.x += 1.0
    ob = new_obj("head", bm, [M["head"]], parent)
    ob.location = (0, 0, 13.4)
    add_bevel(ob, 0.9, 4, 40)
    return ob


def make_hair(M, head):
    """Voxel-Haarteil im Pixel-Look: einzelne, leicht gefaste Wuerfel."""
    vs, top, r0 = 1.0, 8.9, 4.9
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    import random
    rnd = random.Random(3)
    n = 0
    rng = range(-7, 7)
    for i in rng:
        for j in rng:
            for k in range(0, 9):
                c = Vector(((i + 0.5) * vs, (j + 0.5) * vs, top + 0.35 - (k - 0.5) * vs))
                rr = math.hypot(c.x, c.y)
                if k == 0:                      # Deckel ueber dem Kopf
                    ok = rr <= r0 + 0.55
                else:                           # Schale um den Kopf
                    front = c.y < -2.2 and abs(c.x) < 3.6
                    side = c.y < -0.5 and not front
                    zmin = 6.4 if front else (5.6 if side else 3.4)
                    ok = r0 - 0.05 <= rr <= r0 + 0.95 and c.z >= zmin
                    if front and (k > 2 or (k == 2 and abs(c.x) < 1.2)):
                        ok = False              # Fransen: aussen zwei Reihen, Mitte eine
                if not ok:
                    continue
                g = bmesh.ops.create_cube(bm, size=vs * 0.96, matrix=Matrix.Translation(c))
                verts = g["verts"]
                edges = list({e for v in verts for e in v.link_edges})
                bmesh.ops.bevel(bm, geom=verts + edges, offset=0.1, segments=1, affect="EDGES")
                px = (rnd.randrange(8) + 0.5) / 8, (rnd.randrange(8) + 0.5) / 8
                n += 1
    for f in bm.faces:
        for lp in f.loops:
            lp[uvl].uv = (0.0, 0.0)
    # Farbe pro Wuerfel: verbundene Teile finden und UV auf einen Pixel setzen
    seen = set()
    for f in bm.faces:
        if f.index in seen:
            continue
    bm.faces.ensure_lookup_table()
    visited = set()
    for f in bm.faces:
        if f in visited:
            continue
        stack, island = [f], []
        while stack:
            x = stack.pop()
            if x in visited:
                continue
            visited.add(x)
            island.append(x)
            for e in x.edges:
                stack.extend(e.link_faces)
        px = ((rnd.randrange(8) + 0.5) / 8, (rnd.randrange(8) + 0.5) / 8)
        for x in island:
            for lp in x.loops:
                lp[uvl].uv = px
    ob = new_obj("hair", bm, [M["hair"]], head)
    for p in ob.data.polygons:
        p.use_smooth = False
    return ob


def build():
    """Erzeugt die Figur, gibt dict der Teile zurueck (root = 'fig')."""
    M = materials()
    root = empty("fig", (0, 0, 0))
    parts = {"fig": root}
    parts["hips"] = make_hips(M, root)
    parts["leg_L"] = make_leg(M, 1, root)
    parts["leg_R"] = make_leg(M, -1, root)
    parts["torso"] = make_torso(M, root)
    for s, key in [(1, "L"), (-1, "R")]:
        arm, wrist, d = make_arm(M, s, parts["torso"])
        parts[f"arm_{key}"] = arm
        parts[f"hand_{key}"] = make_hand(M, s, arm, wrist, d)
    parts["head"] = make_head(M, parts["torso"])
    parts["hair"] = make_hair(M, parts["head"])
    return parts


def setup_studio(res=720, samples=48):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x = res
    sc.render.resolution_y = res
    sc.view_settings.view_transform = "AgX"
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.82, 0.84, 0.88, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.35
    sc.world = w

    def area(name, loc, energy, size, color=(1, 1, 1)):
        l = bpy.data.lights.new(name, "AREA")
        l.energy = energy
        l.size = size
        l.color = color
        o = bpy.data.objects.new(name, l)
        o.location = loc
        o.rotation_euler = (Vector((0, 0, 20)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(o)
    area("key", (-60, -80, 90), 60000, 60, (1, 0.96, 0.9))
    area("fill", (80, -50, 40), 18000, 80, (0.9, 0.95, 1))
    area("rim", (20, 90, 70), 30000, 40)
    # Boden
    bpy.ops.mesh.primitive_plane_add(size=600)
    g = bpy.context.active_object
    gm = bpy.data.materials.new("ground")
    gm.use_nodes = True
    gm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.72, 0.74, 0.78, 1)
    gm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.6
    g.data.materials.append(gm)


def camera(loc, target=(0, 0, 20), lens=85, name="cam"):
    c = bpy.data.cameras.new(name)
    c.lens = lens
    c.clip_start = 1
    c.clip_end = 5000
    o = bpy.data.objects.new(name, c)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
