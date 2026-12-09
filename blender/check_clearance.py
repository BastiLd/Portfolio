"""Prueft pro Frame, ob ein Teil der Figur unter der Plattenoberkante ausserhalb des Lochradius liegt.
Aufruf: python3 check_clearance.py"""
import math, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy
import scene_jump as sj

parts, plate = sj.build_scene()
for n in ("plate", "shaft"):
    bpy.data.objects.remove(bpy.data.objects[n])
sc = bpy.context.scene
dg = bpy.context.evaluated_depsgraph_get()
meshes = [o for o in bpy.data.objects if o.type == "MESH" and not o.name.startswith("Plane")]
worst = []
for f in range(sj.F_TAKEOFF, sj.F_END + 1):
    sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    mx = 0.0; who = ""
    for o in meshes:
        ev = o.evaluated_get(dg)
        mw = ev.matrix_world
        for v in ev.data.vertices:
            w = mw @ v.co
            if w.z < 0.0:  # unterhalb der Plattenoberkante
                r = math.hypot(w.x, w.y)
                if r > mx: mx, who = r, o.name
    worst.append((f, mx, who))
bad = [w for w in worst if w[1] > sj.HOLE_R - 0.5]
print("HOLE_R", sj.HOLE_R, "max r", round(max(w[1] for w in worst), 1))
for f, r, who in bad[:40]:
    print("frame", f, "r", round(r, 1), who)
print("bad frames:", len(bad))
