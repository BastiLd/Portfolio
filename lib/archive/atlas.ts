import * as THREE from "three";
import { BRICK_COLORS, ICONS, ICON_SIZE } from "./icons";
import { BAYS } from "./layout";
import { CATEGORIES, PROJECTS, type Project } from "./projects";

/** Zur Laufzeit gezeichnete Texturen des Turms: Steine-Tafeln, Namensschilder, Banner. */

const hash = (a: number, b: number, c: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Steine einer Tafel. Unfertigen Ideen fehlen ein paar Steine der Grundplatte. */
export function iconCells(p: Project) {
  const rows = ICONS[p.icon];
  const seed = p.slug.length * 7 + p.slug.charCodeAt(0);
  const cells: { c: number; r: number; color: string; raised: boolean }[] = [];
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      const raised = ch !== ".";
      if (p.category === "idea" && !raised && hash(c, r, seed) < 0.38) return;
      cells.push({ c, r, color: raised ? BRICK_COLORS[ch] : p.color, raised });
    }),
  );
  return cells;
}

export const PLAQUE_BAYS = BAYS.filter((b) => b.project && b.project.category !== "closed");
export const PLAQUE_GRID = new THREE.Vector2(12, Math.ceil(PLAQUE_BAYS.length / 12));

export function plaqueAtlas() {
  const T = 14; // Pixel pro Stein
  const S = T * ICON_SIZE;
  const c = document.createElement("canvas");
  c.width = PLAQUE_GRID.x * S;
  c.height = PLAQUE_GRID.y * S;
  const g = c.getContext("2d")!;
  PLAQUE_BAYS.forEach((b, i) => {
    const ox = (i % PLAQUE_GRID.x) * S;
    const oy = Math.floor(i / PLAQUE_GRID.x) * S;
    for (const cell of iconCells(b.project!)) {
      const x = ox + cell.c * T;
      const y = oy + cell.r * T;
      g.fillStyle = cell.color;
      g.fillRect(x, y, T, T);
      // Fuge, Noppe mit Licht von links oben
      g.fillStyle = "rgba(0,0,0,.28)";
      g.fillRect(x, y + T - 1, T, 1);
      g.fillRect(x + T - 1, y, 1, T);
      g.beginPath();
      g.arc(x + T / 2 + 0.8, y + T / 2 + 0.9, T * 0.31, 0, 7);
      g.fill();
      g.fillStyle = cell.color;
      g.beginPath();
      g.arc(x + T / 2, y + T / 2, T * 0.31, 0, 7);
      g.fill();
      g.fillStyle = "rgba(255,255,255,.22)";
      g.beginPath();
      g.arc(x + T / 2, y + T / 2, T * 0.31, 0, 7);
      g.fill();
    }
  });
  return tex(c);
}

function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export const PLATE_GRID = new THREE.Vector2(4, 40);
const INK = "#12303a";
const PAPER = "#e4e8e3";

/** Namensschilder unter den Nischen */
export function plateAtlas(font: string) {
  const W = 512;
  const H = 100;
  const c = document.createElement("canvas");
  c.width = W * PLATE_GRID.x;
  c.height = H * PLATE_GRID.y;
  const g = c.getContext("2d")!;
  g.textAlign = "center";
  g.textBaseline = "middle";
  PROJECTS.forEach((p, i) => {
    const x = (i % PLATE_GRID.x) * W;
    const y = Math.floor(i / PLATE_GRID.x) * H;
    g.fillStyle = PAPER;
    g.fillRect(x, y, W, H);
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.strokeRect(x + 5, y + 5, W - 10, H - 10);
    g.fillStyle = INK;
    let size = 50;
    do g.font = `${size}px ${font}`;
    while (g.measureText(p.name).width > W - 50 && (size -= 2) > 22);
    g.fillText(p.name, x + W / 2, y + H / 2 + 3, W - 40);
  });
  return tex(c);
}

/** Banner am Anfang jeder Abteilung: Tinte mit ausgespartem Schriftzug */
export function bannerAtlas(font: string) {
  const W = 384;
  const H = 768;
  const c = document.createElement("canvas");
  c.width = W * CATEGORIES.length;
  c.height = H;
  const g = c.getContext("2d")!;
  CATEGORIES.forEach((cat, i) => {
    const x = i * W;
    const count = PROJECTS.filter((p) => p.category === cat.id).length;
    g.fillStyle = INK;
    g.fillRect(x, 0, W, H);
    g.strokeStyle = PAPER;
    g.lineWidth = 4;
    g.strokeRect(x + 18, 18, W - 36, H - 36);
    g.fillStyle = PAPER;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `120px ${font}`;
    g.fillText(String(count), x + W / 2, H - 100);
    g.fillRect(x + 90, H - 186, W - 180, 4);
    g.save();
    g.translate(x + W / 2 + 6, (H - 190) / 2 + 10);
    g.rotate(-Math.PI / 2);
    let size = 170;
    do g.font = `${size}px ${font}`;
    while (g.measureText(cat.short).width > H - 270 && (size -= 4) > 40);
    g.fillText(cat.short, 0, 0);
    g.restore();
  });
  return tex(c);
}
