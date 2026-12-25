import * as THREE from "three";
import { CATEGORIES, PROJECTS, type CategoryId, type Project } from "./projects";

/**
 * Bauplan des Turms: eine Wendel aus gleich großen Nischen, eine pro Projekt.
 * Vor jeder Abteilung steht eine Nische mit einem Banner.
 */
export const R = 12; // Innenwand
export const PER_TURN = 24;
export const STEP_A = (Math.PI * 2) / PER_TURN;
export const BAY_W = 2 * R * Math.tan(STEP_A / 2);
export const TURN_H = 5.2;
export const RISE = TURN_H / PER_TURN;
export const WALK = 2; // Tiefe des Laufgangs
export const SILL = 0.95;
export const PLAQUE = 1.45; // Kantenlänge der Steine-Tafel in der Nische
export const PRE = PER_TURN; // leere Nischen, bis die Wendel den Boden erreicht
export const FLOOR_Y = -PRE * RISE;

export type Bay = { index: number; project?: Project; banner?: CategoryId };

export const BAYS: Bay[] = [];
for (const c of CATEGORIES) {
  BAYS.push({ index: BAYS.length, banner: c.id });
  for (const project of PROJECTS) if (project.category === c.id) BAYS.push({ index: BAYS.length, project });
}
export const LAST = BAYS.length - 1;
export const POST = 8; // Mauerreste hinter der letzten Idee
export const TOP_Y = (LAST + POST) * RISE + TURN_H;

export const bayOfSlug = new Map(BAYS.filter((b) => b.project).map((b) => [b.project!.slug, b.index]));
export const bannerOf = new Map(BAYS.filter((b) => b.banner).map((b) => [b.banner!, b.index]));
export const categoryAt = (i: number): CategoryId => {
  const b = BAYS[THREE.MathUtils.clamp(i, 0, LAST)];
  return b.banner ?? b.project!.category;
};

/** Wie fertig die Mauer an dieser Stelle ist: unten 1, bei den Ideen bröckelt sie bis fast auf Brüstungshöhe. */
export function buildAt(i: number) {
  const from = bannerOf.get("idea")!;
  if (i < from - PER_TURN) return 1;
  // Die Windung unter den Ideen trägt deren Gang, sie bleibt also ganz
  if (i < from) return 1;
  return Math.max(0, 0.8 - ((i - from) / (LAST + POST - from)) * 0.75);
}

/** Lokales Koordinatensystem einer Nische: y oben, z zeigt vom Turminneren in die Wand. */
export function bayMatrix(i: number, out = new THREE.Matrix4()) {
  const a = i * STEP_A;
  const z = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const y = new THREE.Vector3(0, 1, 0);
  const x = new THREE.Vector3().crossVectors(y, z);
  return out.makeBasis(x, y, z).setPosition(z.x * R, i * RISE, z.z * R);
}
