"""Rendert Vorder-, Seiten-, 3/4- und Rueckansicht + Gesicht-Nahaufnahme.
Aufruf: python3 render_turnaround.py <out_dir> [samples]"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import bpy  # noqa: E402
import build_figure as bf  # noqa: E402
from PIL import Image  # noqa: E402

out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
samples = int(sys.argv[2]) if len(sys.argv) > 2 else 48
bf.clear()
parts = bf.build()
bf.setup_studio(560, samples)
views = {
    "front": ((0, -140, 22), (0, 0, 20), 85),
    "three_quarter": ((-95, -100, 45), (0, 0, 20), 85),
    "side": ((140, 0, 22), (0, 0, 20), 85),
    "back": ((40, 135, 40), (0, 0, 20), 85),
    "face": ((-12, -60, 36), (0, 0, 32), 85),
    "hand": ((-40, -38, 22), (8, -4, 15), 85),
}
files = []
for name, (loc, tgt, lens) in views.items():
    cam = bf.camera(loc, tgt, lens, name)
    bpy.context.scene.camera = cam
    f = out / f"{name}.png"
    bpy.context.scene.render.filepath = str(f)
    bpy.ops.render.render(write_still=True)
    files.append(f)
ims = [Image.open(f) for f in files]
w, h = ims[0].size
sheet = Image.new("RGB", (w * 3, h * 2))
for i, im in enumerate(ims):
    sheet.paste(im, ((i % 3) * w, (i // 3) * h))
sheet.save(out / "sheet.png")
print("sheet", out / "sheet.png")
