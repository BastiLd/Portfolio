import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BAY_W, R, SILL, STEP_A, TURN_H, WALK } from "@/lib/archive/layout";

const HALF = BAY_W / 2;
const ARCH_R = 0.98;
const SPRING = 2.45; // Höhe, ab der der Bogen beginnt
const DEPTH = 1.05;
const SLAB = 0.35;

const place = (g: THREE.BufferGeometry, x: number, y: number, z: number) => g.translate(x, y, z);
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => place(new THREE.BoxGeometry(w, h, d), x, y, z);

/** Ein Joch des Turms: Laufgang, Nische mit Bogen, Säule, Gesims. z zeigt in die Wand hinein. */
export function bayGeometry() {
  const parts: THREE.BufferGeometry[] = [];

  // Wandfläche mit Bogenöffnung
  const wall = new THREE.Shape();
  wall.moveTo(-HALF, -0.3).lineTo(HALF, -0.3).lineTo(HALF, TURN_H).lineTo(-HALF, TURN_H).closePath();
  const hole = new THREE.Path();
  hole.moveTo(-ARCH_R, SILL).lineTo(ARCH_R, SILL).lineTo(ARCH_R, SPRING);
  hole.absarc(0, SPRING, ARCH_R, 0, Math.PI, false);
  hole.lineTo(-ARCH_R, SILL);
  wall.holes.push(hole);
  parts.push(new THREE.ExtrudeGeometry(wall, { depth: DEPTH, bevelEnabled: false, curveSegments: 18 }));
  parts.push(box(ARCH_R * 2 + 0.1, 3.4, 0.1, 0, 2.4, DEPTH));

  // Profil um den Bogen, zwei Stufen
  for (const [r0, r1, z] of [
    [ARCH_R, ARCH_R + 0.13, 0.1],
    [ARCH_R + 0.13, ARCH_R + 0.26, 0.05],
  ]) {
    const ring = new THREE.Shape();
    ring.moveTo(r1, SILL).lineTo(r1, SPRING).absarc(0, SPRING, r1, 0, Math.PI, false).lineTo(-r1, SILL).lineTo(-r0, SILL).lineTo(-r0, SPRING);
    ring.absarc(0, SPRING, r0, Math.PI, 0, true).lineTo(r0, SILL).closePath();
    parts.push(place(new THREE.ExtrudeGeometry(ring, { depth: z, bevelEnabled: false, curveSegments: 18 }), 0, 0, -z));
  }
  // Schlussstein, Kämpfer, Sims
  parts.push(box(0.26, 0.5, 0.2, 0, SPRING + ARCH_R + 0.14, -0.07));
  for (const s of [-1, 1]) parts.push(box(0.36, 0.12, 0.18, s * (ARCH_R + 0.13), SPRING, -0.08));
  parts.push(box(ARCH_R * 2 + 0.7, 0.12, 0.42, 0, SILL - 0.04, -0.03));
  parts.push(box(ARCH_R * 2 + 0.5, 0.08, 0.3, 0, SILL - 0.14, -0.02));
  parts.push(box(BAY_W, 0.16, 0.12, 0, 0.08, -0.06));

  // Halbsäule auf der Fuge zwischen zwei Jochen
  const x = -HALF;
  parts.push(place(new THREE.CylinderGeometry(0.15, 0.18, 3.5, 14), x, 2.3, -0.05));
  parts.push(box(0.5, 0.5, 0.42, x, 0.25, -0.05));
  parts.push(place(new THREE.CylinderGeometry(0.21, 0.23, 0.1, 14), x, 0.55, -0.05));
  parts.push(place(new THREE.CylinderGeometry(0.26, 0.16, 0.22, 14), x, 4.13, -0.05));
  parts.push(box(0.52, 0.12, 0.44, x, 4.3, -0.05));

  // Gesims und Zahnschnitt unter dem nächsten Gang
  const top = TURN_H - SLAB;
  parts.push(box(BAY_W, 0.16, 0.24, 0, top - 0.42, -0.1));
  parts.push(box(BAY_W, 0.12, 0.5, 0, top - 0.06, -0.22));
  for (let i = 0; i < 9; i++) parts.push(box(0.16, 0.18, 0.3, -HALF + (i + 0.5) * (BAY_W / 9), top - 0.22, -0.14));

  // Laufgang als Keilstück, vorn mit Kante
  const inner = (R - WALK) * Math.tan(STEP_A / 2);
  const slab = new THREE.Shape();
  slab.moveTo(-HALF, 0).lineTo(HALF, 0).lineTo(inner, WALK).lineTo(-inner, WALK).closePath();
  const sg = new THREE.ExtrudeGeometry(slab, { depth: SLAB, bevelEnabled: false });
  sg.rotateX(-Math.PI / 2).translate(0, -SLAB, 0);
  parts.push(sg);
  const lip = (R - WALK - 0.08) * Math.tan(STEP_A / 2);
  parts.push(box(lip * 2, 0.12, 0.1, 0, -0.06, -WALK - 0.03));
  parts.push(box(lip * 2, 0.07, 0.06, 0, -SLAB + 0.05, -WALK - 0.02));
  // Konsolen, die den Gang tragen
  for (const s of [-0.5, 0.5]) {
    const c = new THREE.Shape();
    c.moveTo(0, 0).lineTo(WALK * 0.86, 0).lineTo(WALK * 0.86, -0.14).quadraticCurveTo(WALK * 0.3, -0.2, 0.0, -0.85).closePath();
    const g = new THREE.ExtrudeGeometry(c, { depth: 0.2, bevelEnabled: false, curveSegments: 6 });
    g.rotateY(Math.PI / 2).translate(s * BAY_W * 0.5 - 0.1, -SLAB, 0);
    parts.push(g);
  }

  const merged = mergeGeometries(
    parts.map((p) => {
      const g = p.index ? p.toNonIndexed() : p;
      g.deleteAttribute("uv");
      return g;
    }),
  )!;
  return merged;
}

/** Brettertür für Projekte, von denen nur der Name bekannt ist */
export function doorGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const n = 6;
  const w = (ARCH_R * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -ARCH_R + (i + 0.5) * w;
    const h = SPRING - SILL + Math.sqrt(Math.max(0.02, ARCH_R * ARCH_R - x * x));
    parts.push(box(w - 0.03, h, 0.1, x, SILL + h / 2, 0.3));
  }
  for (const y of [1.45, 2.65]) {
    parts.push(box(ARCH_R * 1.9, 0.14, 0.06, 0, y, 0.22));
    for (let i = 0; i < 6; i++) parts.push(place(new THREE.SphereGeometry(0.045, 8, 6), -ARCH_R + (i + 0.5) * w, y, 0.18));
  }
  parts.push(box(0.34, 0.42, 0.12, 0, 2.05, 0.2));
  const ring = new THREE.TorusGeometry(0.13, 0.03, 8, 18);
  parts.push(place(ring, 0, 2.3, 0.2));
  return mergeGeometries(parts.map((p) => {
    const g = p.toNonIndexed();
    g.deleteAttribute("uv");
    return g;
  }))!;
}
