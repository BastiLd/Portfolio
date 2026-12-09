import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const PITCH = 8;

/** Klemmbaustein-Geometrie: w x d Noppen, Höhe h (3.2 = Platte, 9.6 = Stein). Ursprung in der Mitte. */
export function brickGeometry(w: number, d: number, h: number, studs = true) {
  const parts: THREE.BufferGeometry[] = [];
  const body = new THREE.BoxGeometry(w * PITCH - 0.2, h, d * PITCH - 0.2);
  parts.push(body);
  if (studs)
    for (let i = 0; i < w; i++)
      for (let j = 0; j < d; j++) {
        const s = new THREE.CylinderGeometry(2.4, 2.4, 1.7, 16);
        s.translate((i - (w - 1) / 2) * PITCH, h / 2 + 0.85, (j - (d - 1) / 2) * PITCH);
        parts.push(s);
      }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!;
  g.computeVertexNormals();
  return g;
}

/** Deterministischer Zufall, damit jeder Besuch gleich aussieht */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ---------------------------------------------------------------- Platzhalter-Projekte als Mosaik
// Jedes Zeichen ist eine 1x1-Platte. "." = leer.
const PAL: Record<string, string> = {
  F: "#c9ccd3", // Rahmen hellgrau
  D: "#2b2f3a", // dunkel
  r: "#e5533d",
  y: "#f2b632",
  g: "#46b35a",
  W: "#f4f1ea", // weiß
  B: "#3a6fd8", // blau
  b: "#9cc0ff",
  P: "#a35bd6",
  K: "#1b1c20",
  O: "#f28c28",
};

export const PROJECTS: { key: string; title: string; subtitle: string; rows: string[] }[] = [
  {
    key: "website",
    title: "Website",
    subtitle: "Platzhalter: hier kommt dein erstes fertiges Projekt hin",
    rows: [
      "FFFFFFFFFFFFFFFFFFF",
      "FryggDDDDDDDDDDDDDF",
      "FFFFFFFFFFFFFFFFFFF",
      "FWWWWWWWWWWWWWWWWWF",
      "FWBBBBBBBWWWWbbbbWF",
      "FWBBBBBBBWWWWbbbbWF",
      "FWWWWWWWWWWWWbbbbWF",
      "FWDDDDDDWWWWWWWWWWF",
      "FWWWWWWWWWWWWWWWWWF",
      "FWyyyyWWgggggWWrrWF",
      "FWyyyyWWgggggWWrrWF",
      "FWWWWWWWWWWWWWWWWWF",
      "FFFFFFFFFFFFFFFFFFF",
    ],
  },
  {
    key: "app",
    title: "App",
    subtitle: "Platzhalter: zweites Projekt",
    rows: [
      ".KKKKKKKK.",
      "KKKKDDKKKK",
      "KPPPPPPPPK",
      "KPWWWWWWPK",
      "KPWOOWWWPK",
      "KPWWWWWWPK",
      "KPPPPPPPPK",
      "KbbbbbbbbK",
      "KbWWbbWWbK",
      "KbWWbbWWbK",
      "KbbbbbbbbK",
      "KbWWbbWWbK",
      "KbWWbbWWbK",
      "KbbbbbbbbK",
      "KKKKWWKKKK",
      ".KKKKKKKK.",
    ],
  },
  {
    key: "extension",
    title: "Chrome-Extension",
    subtitle: "Platzhalter: drittes Projekt",
    rows: [
      ".....gg.....",
      "....gggg....",
      "....gggg....",
      ".gggggggggg.",
      ".gggggggggg.",
      "gggggWWggggg",
      "gggggWWggggg",
      ".gggggggggg.",
      ".gggggggggg.",
      "....gggg....",
      "....gggg....",
      ".....gg.....",
    ],
  },
];

export function mosaicCells(rows: string[]) {
  const cells: { x: number; z: number; color: THREE.Color; h: number }[] = [];
  const H = rows.length;
  const W = rows[0].length;
  rows.forEach((row, j) =>
    [...row].forEach((ch, i) => {
      if (ch === ".") return;
      cells.push({
        x: (i - (W - 1) / 2) * PITCH,
        z: (j - (H - 1) / 2) * PITCH,
        color: new THREE.Color(PAL[ch]),
        h: ch === "F" || ch === "K" ? 1 : 0,
      });
    }),
  );
  return cells;
}

/** Ziegelmauer-Textur für den Schacht, selbst gezeichnet auf Canvas */
export function brickWallTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#15161b";
  g.fillRect(0, 0, 256, 256);
  const r = rng(11);
  const bh = 32;
  for (let y = 0; y < 256; y += bh) {
    const off = (y / bh) % 2 ? 32 : 0;
    for (let x = -64; x < 256; x += 64) {
      const v = 38 + Math.floor(r() * 22);
      g.fillStyle = `rgb(${v + 6},${v + 2},${v})`;
      g.fillRect(x + off + 2, y + 2, 60, bh - 4);
      g.fillStyle = "rgba(255,255,255,0.05)";
      g.fillRect(x + off + 2, y + 2, 60, 3);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
