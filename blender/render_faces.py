"""Nahaufnahme aller Gesichtsausdruecke nebeneinander. Aufruf: python3 render_faces.py <out.png>"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy
import build_figure as bf
from PIL import Image

bf.clear(); bf.build(); bf.setup_studio(420, 24)
bpy.context.scene.camera = bf.camera((-14, -62, 36), (0, 0, 33), 85)
ims = []
for name in ["head.png", "head_surprised.png", "head_happy.png"]:
    bpy.data.images["head.png"].filepath = str(bf.TEX / name)
    bpy.data.images["head.png"].reload()
    f = f"/tmp/face_{name}"
    bpy.context.scene.render.filepath = f
    bpy.ops.render.render(write_still=True)
    ims.append(Image.open(f))
s = Image.new("RGB", (420 * 3, 420))
for i, im in enumerate(ims): s.paste(im, (i * 420, 0))
s.save(sys.argv[1]); print("ok")
