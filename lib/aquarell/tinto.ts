import * as THREE from "three";
import { merge, smooth, wash, type Shared } from "./base";

/**
 * Tinto, der kleine Malgeist: eigene Figur dieser Welt.
 * Tropfenförmige Kapuze, die oben in eine nasse Pinselspitze ausläuft, weiter Mantel, langer Schal,
 * am Gürtel ein Farbglas. Pinselspitze und Farbglas nehmen immer die Akzentfarbe der Stimmung an.
 * Blickrichtung ist -Z, Höhe etwa 2,9 Einheiten.
 */
export type TintoFace = "staunen" | "froh" | "traurig" | "mutig" | "ruhig";

const COAT = "#2f7f79";
const HOOD = "#38928a";
const LINING = "#f3d9a4";
const SKIN = "#f7d3b0";
const BOOT = "#5b3f55";
const SCARF = "#f0b429";

export type Pose = {
  pitch: number; roll: number; yaw: number; crouch: number;
  armL: [number, number]; armR: [number, number];
  legL: number; legR: number; headX: number; headY: number;
};

const SCARF_N = 18;
const TRAIL_N = 26;

function ribbon(n: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  const uv = new Float32Array(n * 4);
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    uv.set([0, i / (n - 1), 1, i / (n - 1)], i * 4);
    if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const side = new THREE.Vector3();
const dir = new THREE.Vector3();
const nrm = new THREE.Vector3();
const tmp = new THREE.Vector3();
const UPV = new THREE.Vector3(0, 1, 0);

function writeRibbon(g: THREE.BufferGeometry, pts: THREE.Vector3[], width: (u: number, p: THREE.Vector3) => number, twist: (u: number) => number, eye?: THREE.Vector3) {
  const P = g.attributes.position as THREE.BufferAttribute;
  const N = g.attributes.normal as THREE.BufferAttribute;
  pts.forEach((p, i) => {
    dir.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
    dir.normalize();
    // Farbspur: immer flach zur Kamera, wie ein Strich auf dem Blatt
    if (eye) side.subVectors(eye, p).cross(dir);
    else side.crossVectors(dir, UPV);
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
    side.normalize();
    const u = i / (pts.length - 1);
    side.applyAxisAngle(dir, twist(u));
    nrm.crossVectors(side, dir);
    const w = width(u, p) / 2;
    P.setXYZ(i * 2, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w);
    P.setXYZ(i * 2 + 1, p.x + side.x * w, p.y + side.y * w, p.z + side.z * w);
    N.setXYZ(i * 2, nrm.x, nrm.y, nrm.z);
    N.setXYZ(i * 2 + 1, nrm.x, nrm.y, nrm.z);
  });
  P.needsUpdate = N.needsUpdate = true;
}

export class Tinto {
  root = new THREE.Group(); // Position in der Welt
  body = new THREE.Group(); // Neigung
  head = new THREE.Group();
  armL = new THREE.Group();
  armR = new THREE.Group();
  legL = new THREE.Group();
  legR = new THREE.Group();
  extras = new THREE.Group(); // Schal und Farbspur in Weltkoordinaten
  private coatMat: THREE.ShaderMaterial;
  private tipMat: THREE.ShaderMaterial;
  private jarMat: THREE.ShaderMaterial;
  private faceCanvas = document.createElement("canvas");
  private faceTex: THREE.CanvasTexture;
  private faceKey = "";
  face: TintoFace = "staunen";
  private scarf = Array.from({ length: SCARF_N }, () => new THREE.Vector3());
  private scarfOld = Array.from({ length: SCARF_N }, () => new THREE.Vector3());
  private scarfGeo = ribbon(SCARF_N);
  private trail = Array.from({ length: TRAIL_N }, () => new THREE.Vector3());
  private trailGeo = ribbon(TRAIL_N);
  private trailMesh: THREE.Mesh;
  private trailT = 0;
  trailWidth = 1;

  constructor(shared: Shared) {
    const cloth = (c: string, extra = {}) => wash(shared, { fixed: [c], protect: 1, grad: 0.28, ...extra });
    this.coatMat = cloth(COAT, { flutter: 1, double: true, fixed: [COAT, LINING] });

    // Mantel: glockenförmig, unten weit
    const prof = [[0.3, 1.62], [0.4, 1.45], [0.46, 1.2], [0.54, 0.95], [0.68, 0.7], [0.86, 0.5]].map(([r, y]) => new THREE.Vector2(r, y));
    const coat = new THREE.LatheGeometry(prof.reverse(), 40);
    const hem = new THREE.TorusGeometry(0.86, 0.035, 6, 40).rotateX(Math.PI / 2).translate(0, 0.5, 0);
    this.body.add(new THREE.Mesh(merge([{ g: coat }, { g: hem, part: 1 }]), this.coatMat));
    // Knöpfe und Gürtel
    const belt = new THREE.TorusGeometry(0.5, 0.05, 8, 32).rotateX(Math.PI / 2).translate(0, 1.08, 0);
    const buttons = [1.28, 1.44].map((y) => new THREE.SphereGeometry(0.045, 10, 8).translate(0, y, -0.44 + (y - 1.28) * 0.2));
    this.body.add(new THREE.Mesh(merge([{ g: belt }, ...buttons.map((g) => ({ g }))]), cloth(BOOT)));
    // Farbglas am Gürtel
    this.jarMat = wash(shared, { slots: [5], protect: 1, grad: 0.35, flat: 0.5 });
    const jar = new THREE.Mesh(merge([{ g: new THREE.SphereGeometry(0.14, 16, 12).scale(1, 1.15, 1) }]), this.jarMat);
    jar.position.set(0.52, 0.96, -0.12);
    const cork = new THREE.Mesh(merge([{ g: new THREE.CylinderGeometry(0.06, 0.07, 0.09, 10) }]), cloth("#b98a5a"));
    cork.position.set(0.52, 1.15, -0.12);
    this.body.add(jar, cork);

    // Kopf: rundes Gesicht in tropfenförmiger Kapuze
    this.faceCanvas.width = this.faceCanvas.height = 256;
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.NoColorSpace;
    const faceG = new THREE.SphereGeometry(0.47, 32, 24).scale(1, 0.94, 0.9);
    const fp = faceG.attributes.position;
    const fu = faceG.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) {
      // Gesicht von vorn (-Z) aufprojiziert, der Hinterkopf bekommt nichts ab
      if (fp.getZ(i) < 0.05) fu.setXY(i, 0.5 - fp.getX(i) / 0.96, 0.5 + fp.getY(i) / 0.96);
      else fu.setXY(i, 0.01, 0.01);
    }
    const faceMesh = new THREE.Mesh(merge([{ g: faceG }]), wash(shared, { fixed: [SKIN], protect: 1, grad: 0.15, flat: 0.45, map: this.faceTex }));
    faceMesh.position.set(0, 0.42, -0.13);

    const hoodPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 64; i++) {
      const u = i / 64; // 0 unten, 1 Spitze
      const r = 0.6 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + u * 0.8)), 0.8) * (1 - smooth(0.5, 1, u) * 0.66);
      hoodPts.push(new THREE.Vector2(Math.max(0.002, r), -0.12 + u * 1.75));
    }
    const hood = new THREE.LatheGeometry(hoodPts, 96, 0, Math.PI * 2);
    const hp = hood.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < hp.count; i++) {
      const y = hp.getY(i);
      let z = hp.getZ(i);
      const x = hp.getX(i);
      // Öffnung fürs Gesicht: vordere Fläche nach hinten drücken
      const open = Math.max(0, 1 - ((x / 0.46) ** 2 + ((y - 0.44) / 0.48) ** 2));
      if (z < 0) z += Math.sqrt(open) * 0.55;
      // Spitze kippt nach hinten und kringelt sich
      const c = smooth(0.85, 1.65, y);
      hp.setXYZ(i, x + Math.sin(c * 2.2) * 0.06, y - c * c * 0.3, z + c * c * 0.62);
    }
    hood.computeVertexNormals();
    this.head.add(faceMesh, new THREE.Mesh(merge([{ g: hood }]), cloth(HOOD, { double: true })));
    const rim = new THREE.TorusGeometry(0.44, 0.045, 8, 40).scale(0.98, 1.0, 1).translate(0, 0.42, -0.27);
    this.head.add(new THREE.Mesh(merge([{ g: rim }]), cloth(LINING)));
    // nasse Pinselspitze
    this.tipMat = wash(shared, { slots: [5], protect: 1, grad: 0.2 });
    const tipPts = [[0.002, -0.3], [0.11, -0.2], [0.155, -0.04], [0.14, 0.1], [0.07, 0.3], [0.002, 0.46]].map(([r, y]) => new THREE.Vector2(r, y));
    const tip = new THREE.Mesh(merge([{ g: new THREE.LatheGeometry(tipPts, 18) }]), this.tipMat);
    tip.position.set(0.05, 1.33, 0.66);
    tip.rotation.x = 1.05;
    this.head.add(tip);
    this.head.position.y = 1.55;
    this.body.add(this.head);

    // Arme: weite Ärmel, Fäustlinge. Beine: kurze Hosenbeine, runde Stiefel
    const sleeve = new THREE.LatheGeometry([[0.2, -0.62], [0.17, -0.4], [0.12, -0.1], [0.09, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 18);
    const mitt = merge([
      { g: new THREE.SphereGeometry(0.135, 14, 12).scale(1, 1.2, 0.85).translate(0, -0.74, 0), part: 1 },
      { g: new THREE.SphereGeometry(0.06, 10, 8).translate(0, -0.68, -0.12), part: 1 },
      { g: sleeve, part: 0 },
    ]);
    const legG = merge([
      { g: new THREE.CapsuleGeometry(0.13, 0.36, 6, 14).translate(0, -0.24, 0), part: 0 },
      { g: new THREE.SphereGeometry(0.19, 16, 12).scale(1, 0.72, 1.45).translate(0, -0.6, -0.08), part: 1 },
    ]);
    const armMat = cloth(COAT, { fixed: [COAT, LINING], double: true });
    const legMat = cloth(BOOT, { fixed: ["#d9b98a", BOOT] });
    for (const [g, s] of [[this.armL, -1], [this.armR, 1]] as const) {
      g.add(new THREE.Mesh(mitt, armMat));
      g.position.set(0.36 * s, 1.48, 0);
      this.body.add(g);
    }
    for (const [g, s] of [[this.legL, -1], [this.legR, 1]] as const) {
      g.add(new THREE.Mesh(legG, legMat));
      g.position.set(0.23 * s, 0.74, 0);
      this.body.add(g);
    }
    // Halswulst des Schals
    const knot = new THREE.TorusGeometry(0.34, 0.11, 10, 28).rotateX(Math.PI / 2).translate(0, 1.6, 0);
    this.body.add(new THREE.Mesh(merge([{ g: knot }]), cloth(SCARF)));
    // Drehpunkt in Körpermitte, damit Rollen und Kippen natürlich aussehen
    const pivot = new THREE.Group();
    pivot.add(this.body);
    this.body.position.y = -1.3;
    this.pivot = pivot;
    this.root.add(pivot);

    const scarfMesh = new THREE.Mesh(this.scarfGeo, cloth(SCARF, { double: true, grad: 0 }));
    this.trailMesh = new THREE.Mesh(this.trailGeo, wash(shared, { slots: [5], double: true, grad: 0, flat: 1, brush: 1, protect: 0.4 }));
    scarfMesh.frustumCulled = this.trailMesh.frustumCulled = false;
    this.extras.add(scarfMesh, this.trailMesh);
    this.drawFace(0, 0);
  }

  pivot: THREE.Group;

  /** Schal und Spur an die aktuelle Stelle setzen (nach Sprüngen in der Zeit) */
  snap() {
    this.anchor(tmp);
    this.scarf.forEach((p, i) => p.set(tmp.x, tmp.y + i * 0.02, tmp.z + i * 0.2));
    this.scarf.forEach((p, i) => this.scarfOld[i].copy(p));
    this.trail.forEach((p) => p.copy(tmp));
  }

  private anchor(out: THREE.Vector3) {
    this.root.updateWorldMatrix(true, true);
    return out.set(0.12, 1.6, 0.36).applyMatrix4(this.body.matrixWorld);
  }

  apply(p: Pose, flutter: number) {
    this.pivot.rotation.set(p.pitch, p.yaw, p.roll, "YXZ");
    this.body.scale.set(1 + p.crouch * 0.12, 1 - p.crouch * 0.18, 1 + p.crouch * 0.12); // Stauchen und Strecken
    this.armL.rotation.set(p.armL[0], 0, -p.armL[1]);
    this.armR.rotation.set(p.armR[0], 0, p.armR[1]);
    this.legL.rotation.x = p.legL;
    this.legR.rotation.x = p.legR;
    this.head.rotation.set(p.headX, p.headY, 0);
    this.coatMat.uniforms.uFlutter.value = flutter;
  }

  update(dt: number, t: number, wind: THREE.Vector3, eye: THREE.Vector3) {
    // Schal: Seil aus Punkten (Verlet), vorne am Hals befestigt
    const a = this.anchor(new THREE.Vector3());
    const S = this.scarf;
    const steps = 2;
    const h = dt / steps;
    for (let k = 0; k < steps; k++) {
      for (let i = 1; i < SCARF_N; i++) {
        const p = S[i];
        const o = this.scarfOld[i];
        tmp.subVectors(p, o).multiplyScalar(0.965);
        o.copy(p);
        const gust = Math.sin(t * 5 - i * 0.55) * 7 + Math.sin(t * 8.3 - i * 0.9) * 4;
        p.add(tmp);
        p.x += (wind.x + gust * 0.5) * h * h * 1;
        p.y += (wind.y - 5 + gust) * h * h;
        p.z += wind.z * h * h;
      }
      S[0].copy(a);
      for (let it = 0; it < 6; it++)
        for (let i = 1; i < SCARF_N; i++) {
          tmp.subVectors(S[i], S[i - 1]);
          const len = tmp.length() || 1e-5;
          tmp.multiplyScalar((len - 0.21) / len);
          if (i === 1) S[i].sub(tmp);
          else {
            S[i].addScaledVector(tmp, -0.5);
            S[i - 1].addScaledVector(tmp, 0.5);
          }
        }
      S[0].copy(a);
    }
    writeRibbon(this.scarfGeo, S, (u) => 0.34 + 0.22 * u, (u) => 0.5 + Math.sin(t * 3 - u * 7) * 0.7 * u);

    // Farbspur hinter der Pinselspitze
    this.trailT += dt;
    tmp.set(0.05, 1.5, 1.0).applyMatrix4(this.head.matrixWorld);
    this.trail[0].copy(tmp);
    if (this.trailT > 0.05) {
      this.trailT = 0;
      for (let i = TRAIL_N - 1; i > 0; i--) this.trail[i].copy(this.trail[i - 1]);
    }
    writeRibbon(this.trailGeo, this.trail, (u, p) => 0.8 * this.trailWidth * smooth(3, 14, p.distanceTo(eye)) * (0.1 + 0.8 * Math.sin(Math.min(1, u * 2.4) * Math.PI * 0.5)) * (1 - u * u), () => 0, eye);
    this.trailMesh.visible = this.trailWidth > 0.05;

    // Blinzeln, manchmal doppelt
    const c = t % 3.7;
    const lid = c < 0.13 || (c > 0.3 && c < 0.4 && Math.floor(t / 3.7) % 3 === 0) ? 1 : 0;
    this.drawFace(lid, Math.round(Math.sin(t * 0.7) * 2));
  }

  /** Gesicht mit Tusche gezeichnet; nur neu malen, wenn sich etwas geändert hat */
  private drawFace(lid: number, look: number) {
    const key = `${this.face}${lid}${look}`;
    if (key === this.faceKey) return;
    this.faceKey = key;
    const g = this.faceCanvas.getContext("2d")!;
    g.clearRect(0, 0, 256, 256);
    const f = this.face;
    // Wangen
    for (const s of [-1, 1]) {
      const grd = g.createRadialGradient(128 + s * 66, 160, 2, 128 + s * 66, 160, 26);
      const a = f === "traurig" ? 0.25 : 0.62;
      grd.addColorStop(0, `rgba(235,110,95,${a})`);
      grd.addColorStop(1, "rgba(235,110,95,0)");
      g.fillStyle = grd;
      g.fillRect(0, 100, 256, 120);
    }
    g.strokeStyle = g.fillStyle = "#2c2036";
    g.lineCap = "round";
    const big = f === "staunen" ? 1.22 : f === "mutig" ? 0.95 : 1;
    for (const s of [-1, 1]) {
      const x = 128 + s * 42;
      const y = 130;
      g.lineWidth = 9;
      if (lid || f === "froh" || f === "ruhig") {
        // geschlossene Augen: froh als Bogen nach oben, sonst sanft nach unten
        g.beginPath();
        if (f === "froh") g.arc(x, y + 9, 15, Math.PI * 1.12, Math.PI * 1.88);
        else g.arc(x, y - 7, 15, Math.PI * 0.14, Math.PI * 0.86);
        g.stroke();
      } else {
        g.beginPath();
        g.ellipse(x + look * 2, y, 12 * big, 18 * big, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#fffaf0";
        g.beginPath();
        g.arc(x + look * 2 - 4, y - 7 * big, 5 * big, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#2c2036";
      }
      // Augenbrauen tragen das Gefühl
      const inner = { staunen: -6, froh: -2, traurig: -13, mutig: 11, ruhig: 0 }[f];
      const lift = { staunen: -12, froh: -6, traurig: 0, mutig: 4, ruhig: 0 }[f];
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(x - s * 14, 98 + lift + inner);
      g.quadraticCurveTo(x, 93 + lift, x + s * 16, 100 + lift - inner * 0.4);
      g.stroke();
    }
    // Mund
    g.lineWidth = 7;
    g.beginPath();
    if (f === "staunen") {
      g.ellipse(128, 176, 9, 12, 0, 0, Math.PI * 2);
      g.fill();
    } else if (f === "froh") {
      g.moveTo(106, 166);
      g.quadraticCurveTo(128, 206, 150, 166);
      g.closePath();
      g.fill();
      g.fillStyle = "#e8705e";
      g.beginPath();
      g.ellipse(128, 183, 9, 5, 0, 0, Math.PI * 2);
      g.fill();
    } else {
      const bend = { traurig: -11, mutig: 7, ruhig: 12 }[f];
      g.moveTo(112, 174);
      g.quadraticCurveTo(128, 174 + bend, 144, 174);
      g.stroke();
    }
    this.faceTex.needsUpdate = true;
  }
}
