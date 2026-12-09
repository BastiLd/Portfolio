"""Exportiert Figur + Animation als GLB. Aufruf: python3 export_glb.py <ziel.glb>"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy
import scene_jump as sj

parts, plate = sj.build_scene()
for n in ("plate", "shaft"):
    bpy.data.objects.remove(bpy.data.objects[n])
bpy.ops.export_scene.gltf(filepath=sys.argv[1], export_format="GLB", export_apply=True,
                          export_animation_mode="SCENE", export_force_sampling=True,
                          export_frame_range=True, export_optimize_animation_size=True)
print("exported", sys.argv[1])
