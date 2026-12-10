"""Zeichnet alle Texturen der Figur selbst, Pixel fuer Pixel.

Skin-Layout (austauschbar): jede Textur ist ein kleines Pixel-Raster,
das per Nearest-Neighbour hochskaliert wird, damit die Pixel scharf bleiben.
Aufruf: python3 textures.py <ausgabeordner>
"""
import random
import sys
from pathlib import Path

from PIL import Image

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "textures")
OUT.mkdir(parents=True, exist_ok=True)
rng = random.Random(7)

# Palette der eigenen Figur ("Pixel-Bergmann", Steve-Look, eigene Zeichnung)
PAL = {
    "H": (92, 58, 34),     # Haar kastanienbraun
    "h": (74, 46, 27),     # Haar dunkel
    "S": (214, 160, 120),  # Haut
    "s": (190, 136, 98),   # Haut Schatten
    "N": (168, 112, 78),   # Nase
    "W": (246, 244, 238),  # Augenweiss
    "E": (66, 122, 76),    # Iris gruen
    "B": (104, 66, 40),    # Bart / Mund
    "M": (122, 70, 52),    # Mund
    "T": (40, 160, 168),   # Shirt tuerkis
    "t": (30, 130, 138),   # Shirt Schatten
    "P": (62, 64, 150),    # Hose blau
    "p": (50, 52, 124),    # Hose Schatten
    "G": (88, 88, 96),     # Schuh
    "g": (70, 70, 78),
    "k": (58, 28, 26),     # Mundinneres
    "R": (118, 76, 46),    # Haar hell (Strähnen)
}


def jitter(c, amt=6):
    d = rng.randint(-amt, amt)
    return tuple(max(0, min(255, v + d)) for v in c)


def grid_to_img(rows, scale, amt=6):
    h, w = len(rows), len(rows[0])
    im = Image.new("RGB", (w, h))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            im.putpixel((x, y), jitter(PAL[ch], amt))
    return im.resize((w * scale, h * scale), Image.NEAREST)


# --- Kopf: 32x16. Zeilen 0-7 = Rundum-Band (Gesicht vorne mittig),
# Zeilen 8-15 Spalten 0-7 = Oberseite (Haar).
face = [
    "HHHHHHHH",
    "HHhHHHhH",
    "HSSSSSSH",
    "SSSSSSSS",
    "SWESSEWS",
    "SSSNNSSS",
    "SSBMMBSS",
    "SSBBBBSS",
]
side_l = [  # linke Kopfseite (vom Betrachter rechts)
    "HHHHHHHH",
    "HHHHHHHH",
    "HHHHHSSS",
    "HHHHSSSS",
    "HHHSSSSs",
    "HHHSSSSs",
    "HHHSSSsB",
    "HHHSSSsB",
]
side_r = [r[::-1] for r in side_l]
back = [
    "HHHHHHHH",
    "HHHhHHHH",
    "HHHHHHhH",
    "HhHHHHHH",
    "HHHHHhHH",
    "HHhHHHHH",
    "HHHHHHHH",
    "hHHHHHHh",
]
# Band: u=0 ist hinten-Mitte -> [halbe Rueckseite | rechte Seite | Gesicht | linke Seite | halbe Rueckseite]
band = []
for y in range(8):
    band.append(back[y][4:] + side_r[y] + face[y] + side_l[y] + back[y][:4])
top = ["HHHhHHHH", "HhHHHHHH", "HHHHHhHH", "HHHHHHHH",
       "HHhHHHHH", "HHHHHHhH", "HHHHHHHH", "HhHHHHHH"]
head_rows = band + [t + "H" * 24 for t in top]
grid_to_img(head_rows, 32).save(OUT / "head.png")

# Gesichtsausdruecke: nur das Gesicht (8x8 vorne) wird ausgetauscht
EXPR = {
    "surprised": ["HHHHHHHH", "HHhHHHhH", "HSSSSSSH", "SWWSSWWS", "SWESSEWS", "SSSNNSSS", "SSBkkBSS", "SSBkkBSS"],
    "happy":     ["HHHHHHHH", "HHhHHHhH", "HSSSSSSH", "SSSSSSSS", "SWESSEWS", "SSSNNSSS", "SBkWWkBS", "SSBkkBSS"],
}
for name, f in EXPR.items():
    rows = [back[y][4:] + side_r[y] + f[y] + side_l[y] + back[y][:4] for y in range(8)]
    rows += [t + "H" * 24 for t in top]
    grid_to_img(rows, 32).save(OUT / f"head_{name}.png")

# Haarfarbe pro Voxel: 8x8 Palette, jeder Haar-Wuerfel nimmt ein Pixel daraus
hair = ["".join(rng.choice("HHHHHhhhR") for _ in range(8)) for _ in range(8)]
grid_to_img(hair, 32, 4).save(OUT / "hair.png")

# --- Torso: 16x16 Vorder- und Rueckseite nebeneinander (32x16).
front = []
for y in range(16):
    row = ""
    for x in range(16):
        ch = "T"
        if y < 2 and 6 <= x <= 9:
            ch = "S"          # Ausschnitt
        elif y == 2 and 7 <= x <= 8:
            ch = "S"
        elif y >= 14:
            ch = "t"          # Saum
        elif x in (0, 15) or (x in (4, 11) and 5 <= y <= 12 and rng.random() < 0.6):
            ch = "t"
        elif rng.random() < 0.08:
            ch = "t"
        row += ch
    front.append(row)
backt = []
for y in range(16):
    backt.append("".join("t" if (y >= 14 or rng.random() < 0.08) else "T" for _ in range(16)))
torso_rows = [front[y] + backt[y] for y in range(16)]
grid_to_img(torso_rows, 32).save(OUT / "torso.png")

# --- Aermel / Haut / Hose / Schuh: kleine kachelbare Pixelflaechen
def tile(main, dark, p=0.12, n=8):
    return ["".join(dark if rng.random() < p else main for _ in range(n)) for _ in range(n)]

grid_to_img(tile("T", "t"), 32).save(OUT / "sleeve.png")
grid_to_img(tile("S", "s", 0.06), 32).save(OUT / "skin.png")
pants = tile("P", "p", 0.1)
grid_to_img(pants, 32).save(OUT / "pants.png")
grid_to_img(tile("G", "g", 0.2), 32).save(OUT / "shoe.png")

# --- Blinzeln: Kopie des neutralen Gesichts, Augen geschlossen (Lidfalte in dunklerer Haut).
# Aus head.png abgeleitet, damit das Pixelrauschen identisch bleibt und nichts flackert.
blink = Image.open(OUT / "head.png").copy()
for fx in (1, 2, 5, 6):
    x0, y0 = (12 + fx) * 32, 4 * 32
    blink.paste(PAL["S"], (x0, y0, x0 + 32, y0 + 32))
    blink.paste(PAL["s"], (x0, y0 + 18, x0 + 32, y0 + 26))  # Lidstrich
blink.save(OUT / "head_blink.png")
print("ok", sorted(p.name for p in OUT.iterdir()))
