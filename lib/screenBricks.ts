import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

/**
 * Fertige Projekte im Fall: echte Screenshots, die erst wie ein normaler Bildschirm aussehen,
 * dann zu einem Klemmbaustein-Mosaik werden und schließlich auseinanderfliegen.
 */
export type ScreenProject = {
  key: string;
  kind: string;
  title: string;
  subtitle: string;
  image: string;
  aspect: number; // Breite / Höhe des Bildes
  width: number; // Breite im Modell in mm
  cols: number; // Steine pro Zeile
  corner: number; // Eckradius in Steinen (abgerundete Fenster/Handys)
};

export const SCREENS: ScreenProject[] = [
  {
    key: "aktenzeichen",
    kind: "Website",
    title: "Aktenzeichen Ungelöst",
    subtitle: "Ermittlungsspiel · 225 echte Fälle aus 48 Ländern",
    image: `${BASE}/projects/aktenzeichen.jpg`,
    aspect: 1304 / 868,
    width: 520,
    cols: 52,
    corner: 0.6,
  },
  {
    key: "vetnow",
    kind: "App",
    title: "VetNow",
    subtitle: "Notfall-Tierarzt-Finder · Web, iPhone, Android",
    image: `${BASE}/projects/vetnow.jpg`,
    aspect: 848 / 1756,
    width: 230,
    cols: 22,
    corner: 2.2,
  },
];

export function screenCells(p: ScreenProject) {
  const tile = p.width / p.cols;
  const rows = Math.round(p.width / p.aspect / tile);
  const cells: { c: number; r: number; x: number; z: number }[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < p.cols; c++) {
      // Ecken abrunden wie beim echten Fenster/Handy
      const dx = Math.max(0, Math.max(p.corner - (c + 0.5), c + 0.5 - (p.cols - p.corner)));
      const dz = Math.max(0, Math.max(p.corner - (r + 0.5), r + 0.5 - (rows - p.corner)));
      if (dx * dx + dz * dz > p.corner * p.corner) continue;
      cells.push({ c, r, x: (c - (p.cols - 1) / 2) * tile, z: (r - (rows - 1) / 2) * tile });
    }
  return { tile, rows, cells };
}

/** Ein Stein pro Zelle: Platte plus Noppe. Die Noppe ist markiert, damit sie aus der Platte wachsen kann. */
export function tileGeometry(tile: number) {
  const h = 3.2;
  const body = new THREE.BoxGeometry(tile, h, tile).toNonIndexed();
  const stud = new THREE.CylinderGeometry(tile * 0.3, tile * 0.3, tile * 0.22, 14).toNonIndexed();
  stud.translate(0, h / 2 + tile * 0.11, 0);
  const mark = (g: THREE.BufferGeometry, v: number) =>
    g.setAttribute("isStud", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  mark(body, 0);
  mark(stud, 1);
  return mergeGeometries([body, stud])!;
}

/** Material, das zwischen Bildschirm (uBrick=0) und Stein-Mosaik (uBrick=1) überblendet. */
export function screenMaterial(p: ScreenProject, cols: number, rows: number, tile: number) {
  const tex = new THREE.TextureLoader().load(p.image);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const uniforms = {
    uGrid: { value: new THREE.Vector2(cols, rows) },
    uBrick: { value: 0 },
    uTile: { value: tile },
    uGlow: { value: 0.55 },
  };
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.38, metalness: 0.0, envMapIntensity: 0.7, fog: false });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec2 aCell; attribute float isStud;
        uniform vec2 uGrid; uniform float uBrick; uniform float uTile;
        varying vec2 vTileUv; varying vec2 vCellUv; varying float vBrick;`,
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 transformed = position;
        // Welle von der Mitte nach außen: erst werden die mittleren Pixel zu Steinen
        float dc = length((aCell + 0.5) / uGrid - 0.5) * 1.414;
        float b = smoothstep(0.0, 1.0, clamp(uBrick * 1.8 - dc * 0.8, 0.0, 1.0));
        vBrick = b;
        // Fugen gehen auf, Noppen wachsen aus der Fläche, jeder Stein hüpft kurz hoch
        transformed.xz *= mix(1.0, 0.92, b);
        if (isStud > 0.5) transformed.y = mix(1.55, position.y, b);
        // Als Bildschirm ist jede Kachel flach (keine Seitenflächen = keine hellen Fugenlinien), erst als Stein bekommt sie Höhe
        else if (position.y < 0.0) transformed.y = mix(1.58, position.y, b);
        transformed.y += sin(b * 3.14159) * uTile * 0.9;
        vec2 local = clamp(vec2(position.x / uTile + 0.5, position.z / uTile + 0.5), 0.0, 1.0);
        vTileUv = vec2((aCell.x + local.x) / uGrid.x, 1.0 - (aCell.y + local.y) / uGrid.y);
        vCellUv = vec2((aCell.x + 0.5) / uGrid.x, 1.0 - (aCell.y + 0.5) / uGrid.y);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uBrick; uniform float uGlow;
        varying vec2 vTileUv; varying vec2 vCellUv; varying float vBrick;`,
      )
      .replace(
        "#include <map_fragment>",
        `// Bildschirm -> jeder Stein bekommt die Farbe seiner Zellmitte (Mosaik)
        vec4 tc = texture2D(map, mix(vTileUv, vCellUv, smoothstep(0.15, 0.85, vBrick)));
        diffuseColor *= tc;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += tc.rgb * uGlow * (1.0 - 0.75 * vBrick);`,
      );
  };
  // eigener Cache-Schlüssel, damit three.js die Shader nicht vertauscht
  m.customProgramCacheKey = () => "screenBricks";
  return { material: m, uniforms };
}
