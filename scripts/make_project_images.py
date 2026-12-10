"""Baut aus echten Screenshots die Bildschirm-Texturen fuer den Fall:
Browserfenster (Website) und Handy (App), alles selbst gezeichnet.
Aufruf: python3 scripts/make_project_images.py
Quellen: assets-src/*.png (Screenshots, selbst aus den Repos gebaut und aufgenommen)
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets-src"
OUT = ROOT / "public" / "projects"
OUT.mkdir(parents=True, exist_ok=True)
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def rounded(im, r):
    m = Image.new("L", im.size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, im.size[0] - 1, im.size[1] - 1), r, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), m)
    return out


def browser(src, url, out, width=1280):
    shot = Image.open(src).convert("RGB")
    shot = shot.resize((width, int(shot.height * width / shot.width)))
    bar = 56
    W, H = width + 24, shot.height + bar + 12
    im = Image.new("RGB", (W, H), (32, 34, 40))
    d = ImageDraw.Draw(im)
    for i, c in enumerate([(237, 106, 94), (245, 191, 79), (98, 197, 84)]):
        d.ellipse((24 + i * 26, 20, 40 + i * 26, 36), fill=c)
    d.rounded_rectangle((120, 14, W - 120, 42), 14, fill=(52, 55, 63))
    d.text((140, 18), url, fill=(200, 204, 212), font=ImageFont.truetype(FONT, 17))
    im.paste(shot, (12, bar))
    rounded(im, 22).convert("RGB").save(out, quality=88)
    print(out, im.size)


def phone(src, out, width=780):
    shot = Image.open(src).convert("RGB")
    shot = shot.resize((width, int(shot.height * width / shot.width)))
    pad = 34
    W, H = width + pad * 2, shot.height + pad * 2
    im = Image.new("RGB", (W, H), (18, 18, 22))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((4, 4, W - 5, H - 5), 90, outline=(70, 72, 80), width=6)
    scr = rounded(shot, 64)
    im.paste(scr, (pad, pad), scr)
    d.rounded_rectangle((W // 2 - 90, pad + 14, W // 2 + 90, pad + 50), 18, fill=(8, 8, 10))  # Kamera-Insel
    rounded(im, 100).convert("RGB").save(out, quality=88)
    print(out, im.size)


browser(SRC / "aktenzeichen.png", "bastild.github.io/MurderMystery", OUT / "aktenzeichen.jpg")
phone(SRC / "vetnow.png", OUT / "vetnow.jpg")
