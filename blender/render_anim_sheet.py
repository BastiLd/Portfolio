"""Kontaktbogen ausgewaehlter Frames. Aufruf: python3 render_anim_sheet.py <out> <cam:side|top> frames..."""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import bpy
import build_figure as bf
import scene_jump as sj
from PIL import Image, ImageDraw

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
cam = sys.argv[2]
frames = [int(x) for x in sys.argv[3:]]
parts, plate = sj.build_scene()
bf.setup_studio(420, 16)
# Studio-Boden entfernen, Platte ist Boden
for ob in list(bpy.data.objects):
    if ob.name.startswith("Plane"):
        bpy.data.objects.remove(ob)
cams = {"side": ((170, -10, 80), (0, 25, 0)), "top": ((60, -70, 150), (0, 5, -10)),
        "front": ((0, -120, 60), (0, 30, 15))}
loc, tgt = cams[cam]
bpy.context.scene.camera = bf.camera(loc, tgt, 50)
ims = []
for f in frames:
    bpy.context.scene.frame_set(f)
    fp = out / f"{cam}_{f:03d}.png"
    bpy.context.scene.render.filepath = str(fp)
    bpy.ops.render.render(write_still=True)
    im = Image.open(fp).convert("RGB"); ImageDraw.Draw(im).text((8, 8), f"F{f}", fill=(255, 255, 0))
    ims.append(im)
w, h = ims[0].size; cols = 4
sheet = Image.new("RGB", (w * cols, h * ((len(ims) + cols - 1) // cols)))
for i, im in enumerate(ims):
    sheet.paste(im, ((i % cols) * w, (i // cols) * h))
sheet.save(out / f"sheet_{cam}.png"); print("ok")
