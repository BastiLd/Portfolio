import * as THREE from "three";
import { rng } from "@/lib/bricks";
import { WASH_FRAG, WASH_VERT } from "./shaders";

// ------------------------------------------------------------------ Stimmungen
export type MoodKey = "neugier" | "zweifel" | "energie" | "ruhe";

/** Farbplätze: 0 Himmel oben, 1 Horizont, 2 Ferne, 3 Wiese, 4 Gebäude, 5 Akzent, 6 Schatten, 7 Licht */
export type Mood = {
  key: MoodKey;
  name: string;
  colors: string[];
  bleed: number;
  drip: number;
  gran: number;
  ink: number;
  edge: number;
  fog: number;
  storm: number;
};

export const MOODS: Mood[] = [
  {
    key: "neugier", name: "Neugierig",
    colors: ["#f2b98c", "#fbe3b0", "#dda58e", "#e2b451", "#f0a07c", "#e4673f", "#8a5a6b", "#fdf1cf"],
    bleed: 0.5, drip: 0, gran: 0.55, ink: 0.5, edge: 0.9, fog: 0.0034, storm: 0,
  },
  {
    key: "zweifel", name: "Nachdenklich",
    colors: ["#5f6fae", "#a9b3d6", "#7a7fb5", "#5a7f9e", "#8a86bd", "#7d5aa6", "#363a70", "#d5dcec"],
    bleed: 0.85, drip: 1, gran: 0.95, ink: 0.42, edge: 1.1, fog: 0.0062, storm: 0.85,
  },
  {
    key: "energie", name: "Voller Energie",
    colors: ["#35b7b4", "#fbb9c4", "#4aa6c0", "#2fae9b", "#f0628f", "#ee3f7c", "#3b3f86", "#ffe9d6"],
    bleed: 0.5, drip: 0.12, gran: 0.6, ink: 0.65, edge: 1.35, fog: 0.0026, storm: 0,
  },
  {
    key: "ruhe", name: "Ruhig",
    colors: ["#dfe7e6", "#f6efe2", "#c9d3d3", "#d9dccb", "#e7e0d2", "#d8452f", "#8b98a3", "#fbf8f0"],
    bleed: 0.55, drip: 0, gran: 0.5, ink: 0.45, edge: 0.8, fog: 0.004, storm: 0,
  },
];

export const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

// ------------------------------------------------------------------ Rauschen und Papier, selbst gerechnet
function tileNoise(size: number, seed: number, cells: number, octaves: number) {
  const out = new Float32Array(size * size);
  let amp = 0.5;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o;
    const r = rng(seed + o * 17);
    const g = Float32Array.from({ length: n * n }, () => r());
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      const ra = (y0 % n) * n;
      const rb = ((y0 + 1) % n) * n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const xa = x0 % n;
        const xb = (x0 + 1) % n;
        const a = g[ra + xa] + (g[ra + xb] - g[ra + xa]) * sx;
        const b = g[rb + xa] + (g[rb + xb] - g[rb + xa]) * sx;
        out[y * size + x] += (a + (b - a) * sy) * amp;
      }
    }
    amp *= 0.5;
  }
  return out;
}

function dataTexture(size: number, channels: Float32Array[]) {
  const d = new Uint8Array(size * size * 4);
  channels.forEach((c, k) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of c) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    for (let i = 0; i < c.length; i++) d[i * 4 + k] = ((c[i] - lo) / (hi - lo)) * 255;
  });
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export const noiseTexture = () => dataTexture(256, [1, 2, 3, 4].map((s) => tileNoise(256, s * 101, 4, 6)));

/** Kaltgepresstes Papier: feine Körnung, darin einzelne Fasern */
export function paperTexture() {
  const S = 512;
  const h = tileNoise(S, 777, 48, 4);
  const r = rng(4242);
  for (let i = 0; i < 520; i++) {
    let x = r() * S;
    let y = r() * S;
    let a = r() * Math.PI * 2;
    const lift = (r() - 0.35) * 0.09;
    for (let k = 0, n = 12 + r() * 34; k < n; k++) {
      h[(((y | 0) + S) % S) * S + (((x | 0) + S) % S)] += lift;
      a += (r() - 0.5) * 0.35;
      x += Math.cos(a);
      y += Math.sin(a);
    }
  }
  return dataTexture(S, [h, h, h, h]);
}

// ------------------------------------------------------------------ gemeinsame Uniforms und Material
export type Shared = Record<string, THREE.IUniform>;

export function makeShared(): Shared {
  return {
    uPalA: { value: MOODS[0].colors.map(hex) },
    uPalB: { value: MOODS[0].colors.map(hex) },
    uFrontC: { value: new THREE.Vector3() },
    uFrontR: { value: 0 },
    uNoise: { value: noiseTexture() },
    uStain: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    uStainC: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) },
    uSun: { value: new THREE.Vector3(-0.42, 0.4, -0.81).normalize() },
    uFog: { value: 0.003 },
    uTime: { value: 0 },
    uBloomC: { value: new THREE.Vector3() },
    uBloomR: { value: 0 },
  };
}

export type WashOpts = {
  slots?: number[];
  fixed?: string[];
  protect?: number;
  grad?: number;
  dissolve?: number;
  flat?: number;
  water?: number;
  brush?: number;
  flutter?: number;
  swim?: number;
  grow?: number;
  sway?: number;
  map?: THREE.Texture;
  double?: boolean;
};

const WHITE = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1);
WHITE.needsUpdate = true;
let nextId = 0;

export function wash(shared: Shared, o: WashOpts) {
  const four = <T,>(a: T[]) => [0, 1, 2, 3].map((i) => a[Math.min(i, a.length - 1)]);
  nextId = (nextId + 0.0618034 * 3) % 1;
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: WASH_VERT,
    fragmentShader: WASH_FRAG,
    side: o.double ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      ...shared,
      uSlots: { value: four(o.slots ?? [4]) },
      uFixed: { value: four((o.fixed ?? ["#ffffff"]).map(hex)) },
      uUseFixed: { value: o.fixed ? 1 : 0 },
      uProtect: { value: o.protect ?? 0 },
      uGradAmt: { value: o.grad ?? 0.5 },
      uDissolve: { value: o.dissolve ?? 0 },
      uFlat: { value: o.flat ?? 0 },
      uWater: { value: o.water ?? 0 },
      uBrush: { value: o.brush ?? 0 },
      uAlpha: { value: 1 },
      uFlutter: { value: o.flutter ?? 0 },
      uSwim: { value: o.swim ?? 0 },
      uGrow: { value: o.grow ?? 0 },
      uSway: { value: o.sway ?? 0 },
      uMap: { value: o.map ?? WHITE },
      uUseMap: { value: o.map ? 1 : 0 },
      uId: { value: nextId },
    },
  });
}

/** Geometrien zu einer zusammenfügen; jedes Teil bekommt seinen Farbplatz (aPart) und einen Höhenverlauf (aGrad) */
export function merge(parts: { g: THREE.BufferGeometry; part?: number }[]) {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const part: number[] = [];
  const grad: number[] = [];
  for (const { g: src, part: p = 0 } of parts) {
    const g = src.index ? src.toNonIndexed() : src;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    const P = g.attributes.position;
    const N = g.attributes.normal;
    const U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      pos.push(P.getX(i), P.getY(i), P.getZ(i));
      nor.push(N.getX(i), N.getY(i), N.getZ(i));
      uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      part.push(p);
      grad.push((P.getY(i) - min.y) / Math.max(1e-4, max.y - min.y));
    }
  }
  const out = new THREE.BufferGeometry();
  const set = (n: string, a: number[], s: number) => out.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
  set("position", pos, 3);
  set("normal", nor, 3);
  set("uv", uv, 2);
  set("aPart", part, 1);
  set("aGrad", grad, 1);
  return out;
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Weiche Kurve durch Stützpunkte [Zeit, ...Werte] (Catmull-Rom mit echten Zeitabständen) */
export function curve(keys: number[][], t: number, out: number[] = []) {
  const n = keys.length;
  let i = 0;
  while (i < n - 2 && t > keys[i + 1][0]) i++;
  const k1 = keys[i];
  const k2 = keys[i + 1];
  const k0 = keys[Math.max(0, i - 1)];
  const k3 = keys[Math.min(n - 1, i + 2)];
  const d = k2[0] - k1[0];
  const u = Math.min(1, Math.max(0, (t - k1[0]) / d));
  for (let c = 1; c < k1.length; c++) {
    const m1 = i === 0 ? 0 : ((k2[c] - k0[c]) / (k2[0] - k0[0])) * d;
    const m2 = i === n - 2 ? 0 : ((k3[c] - k1[c]) / (k3[0] - k1[0])) * d;
    const u2 = u * u;
    const u3 = u2 * u;
    out[c - 1] = (2 * u3 - 3 * u2 + 1) * k1[c] + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * k2[c] + (u3 - u2) * m2;
  }
  return out;
}
