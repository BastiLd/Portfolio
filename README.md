# Portfolio

Interaktive Portfolio-Seite: eine Klemmbaustein-Figur springt in ein Loch und fällt durch fünf Stilwelten.

## Stand: Akt 1, Anfang
- Figur komplett prozedural in Blender gebaut (`blender/build_figure.py`), Texturen Pixel für Pixel selbst gezeichnet (`blender/textures.py`).
- Lauf- und Sprunganimation in Blender (`blender/scene_jump.py`), exportiert nach `public/models/figure.glb`.
- Szene im Browser mit Next.js + React Three Fiber (`components/`).

## Figur neu bauen
Braucht Python 3.13 mit `pip install bpy pillow`:

```bash
npm run figure
```

Vorschau-Renders: `python3 blender/render_turnaround.py renders/neu` und
`python3 blender/render_anim_sheet.py renders/anim side 0 14 56 72 80`.

## Skin tauschen
Jeder Ordner unter `public/skins/<name>/` mit `head.png`, `torso.png`, `sleeve.png`, `pants.png`, `shoe.png` ist ein Skin.
`<Figure skin="<name>" />` lädt ihn. Layout: siehe Kommentare in `blender/textures.py`.

## Entwickeln
```bash
npm install
npm run dev
```
Mit `?t=3.2` in der URL friert die Szene auf diesem Zeitpunkt ein (zum Prüfen einzelner Momente).

Deploy: GitHub Actions baut bei jedem Push auf `main` einen statischen Export und veröffentlicht ihn auf GitHub Pages.
