import * as THREE from "three";
import { rng } from "./bricks";

/** Alle Texturen hier werden zur Laufzeit selbst gezeichnet (Canvas), keine Bilddateien. */

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}

/** Gelb-schwarze Warnstreifen, wiederholbar */
export function hazardTexture() {
  const [c, g] = canvas(256, 64);
  g.fillStyle = "#f2b632";
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = "#17181c";
  for (let x = -64; x < 320; x += 64) {
    g.beginPath();
    g.moveTo(x, 64);
    g.lineTo(x + 32, 64);
    g.lineTo(x + 64, 0);
    g.lineTo(x + 32, 0);
    g.closePath();
    g.fill();
  }
  // leichte Abnutzung
  const r = rng(9);
  for (let i = 0; i < 140; i++) {
    g.fillStyle = `rgba(0,0,0,${0.08 + r() * 0.12})`;
    g.fillRect(r() * 256, r() * 64, 1 + r() * 3, 1 + r() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Weicher runder Lichtpunkt für Funken */
export function emberTexture() {
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.25, "rgba(255,210,140,0.9)");
  grd.addColorStop(0.6, "rgba(255,120,40,0.25)");
  grd.addColorStop(1, "rgba(255,80,20,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Wolkendecke aus mehreren Rauschschichten (Value-Noise, selbst gerechnet) */
export function cloudTexture(seed: number, size = 512) {
  const [c, g] = canvas(size, size);
  const img = g.createImageData(size, size);
  const r = rng(seed);
  const grids = [8, 16, 32, 64].map((n) => {
    const a = new Float32Array((n + 1) * (n + 1));
    for (let i = 0; i < a.length; i++) a[i] = r();
    // nahtlos: Ränder gleich
    for (let i = 0; i <= n; i++) {
      a[i * (n + 1) + n] = a[i * (n + 1)];
      a[n * (n + 1) + i] = a[i];
    }
    return { n, a };
  });
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let v = 0;
      let amp = 0.55;
      for (const { n, a } of grids) {
        const fx = (x / size) * n;
        const fy = (y / size) * n;
        const ix = Math.floor(fx);
        const iy = Math.floor(fy);
        const tx = smooth(fx - ix);
        const ty = smooth(fy - iy);
        const i00 = a[iy * (n + 1) + ix];
        const i10 = a[iy * (n + 1) + ix + 1];
        const i01 = a[(iy + 1) * (n + 1) + ix];
        const i11 = a[(iy + 1) * (n + 1) + ix + 1];
        v += amp * ((i00 * (1 - tx) + i10 * tx) * (1 - ty) + (i01 * (1 - tx) + i11 * tx) * ty);
        amp *= 0.5;
      }
      const d = Math.max(0, Math.min(1, (v - 0.48) * 3.2));
      const k = (y * size + x) * 4;
      const shade = 215 + d * 40;
      img.data[k] = shade;
      img.data[k + 1] = shade + 3;
      img.data[k + 2] = 255;
      img.data[k + 3] = d * 255;
    }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Erde von weit oben: Meer, Land, Felder als grobe Flecken */
export function earthTexture(size = 512) {
  const [c, g] = canvas(size, size);
  g.fillStyle = "#2c5a86";
  g.fillRect(0, 0, size, size);
  const r = rng(77);
  for (let i = 0; i < 26; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 30 + r() * 120;
    const grd = g.createRadialGradient(x, y, 0, x, y, rad);
    const land = r() < 0.5 ? "84,122,70" : "128,140,84";
    grd.addColorStop(0, `rgba(${land},0.95)`);
    grd.addColorStop(0.7, `rgba(${land},0.8)`);
    grd.addColorStop(1, `rgba(${land},0)`);
    g.fillStyle = grd;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // Felder und Städte als kleine Rechtecke (Stein-Raster)
  for (let i = 0; i < 900; i++) {
    const v = 90 + r() * 90;
    g.fillStyle = `rgba(${v},${v + 10},${v - 20},${0.25 + r() * 0.3})`;
    g.fillRect(Math.floor(r() * 64) * 8, Math.floor(r() * 64) * 8, 8, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
