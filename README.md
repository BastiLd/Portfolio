# Portfolio

Interaktive Portfolio-Seite: eine Klemmbaustein-Figur springt in ein Loch und fällt durch fünf Stilwelten.

## Stand: Akt 1 (Sprung und steuerbarer Fall)
- Figur komplett prozedural in Blender gebaut (`blender/build_figure.py`), Texturen Pixel für Pixel selbst gezeichnet (`blender/textures.py`).
- Lauf- und Sprunganimation in Blender (`blender/scene_jump.py`), exportiert nach `public/models/figure.glb`.
- Szene im Browser mit Next.js + React Three Fiber (`components/Experience.tsx`): Titel mit Start-Klick, Kranfahrt, Lauf, Sprung, steuerbarer Fall (Maus, Finger, WASD) durch Trümmer unfertiger Ideen und drei Platzhalter-Projekte, die in Steine zerfallen (`components/FallWorld.tsx`, Mosaike in `lib/bricks.ts`).
- Musik und Geräusche komplett selbst komponiert und prozedural erzeugt mit Web Audio (`lib/audio.ts`), keine Samples.
- Gesichtsausdrücke: `head.png`, `head_surprised.png`, `head_happy.png` im Skin-Ordner.

## Akt 2: Aquarell
Am Ende des Falls breitet sich nasses Papier über Akt 1 aus, und Tinto, der Malgeist dieser Welt, fliegt durch vier Stimmungen: neugierig, nachdenklich, voller Energie, ruhig. Am Schluss kann man die Welt selbst umfärben.
- `lib/aquarell/base.ts`: Stimmungen (Paletten und Pinselwerte), Rauschen, Papier, Material.
- `lib/aquarell/shaders.ts`: eigene Aquarell-Shader (Pigmentsaum, Verlaufen, Körnung, Tropfnasen, Papierrand).
- `lib/aquarell/tinto.ts`: Figur mit Gesicht, Schal und Farbspur. `lib/aquarell/world.ts`: Landschaft, Regie, Kamera, Ausgabe.
- `lib/aquarell/music.ts`: Musik und Geräusche, komplett selbst erzeugt.
- Texte stehen in `components/WatercolorAct.tsx`.

Direkt ansehen: `?akt=2`. Prüfmodus: `?akt=2&shot=44` friert bei Sekunde 44 ein, `__akt2(26)` in der Konsole springt zu Sekunde 26.

## Figur neu bauen
Braucht Python 3.13 mit `pip install bpy pillow`:

```bash
npm run figure
```

Vorschau-Renders: `python3 blender/render_turnaround.py renders/neu` und
`python3 blender/render_anim_sheet.py renders/anim side 0 14 56 72 80`.

## Skin tauschen
Jeder Ordner unter `public/skins/<name>/` mit `head*.png`, `torso.png`, `sleeve.png`, `pants.png`, `shoe.png`, `hair.png` ist ein Skin.
`<Figure skin="<name>" />` lädt ihn. Layout: siehe Kommentare in `blender/textures.py`.

## Entwickeln
```bash
npm install
npm run dev
```
Mit `?shot=12` in der URL springt die Szene ohne Ton zu Sekunde 12 nach dem Start und friert dort ein (zum Prüfen einzelner Momente).

Deploy: GitHub Actions baut bei jedem Push auf `main` einen statischen Export und veröffentlicht ihn auf GitHub Pages.
