# Portfolio

Interaktive Portfolio-Seite: eine Klemmbaustein-Figur springt in ein Loch und fällt durch fünf Stilwelten.

## Stand: Akt 1 (Sprung und steuerbarer Fall)
- Figur komplett prozedural in Blender gebaut (`blender/build_figure.py`), Texturen Pixel für Pixel selbst gezeichnet (`blender/textures.py`).
- Lauf- und Sprunganimation in Blender (`blender/scene_jump.py`), exportiert nach `public/models/figure.glb`.
- Szene im Browser mit Next.js + React Three Fiber (`components/Experience.tsx`): Titel mit Start-Klick, Kranfahrt, Lauf, Sprung, steuerbarer Fall (Maus, Finger, WASD) durch Trümmer unfertiger Ideen und drei Platzhalter-Projekte, die in Steine zerfallen (`components/FallWorld.tsx`, Mosaike in `lib/bricks.ts`).
- Musik und Geräusche komplett selbst komponiert und prozedural erzeugt mit Web Audio (`lib/audio.ts`), keine Samples.
- Gesichtsausdrücke: `head.png`, `head_surprised.png`, `head_happy.png` im Skin-Ordner.

## Akt 5: Archiv (`/archiv`)
Ein Turm als Kupferstich, in dem man eine Spirale aus Nischen entlangläuft. Farbe haben nur die Projekte.
- **Projekt ergänzen:** eine Zeile in `lib/archive/projects.ts`, der Turm wächst mit. Motive (13 x 13 Steine) stehen in `lib/archive/icons.ts`.
- **Stile:** Ein geöffnetes Projekt erscheint im Stil seiner Herkunftswelt. Fertig ist die Steine-Welt (`components/archive/BrickStage.tsx`). Neue Welten erfüllen `StageProps` aus `components/archive/stage.ts` und werden in `components/archive/stages.ts` eingetragen, bis dahin springt die Steine-Welt ein.
- **Stich-Look:** Schraffur-Material in `components/archive/engrave.ts`, Konturen und Papier in `components/archive/InkEffect.tsx`.
- `/archiv#<projekt>` öffnet ein Projekt direkt. Ohne WebGL erscheint das Verzeichnis als normale Seite.
- Prüfmodus: `/archiv?shot` (oder `?shot=intro`) hält die Szene an, `window.__archiv(sekunden)` spult vor und zeichnet ein Bild.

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
