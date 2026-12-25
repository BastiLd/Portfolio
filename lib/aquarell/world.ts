import * as THREE from "three";
import { rng } from "@/lib/bricks";
import { MOODS, curve, hex, makeShared, merge, paperTexture, smooth, wash, type Shared } from "./base";
import { BLUR_FRAG, FULL_VERT, PAPER_FRAG, SKY_FRAG, SKY_VERT } from "./shaders";
import { Tinto, type Pose, type TintoFace } from "./tinto";

// ------------------------------------------------------------------ Regie (Zeiten in Sekunden)
export const MOOD_AT = [0, 20, 35.5, 51];
export const LAND = 61;
export const END = 65;
const END_POS = new THREE.Vector3(6, 0, -1190);

// Flugbahn: Zeit, x, y, z
const PATH = [
  [0, 0, 210, 40], [4, 0, 92, -6], [7.5, 4, 46, -62], [13, -10, 33, -180], [20, 8, 31, -330],
  [27, -6, 21, -455], [32, 2, 17, -545], [35.5, 0, 26, -612], [39, -8, 62, -700], [44, 10, 58, -815],
  [51, -4, 44, -975], [57, 4, 30, -1120], [LAND, 6, 0, -1190],
];
// Kamera: Zeit, Versatz zur Figur x/y/z, Blickpunkt-Versatz x/y/z, Brennweite (Grad)
const CAM = [
  [0, 0, 13, 1.2, 0, -6, -0.6, 46], [2.6, 0.5, 12, 3, 0, -5, -1.5, 46], [6.5, 3.5, 4.2, 11, 0, 0.5, -10, 46],
  [11, 9, 1.2, 6, -4.6, 0.4, -4, 42], [15.5, 3, 4.5, 12, 0, -1, -14, 48], [20, -3, 3.2, 10, 1, 0, -10, 44],
  [25, -6.5, 0.8, -6.5, 0.4, 0.2, 0, 36], [30, -2, 2.4, 9.5, 0.5, 0, -8, 42], [34.5, 0.6, 1.8, 7.5, 0, 0.3, -10, 38],
  [37.5, 2.5, -1.8, 11, -1, 1.6, -10, 52], [42, 6, 1.2, 9, -6, 1.6, -12, 47], [47, 4, 2.2, 10.5, -3.5, 1, -14, 45],
  [53, 2, 4, 12, 0, -1.5, -12, 44], [LAND - 1.5, 8.5, 2.2, 8.5, -1, 0.4, -1.5, 38], [END, 7.5, 1.7, 10, -1.6, 1.4, -2.5, 36],
];

const P = (o: Partial<Pose>): Pose => ({ pitch: 0, roll: 0, yaw: 0, crouch: 0, armL: [0, 0.35], armR: [0, 0.35], legL: 0, legR: 0, headX: 0, headY: 0, ...o });
const POSES = {
  dive: P({ pitch: -2.5, armL: [0.25, 2.5], armR: [0.25, 2.5], legL: -0.12, legR: 0.12, headX: 0.35 }),
  glide: P({ pitch: -1.12, armL: [0.15, 1.45], armR: [0.15, 1.45], legL: -0.25, legR: -0.1, headX: 0.85 }),
  huddle: P({ pitch: -0.55, armL: [1.25, -0.35], armR: [1.25, -0.35], legL: 0.75, legR: 0.95, headX: -0.32 }),
  soar: P({ pitch: -1.3, armL: [0.1, 2.75], armR: [0.1, 1.2], legL: -0.35, legR: 0.35, headX: 1.0 }),
  float: P({ pitch: -0.3, armL: [0.1, 1.15], armR: [0.1, 1.15], legL: 0.3, legR: -0.15, headX: 0.05 }),
  squat: P({ pitch: -0.28, crouch: 1, armL: [-0.6, 0.9], armR: [-0.6, 0.9], legL: 0.55, legR: 0.55, headX: 0.1 }),
  sit: P({ pitch: 0.06, armL: [0.25, 0.4], armR: [0.25, 0.4], legL: 1.45, legR: 1.45, headX: 0.08 }),
};
const POSE_AT: [number, keyof typeof POSES][] = [
  [0, "dive"], [3.6, "dive"], [6.2, "glide"], [20.5, "glide"], [24, "huddle"], [33.5, "huddle"], [36, "soar"], [40, "soar"],
  [43, "glide"], [51, "glide"], [56, "float"], [LAND - 0.1, "float"], [LAND + 0.28, "squat"], [LAND + 1.4, "sit"], [999, "sit"],
];
const FACES: [number, TintoFace][] = [[0, "staunen"], [9, "froh"], [21, "traurig"], [34, "mutig"], [38.5, "froh"], [52, "ruhig"], [LAND - 0.2, "staunen"], [LAND + 1, "froh"], [LAND + 5, "ruhig"]];

/** Unfertige Ideen aus roberts Projektliste: sie treiben als Skizzenblätter durch den Regen */
const IDEAS = ["Avocado at Law", "Discord Helper", "KI-Ideen-Bewerter", "IdeenHub", "Manim Studio", "Excel Formel Retter", "Quizelt", "MediaStack Regler", "Perry Rat"];
const DROP_COLORS = ["#ee6a3c", "#2fa9a4", "#e8487f", "#f2b632", "#5b63c4", "#58a65c"];

export type WorldEvent = { type: "mood"; index: number } | { type: "splash"; index: number } | { type: "land" } | { type: "end" };

const river = (z: number) => Math.sin(z * 0.0085) * 34 + Math.sin(z * 0.021 + 1) * 11;
const hill = (x: number, z: number) => Math.sin(x * 0.021 + z * 0.013) * 0.5 + Math.sin(x * 0.047 - z * 0.031 + 2) * 0.25 + Math.sin(x * 0.011 - z * 0.019 + 4) * 0.6;
function ground(x: number, z: number) {
  const d = Math.abs(x - river(z));
  const bank = smooth(13, 60, d);
  let y = -2 + bank * (7 + 9 * (hill(x, z) + 0.7)) + smooth(110, 330, d) * 46 * (0.75 + 0.4 * hill(x * 0.6, z * 0.6));
  // Hügel, auf dem Tinto landet
  const e = Math.hypot(x - END_POS.x, z - END_POS.z);
  y = THREE.MathUtils.lerp(y, 17 - e * e * 0.0065, 1 - smooth(20, 62, e));
  return y;
}

type Drop = { mesh: THREE.Mesh; t: number; off: THREE.Vector2; hit: boolean; color: THREE.Vector3 };
type Blob = { p: THREE.Vector3; v: THREE.Vector3; s: number; life: number };

const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const eul = new THREE.Euler();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const buf: number[] = [];

export class AquarellWorld {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.3, 3000);
  shared: Shared = makeShared();
  tinto: Tinto;
  t = 0;
  clock = 0;
  mood = 0;
  steer = new THREE.Vector2();
  onEvent: (e: WorldEvent) => void = () => {};
  /** weiche Aquarell-Werte, laufen der aktuellen Stimmung nach */
  look = { bleed: MOODS[0].bleed, drip: 0, gran: MOODS[0].gran, ink: MOODS[0].ink, edge: MOODS[0].edge, storm: 0 };
  splat = 1;
  private off = new THREE.Vector2();
  private vel = new THREE.Vector2();
  private pos = new THREE.Vector3();
  private prev = new THREE.Vector3();
  private lookAt = new THREE.Vector3();
  private sky: THREE.ShaderMaterial;
  private front = { t: 99, from: new THREE.Vector3() };
  private stains: { t: number; max: number }[] = Array.from({ length: 6 }, () => ({ t: 99, max: 0 }));
  private stainNext = 0;
  private drops: Drop[] = [];
  private sheets: { m: THREE.Mesh; base: THREE.Vector3; s: number }[] = [];
  private birds!: THREE.InstancedMesh;
  private rain!: THREE.InstancedMesh;
  private rainP: THREE.Vector3[] = [];
  private blobs!: THREE.InstancedMesh;
  private blobP: Blob[] = [];
  private whale!: THREE.Group;
  private boats: THREE.Mesh[] = [];
  private kites: THREE.Group[] = [];
  private leaves!: THREE.InstancedMesh;
  private leafP: { p: THREE.Vector3; s: number }[] = [];
  private ridges: THREE.Mesh[] = [];
  private landed = false;
  private ended = false;
  private freeMood = false;

  constructor() {
    END_POS.y = ground(END_POS.x, END_POS.z) + 1.25;
    PATH[PATH.length - 1][2] = END_POS.y;
    const S = this.shared;
    this.sky = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
      uniforms: { ...S, uStorm: { value: 0 }, uClear: { value: 0 } },
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), this.sky);
    dome.frustumCulled = false;
    dome.renderOrder = 10;
    this.scene.add(dome);
    this.tinto = new Tinto(S);
    this.scene.add(this.tinto.root, this.tinto.extras);
    this.buildLand();
    this.buildTown();
    this.buildNature();
    this.buildSky();
    this.buildStory();
    this.reset();
  }

  private inst(g: THREE.BufferGeometry, mat: THREE.Material, n: number) {
    const m = new THREE.InstancedMesh(g, mat, n);
    m.frustumCulled = false;
    this.scene.add(m);
    return m;
  }

  // ---------------------------------------------------------------- Landschaft
  private buildLand() {
    const g = new THREE.PlaneGeometry(760, 1640, 150, 300).rotateX(-Math.PI / 2).translate(0, 0, -650);
    const p = g.attributes.position as THREE.BufferAttribute;
    const grad = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const y = ground(p.getX(i), p.getZ(i));
      p.setY(i, y);
      grad[i] = THREE.MathUtils.clamp(y / 60, 0, 1);
    }
    g.computeVertexNormals();
    g.setAttribute("aGrad", new THREE.BufferAttribute(grad, 1));
    this.scene.add(new THREE.Mesh(g, wash(this.shared, { slots: [3], grad: 0.75 })));
    const w = new THREE.PlaneGeometry(420, 1640).rotateX(-Math.PI / 2).translate(0, 0, -650);
    this.scene.add(new THREE.Mesh(w, wash(this.shared, { slots: [1], water: 1, flat: 1, grad: 0 })));
    // Ferne Bergketten: Silhouetten, die langsam mitwandern
    for (let k = 0; k < 3; k++) {
      const r = rng(70 + k);
      const ph = [r() * 9, r() * 9, r() * 9];
      const pos: number[] = [];
      const gr: number[] = [];
      const idx: number[] = [];
      const N = 160;
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const a = -Math.PI * 1.02 + u * Math.PI * 1.04 + 0;
        const R = 360 + k * 130;
        const h = (34 + k * 38) * (1 + 0.55 * Math.sin(u * 15 + ph[0]) + 0.34 * Math.sin(u * 37 + ph[1]) + 0.13 * Math.sin(u * 90 + ph[2])) * 0.8 + 22;
        pos.push(Math.cos(a) * R, -20, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
        gr.push(1, 0);
        if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      rg.setAttribute("aGrad", new THREE.Float32BufferAttribute(gr, 1));
      rg.setIndex(idx);
      rg.computeVertexNormals();
      const mat = wash(this.shared, { slots: [2], flat: 1, grad: 0.9, double: true });
      mat.uniforms.uFog = { value: 0.0009 + k * 0.0006 };
      const m = new THREE.Mesh(rg, mat);
      m.frustumCulled = false;
      this.ridges.push(m);
      this.scene.add(m);
    }
  }

  // ---------------------------------------------------------------- Dorf am Fluss, Brücken, Windräder
  private buildTown() {
    const roof = (w: number, h: number, d: number, y: number) => {
      const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0.08 * w, h), new THREE.Vector2(-0.08 * w, h)]);
      return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, y, -d / 2);
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const windows = (w: number, d: number, rows: number, y0: number) => {
      const out: { g: THREE.BufferGeometry; part: number }[] = [];
      for (let r = 0; r < rows; r++)
        for (const x of [-0.25, 0.25]) {
          out.push({ g: box(w * 0.17, 1.5, 0.14, x * w, y0 + r * 3, d / 2), part: 2 }, { g: box(w * 0.17, 1.5, 0.14, x * w, y0 + r * 3, -d / 2), part: 2 });
          out.push({ g: box(0.14, 1.5, d * 0.17, w / 2, y0 + r * 3, x * d), part: 2 }, { g: box(0.14, 1.5, d * 0.17, -w / 2, y0 + r * 3, x * d), part: 2 });
        }
      return out;
    };
    const house = merge([{ g: box(6, 7, 7, 0, 3, 0) }, { g: roof(7.6, 4.4, 8.4, 6.4), part: 1 }, { g: box(1, 3, 1, 1.8, 9.2, 1.6), part: 3 }, ...windows(6, 7, 2, 2)]);
    const tall = merge([{ g: box(5, 13, 5, 0, 6, 0) }, { g: new THREE.ConeGeometry(4.4, 7, 4).rotateY(Math.PI / 4).translate(0, 16, 0), part: 1 }, ...windows(5, 5, 4, 2)]);
    const mat = () => wash(this.shared, { slots: [4, 5, 6, 7], grad: 0.55 });
    const r = rng(11);
    const place = (n: number, z0: number, z1: number, near: number, spread: number) => {
      const out: THREE.Matrix4[] = [];
      for (let i = 0; i < n; i++) {
        const z = z0 + (z1 - z0) * ((i + r() * 0.8) / n);
        const s = i % 2 ? 1 : -1;
        const x = river(z) + s * (near + r() * spread);
        const k = 0.75 + r() * 0.55;
        out.push(new THREE.Matrix4().compose(new THREE.Vector3(x, ground(x, z) - 0.6, z), q4.setFromEuler(eul.set((r() - 0.5) * 0.05, (r() - 0.5) * 0.8 + (r() < 0.5 ? Math.PI / 2 : 0), (r() - 0.5) * 0.07)).clone(), new THREE.Vector3(k, k * (0.85 + r() * 0.5), k)));
      }
      return out;
    };
    const fill = (g: THREE.BufferGeometry, list: THREE.Matrix4[]) => {
      const m = this.inst(g, mat(), list.length);
      list.forEach((x, i) => m.setMatrixAt(i, x));
    };
    fill(house, [...place(66, -95, -350, 25, 46), ...place(26, -640, -960, 34, 60)]);
    fill(tall, [...place(18, -100, -340, 27, 40), ...place(9, -680, -930, 40, 50)]);
    // Bogenbrücken; die zweite ist nie fertig geworden
    const bridge = (gap: boolean) => {
      const parts: { g: THREE.BufferGeometry; part?: number }[] = [];
      for (let i = -2; i <= 2; i++) {
        if (gap && (i === 0 || i === 1)) continue;
        const s = new THREE.Shape([new THREE.Vector2(-7, -9), new THREE.Vector2(-7, 5), new THREE.Vector2(7, 5), new THREE.Vector2(7, -9), new THREE.Vector2(5.2, -9)]);
        s.absarc(0, -4, 5.2, 0, Math.PI, false);
        s.lineTo(-5.2, -9);
        parts.push({ g: new THREE.ExtrudeGeometry(s, { depth: 6, bevelEnabled: false }).translate(i * 14, 0, -3) });
        parts.push({ g: box(14, 1.2, 0.7, i * 14, 5.6, 3), part: 1 }, { g: box(14, 1.2, 0.7, i * 14, 5.6, -3), part: 1 });
      }
      return merge(parts);
    };
    for (const [z, gap] of [[-235, false], [-500, true], [-860, false]] as const) {
      const b = new THREE.Mesh(bridge(gap), wash(this.shared, { slots: [7, 4], grad: 0.3 }));
      b.position.set(river(z), 7, z);
      this.scene.add(b);
    }
  }

  // ---------------------------------------------------------------- Bäume, Blüten, Baum am Ziel
  private crown(seed: number, slot = 0) {
    const r = rng(seed);
    const parts: { g: THREE.BufferGeometry; part?: number }[] = [{ g: new THREE.CylinderGeometry(0.22, 0.5, 4.4, 7).translate(0, 1.6, 0), part: 1 }];
    for (let i = 0; i < 6; i++) {
      const s = 1.3 + r() * 1.1;
      parts.push({ g: new THREE.IcosahedronGeometry(s, 2).scale(1.1, 0.85, 1.1).translate((r() - 0.5) * 3.2, 4 + r() * 2.6, (r() - 0.5) * 3.2), part: slot });
    }
    return merge(parts);
  }

  private buildNature() {
    const r = rng(23);
    const spots = (n: number, z0: number, z1: number, near: number, far: number) => {
      const o: THREE.Vector3[] = [];
      while (o.length < n) {
        const z = z0 + (z1 - z0) * r();
        const x = river(z) + (r() < 0.5 ? -1 : 1) * (near + (far - near) * r() * r());
        if (Math.hypot(x - END_POS.x, z - END_POS.z) < 60) continue;
        o.push(new THREE.Vector3(x, ground(x, z) - 0.3, z));
      }
      return o;
    };
    const put = (g: THREE.BufferGeometry, mat: THREE.Material, pts: THREE.Vector3[], lo: number, hi: number) => {
      const m = this.inst(g, mat, pts.length);
      pts.forEach((p, i) => {
        const s = lo + (hi - lo) * r();
        m.setMatrixAt(i, m4.compose(p, q4.setFromEuler(eul.set(0, r() * 6.3, 0)), v1.set(s, s * (0.85 + r() * 0.4), s)));
      });
    };
    const leaf = () => wash(this.shared, { slots: [3, 6], grad: 0.5, dissolve: 0.7, sway: 0.5 });
    put(this.crown(1), leaf(), spots(170, 40, -1230, 24, 170), 0.9, 2.1);
    put(this.crown(2), leaf(), spots(150, 40, -1230, 20, 120), 0.7, 1.5);
    // Zypressen als schnelle Tupfer
    const cyp = merge([{ g: new THREE.SphereGeometry(1, 12, 10).scale(1, 4.2, 1).translate(0, 4, 0) }]);
    put(cyp, wash(this.shared, { slots: [2], grad: 0.35, dissolve: 0.5, sway: 0.3 }), spots(120, 20, -1200, 22, 140), 0.8, 1.8);
    // Riesenblüten: gehen in der Energie-Welt mit der Farbwelle auf
    const petals: { g: THREE.BufferGeometry; part?: number }[] = [{ g: new THREE.CylinderGeometry(0.12, 0.2, 7, 6).translate(0, 3.5, 0), part: 1 }, { g: new THREE.SphereGeometry(0.7, 12, 8).scale(1, 0.6, 1).translate(0, 7.3, 0), part: 2 }];
    for (let i = 0; i < 6; i++) petals.push({ g: new THREE.SphereGeometry(1, 12, 8).scale(0.75, 0.16, 1.45).rotateX(-0.35).translate(0, 7.4, 1.5).rotateY((i / 6) * Math.PI * 2) });
    put(merge(petals), wash(this.shared, { slots: [5, 3, 7], grad: 0.35, grow: 1, sway: 0.6 }), spots(230, -610, -1010, 17, 100), 0.9, 2.6);
    // Baum am Ziel: der einzige Akzent im Weiß
    const tree = new THREE.Mesh(this.bigTree(), wash(this.shared, { slots: [5, 6], grad: 0.35, dissolve: 0.6 }));
    tree.position.set(END_POS.x - 7.5, ground(END_POS.x - 7.5, END_POS.z - 5) - 0.5, END_POS.z - 5);
    this.scene.add(tree);
    this.leaves = this.inst(new THREE.CircleGeometry(0.17, 5).scale(1, 0.6, 1), wash(this.shared, { slots: [5], flat: 0.8, grad: 0, double: true, protect: 0.5 }), 70);
    this.leafP = Array.from({ length: 70 }, () => ({ p: new THREE.Vector3(tree.position.x + (r() - 0.5) * 24, tree.position.y + r() * 14, tree.position.z + (r() - 0.5) * 22), s: r() * 10 }));
    // Stein, auf dem Tinto sitzt
    const stone = new THREE.Mesh(merge([{ g: new THREE.IcosahedronGeometry(1.25, 2).scale(1.35, 0.72, 1.05) }]), wash(this.shared, { slots: [2], grad: 0.5, protect: 0.4 }));
    stone.position.set(END_POS.x, END_POS.y - 1.42, END_POS.z);
    this.scene.add(stone);
  }

  private bigTree() {
    const r = rng(5);
    const parts: { g: THREE.BufferGeometry; part?: number }[] = [];
    const limb = (a: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, depth: number) => {
      const b = a.clone().addScaledVector(d, len);
      const g = new THREE.CylinderGeometry(rad * 0.62, rad, len, 8).translate(0, len / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).translate(a.x, a.y, a.z);
      parts.push({ g, part: 1 });
      if (depth === 0) {
        const s = 1.5 + r() * 1.1;
        parts.push({ g: new THREE.IcosahedronGeometry(s, 2).scale(1.25, 0.75, 1.25).translate(b.x, b.y, b.z) });
        return;
      }
      for (let i = 0, n = depth === 3 ? 3 : 2; i < n; i++) {
        const nd = d.clone().add(new THREE.Vector3((r() - 0.5) * 1.5, r() * 0.35, (r() - 0.5) * 1.5)).normalize();
        limb(b, nd, len * (0.66 + r() * 0.15), rad * 0.62, depth - 1);
      }
    };
    limb(new THREE.Vector3(), new THREE.Vector3(0.12, 1, 0.05).normalize(), 4.6, 0.75, 3);
    return merge(parts);
  }

  // ---------------------------------------------------------------- Wolken, Vögel, Drachen, Wal
  private buildSky() {
    const r = rng(31);
    const puff = (seed: number) => {
      const q = rng(seed);
      return merge(Array.from({ length: 8 }, (_, i) => ({ g: new THREE.IcosahedronGeometry(3 + q() * 3.4, 3).scale(1.5, 0.75, 1).translate((i - 3.5) * 3 + q() * 2, q() * 3.4, (q() - 0.5) * 6) })));
    };
    const list: [THREE.Vector3, number][] = [];
    // Schicht, durch die Tinto aus Akt 1 herunterkommt
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.3;
      const d = 11 + r() * 95;
      list.push([new THREE.Vector3(Math.cos(a) * d, 96 + r() * 92, 5 + Math.sin(a) * d), 0.8 + r() * 1.7]);
    }
    for (let i = 0; i < 80; i++) list.push([new THREE.Vector3((r() < 0.5 ? -1 : 1) * (38 + r() * 250), 62 + r() * 85, 10 - r() * 1350), 1 + r() * 3]);
    // Sturmwand vor dem Durchbruch, mit einer Lücke genau in der Flugbahn
    for (let i = 0; i < 54; i++) {
      const a = (i / 54) * Math.PI * 2;
      const R = 13 + (i % 3) * 13 + r() * 6;
      list.push([new THREE.Vector3(Math.cos(a) * R * 1.6, 25 + Math.sin(a) * R, -608 - r() * 14), 0.9 + (i % 3) * 0.6]);
    }
    for (const s of [0, 1]) {
      const mine = list.filter((_, i) => i % 2 === s);
      const m = this.inst(puff(80 + s), wash(this.shared, { slots: [7], grad: 0.6, dissolve: 0.95 }), mine.length);
      mine.forEach(([p, k], i) => m.setMatrixAt(i, m4.compose(p, q4.setFromEuler(eul.set(0, r() * 6.3, 0)), v1.set(k, k * 0.85, k))));
    }
    // Vögel: zwei Flügel, Schlag über die Instanz-Skalierung
    const wing = new THREE.BufferGeometry();
    wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.35, 0, 0, 0.35, 1.7, 0.75, 0.3, 0, 0, 0.35, 0, 0, -0.35, -1.7, 0.75, 0.3], 3));
    wing.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
    wing.computeVertexNormals();
    this.birds = this.inst(merge([{ g: wing }]), wash(this.shared, { slots: [6], flat: 1, grad: 0, double: true, protect: 0.3 }), 26);
    // Papierdrachen über dem Dorf
    for (let i = 0; i < 7; i++) {
      const g = new THREE.Group();
      const s = new THREE.Shape([new THREE.Vector2(0, 2.2), new THREE.Vector2(1.4, 0.4), new THREE.Vector2(0, -2.4), new THREE.Vector2(-1.4, 0.4)]);
      const parts: { g: THREE.BufferGeometry; part?: number }[] = [{ g: new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }) }];
      for (let k = 1; k < 7; k++) parts.push({ g: new THREE.BoxGeometry(0.7, 0.32, 0.05).rotateZ((k % 2 ? 1 : -1) * 0.5).translate(Math.sin(k) * 0.35, -2.4 - k * 0.85, 0), part: 1 });
      g.add(new THREE.Mesh(merge(parts), wash(this.shared, { slots: i % 2 ? [5, 7] : [7, 5], flat: 0.7, grad: 0.3, double: true, protect: 0.35 })));
      g.position.set((i % 2 ? 1 : -1) * (13 + r() * 17), 34 + r() * 17, -120 - i * 34);
      g.userData.y = g.position.y;
      this.kites.push(g);
      this.scene.add(g);
    }
    this.buildWhale();
  }

  private buildWhale() {
    this.whale = new THREE.Group();
    // Körper als Drehform entlang der Z-Achse: Kopf bei -Z, Schwanz bei +Z
    const pts = [[0.01, -17], [3.2, -16], [5.9, -12], [7.2, -5], [6.9, 3], [5, 13], [2.8, 23], [1.2, 32], [0.5, 37]].map(([a, b]) => new THREE.Vector2(a, b));
    const sm = new THREE.SplineCurve(pts).getPoints(48).map((p) => new THREE.Vector2(Math.max(0.01, p.x), p.y));
    const body = new THREE.LatheGeometry(sm, 36).rotateX(Math.PI / 2);
    const bp = body.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) if (bp.getY(i) < 0) bp.setY(i, bp.getY(i) * 0.78);
    body.computeVertexNormals();
    const leafShape = (len: number, w: number) => {
      const s = new THREE.Shape();
      s.moveTo(0, -w / 2);
      s.quadraticCurveTo(len * 0.6, -w * 0.62, len, w * 0.75);
      s.quadraticCurveTo(len * 0.45, w * 0.42, 0, w / 2);
      return new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.25, bevelSegments: 2, curveSegments: 12 }).rotateX(Math.PI / 2);
    };
    const fin = (s: number) => leafShape(15, 5).rotateZ(-0.32).applyMatrix4(new THREE.Matrix4().makeScale(s, 1, 1)).translate(s * 5.4, -2.4, -6);
    const fluke = (s: number) => leafShape(9, 4.4).applyMatrix4(new THREE.Matrix4().makeScale(s, 1, 1)).translate(0, 0, 36);
    const eyes = [-1, 1].map((s) => ({ g: new THREE.SphereGeometry(0.5, 12, 10).translate(s * 5.75, -0.9, -10.6), part: 2 }));
    const g = merge([{ g: body }, { g: fin(1), part: 1 }, { g: fin(-1), part: 1 }, { g: fluke(1), part: 1 }, { g: fluke(-1), part: 1 }, ...eyes]);
    // Bauch hell, Rücken satt
    const gr = g.attributes.aGrad as THREE.BufferAttribute;
    const pa = g.attributes.aPart as THREE.BufferAttribute;
    for (let i = 0; i < gr.count; i++) gr.setX(i, pa.getX(i) === 0 ? 1 - gr.getX(i) : 0.25);
    const mat = wash(this.shared, { slots: [0, 2, 6], grad: 1, swim: 1, double: true, protect: 0.12 });
    mat.uniforms.uFog = { value: 0.0012 };
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    this.whale.add(m);
    this.scene.add(this.whale);
  }

  // ---------------------------------------------------------------- Skizzenblätter, Boote, Regen, Farbtropfen
  private sheetTexture(text: string, seed: number) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 360;
    const g = c.getContext("2d")!;
    const r = rng(seed);
    g.fillStyle = "#fbf6ea";
    g.fillRect(0, 0, 512, 360);
    g.strokeStyle = "rgba(90,100,170,.55)";
    g.lineWidth = 4;
    // angefangene Skizze: Fensterrahmen und Kästchen, nicht zu Ende gezeichnet
    const wob = () => (r() - 0.5) * 7;
    const line = (x0: number, y0: number, x1: number, y1: number) => {
      g.beginPath();
      g.moveTo(x0 + wob(), y0 + wob());
      g.quadraticCurveTo((x0 + x1) / 2 + wob(), (y0 + y1) / 2 + wob(), x1 + wob(), y1 + wob());
      g.stroke();
    };
    line(50, 40, 462, 40);
    line(50, 40, 50, 210);
    line(50, 78, 380, 78);
    line(462, 40, 462, 40 + r() * 170);
    for (let i = 0; i < 3; i++) {
      const x = 74 + i * 124;
      line(x, 104, x + 92, 104);
      line(x, 104, x, 178);
      if (r() < 0.6) line(x + 92, 104, x + 92, 178);
    }
    g.fillStyle = "#33305f";
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = 62;
    do g.font = `italic 700 ${size--}px Georgia, serif`;
    while (g.measureText(text).width > 440);
    g.fillText(text, 256, 274);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  }

  private buildStory() {
    const r = rng(57);
    IDEAS.forEach((name, i) => {
      const g = new THREE.PlaneGeometry(6.6, 4.6, 14, 10);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 0.75 + i) * 0.32 + p.getY(k) ** 2 * 0.045);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, wash(this.shared, { fixed: ["#fbf6ea"], map: this.sheetTexture(name, 300 + i), protect: 0.9, grad: 0, flat: 0.65, double: true }));
      const t = 22.6 + i * 1.32;
      curve(PATH, t, buf);
      const s = i % 2 ? 1 : -1;
      const base = new THREE.Vector3(buf[0] + s * (5.4 + r() * 3.4), buf[1] + (r() - 0.35) * 4.5, buf[2]);
      this.sheets.push({ m, base, s: r() * 9 });
      this.scene.add(m);
    });
    // Papierboote auf dem Fluss
    const hull = new THREE.BufferGeometry();
    const V = [[-3, 1.2, 0], [3, 1.2, 0], [0, 0, 0.9], [0, 0, -0.9], [-1.5, 0, 0], [1.5, 0, 0], [0, 2.9, 0], [-1.1, 0.7, 0.55], [1.1, 0.7, 0.55], [-1.1, 0.7, -0.55], [1.1, 0.7, -0.55]];
    const F = [[0, 4, 7], [7, 4, 2], [7, 2, 8], [8, 2, 5], [8, 5, 1], [0, 9, 4], [9, 3, 4], [9, 10, 3], [10, 5, 3], [10, 1, 5], [6, 7, 8], [6, 10, 9]];
    hull.setAttribute("position", new THREE.Float32BufferAttribute(F.flat().flatMap((i) => V[i]), 3));
    hull.computeVertexNormals();
    const boatG = merge([{ g: hull }]);
    for (let i = 0; i < 9; i++) {
      const b = new THREE.Mesh(boatG, wash(this.shared, { slots: [i % 3 ? 7 : 5], grad: 0.2, double: true, protect: 0.3 }));
      b.userData = { z: -170 - i * 108 - r() * 30, o: (r() - 0.5) * 12, p: r() * 6 };
      this.boats.push(b);
      this.scene.add(b);
    }
    this.rain = this.inst(new THREE.BoxGeometry(0.035, 2.6, 0.035), wash(this.shared, { slots: [7], flat: 1, grad: 0, protect: 0.2 }), 420);
    this.rainP = Array.from({ length: 420 }, () => new THREE.Vector3((r() - 0.5) * 70, r() * 46, (r() - 0.5) * 90));
    this.blobs = this.inst(new THREE.IcosahedronGeometry(1, 2), wash(this.shared, { slots: [5], flat: 0.4, grad: 0.2, protect: 0.4 }), 90);
    this.blobP = Array.from({ length: 90 }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, life: 0 }));
    // Schwebende Farbtropfen zum Einsammeln
    const dropG = merge([{ g: new THREE.LatheGeometry([[0.001, -1], [0.55, -0.85], [0.86, -0.35], [0.8, 0.12], [0.48, 0.7], [0.16, 1.35], [0.001, 1.75]].map(([a, b]) => new THREE.Vector2(a, b)), 24) }]);
    [9, 11.2, 13.6, 16, 18.2, 38.8, 40.6, 42.4, 44.4, 46.4, 48.6, 53.5, 55.5].forEach((t, i) => {
      const c = DROP_COLORS[i % DROP_COLORS.length];
      const m = new THREE.Mesh(dropG, wash(this.shared, { fixed: [c], grad: 0.45, protect: 0.6, flat: 0.3 }));
      this.drops.push({ mesh: m, t, off: new THREE.Vector2(Math.sin(i * 2.1) * 6.5, Math.cos(i * 1.7) * 2.6), hit: false, color: hex(c) });
      this.scene.add(m);
    });
  }

  // ---------------------------------------------------------------- Ablauf
  reset() {
    this.t = 0;
    this.clock = 0;
    this.mood = 0;
    this.landed = this.ended = this.freeMood = false;
    this.off.set(0, 0);
    this.vel.set(0, 0);
    this.steer.set(0, 0);
    this.splat = 1;
    this.front.t = 99;
    const c = MOODS[0].colors.map(hex);
    (this.shared.uPalA.value as THREE.Vector3[]).forEach((v, i) => v.copy(c[i]));
    (this.shared.uPalB.value as THREE.Vector3[]).forEach((v, i) => v.copy(c[i]));
    this.shared.uFrontR.value = 0;
    this.shared.uBloomR.value = 0;
    this.stains.forEach((s) => (s.t = 99));
    this.blobP.forEach((b) => (b.life = 0));
    this.drops.forEach((d) => (d.hit = false));
    const m = MOODS[0];
    Object.assign(this.look, { bleed: m.bleed, drip: m.drip, gran: m.gran, ink: m.ink, edge: m.edge, storm: m.storm });
    this.place();
    this.prev.copy(this.pos);
    this.pose(0);
    this.tinto.snap();
  }

  /** Neue Stimmung: Farbwelle startet bei Tinto und läuft durch die ganze Welt */
  setMood(i: number, free = false) {
    if (i === this.mood) return;
    if (free) this.freeMood = true;
    const A = this.shared.uPalA.value as THREE.Vector3[];
    const B = this.shared.uPalB.value as THREE.Vector3[];
    A.forEach((v, k) => v.copy(B[k]));
    MOODS[i].colors.map(hex).forEach((v, k) => B[k].copy(v));
    this.mood = i;
    this.front.t = 0;
    (this.shared.uFrontC.value as THREE.Vector3).copy(this.pos);
    this.shared.uFrontR.value = 0;
    if (i === 2) (this.shared.uBloomC.value as THREE.Vector3).copy(this.pos);
    this.splat = 0;
    this.burst(this.pos, 34, 13);
    this.onEvent({ type: "mood", index: i });
  }

  private burst(at: THREE.Vector3, n: number, power: number) {
    for (const b of this.blobP) {
      if (b.life > 0) continue;
      if (n-- <= 0) break;
      b.p.copy(at);
      b.v.set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(power * (0.4 + Math.random()));
      b.v.z -= 14;
      b.s = 0.06 + Math.random() ** 2 * 0.26;
      b.life = 1;
    }
  }

  private place() {
    curve(PATH, Math.min(this.t, LAND), buf);
    this.pos.set(buf[0] + this.off.x, buf[1] + this.off.y, buf[2]);
  }

  private pose(dt: number) {
    const t = this.t;
    let i = 0;
    while (i < POSE_AT.length - 2 && t > POSE_AT[i + 1][0]) i++;
    const a = POSES[POSE_AT[i][1]];
    const b = POSES[POSE_AT[i + 1][1]];
    const k = smooth(POSE_AT[i][0], POSE_AT[i + 1][0], t);
    const L = THREE.MathUtils.lerp;
    const c = this.clock;
    const air = t < LAND ? 1 : 0;
    const wob = Math.sin(c * 1.9) * 0.07 * air;
    const kick = Math.sin(c * 4.2) * 0.2 * air * (t > 4 ? 1 : 0.5);
    const shiver = this.mood === 1 && t > 23 && t < 34 ? Math.sin(c * 31) * 0.025 : 0;
    const swing = t > LAND + 1.4 ? Math.sin(c * 2.1) * 0.28 : 0;
    // Durchbruch: eine ganze Schraube
    const spin = smooth(35.6, 37.4, t) * Math.PI * 2 + (t < 5 ? (1 - smooth(0, 5, t)) * 3 : 0);
    // kurz vor der Landung einmal zur Kamera schauen
    const glance = smooth(LAND + 2.4, LAND + 3, t) * (0.75 + Math.sin(c * 0.5) * 0.2);
    const pose: Pose = {
      pitch: L(a.pitch, b.pitch, k) + wob + this.vel.y * 0.018,
      roll: spin * (t > 37.4 ? 0 : 1) - this.vel.x * 0.035 + shiver,
      yaw: -this.vel.x * 0.02 - smooth(LAND - 2, LAND + 1.6, t) * 1.9,
      crouch: L(a.crouch, b.crouch, k),
      armL: [L(a.armL[0], b.armL[0], k) + Math.sin(c * 2.7) * 0.09, L(a.armL[1], b.armL[1], k) + wob * 1.6 + this.vel.x * 0.02],
      armR: [L(a.armR[0], b.armR[0], k) + Math.sin(c * 2.7 + 1) * 0.09, L(a.armR[1], b.armR[1], k) + wob * 1.6 - this.vel.x * 0.02],
      legL: L(a.legL, b.legL, k) + kick + swing,
      legR: L(a.legR, b.legR, k) - kick - swing,
      headX: L(a.headX, b.headX, k) + Math.sin(c * 1.2) * 0.05,
      headY: Math.sin(c * 0.55) * 0.22 * air + glance * 0.4,
    };
    this.tinto.root.position.copy(this.pos);
    this.tinto.apply(pose, 0.25 + 0.75 * air);
    if (this.stains.every((s) => s.t > 1)) this.tinto.face = this.freeMood ? (["staunen", "traurig", "froh", "ruhig"] as const)[this.mood] : FACES.filter(([ft]) => t >= ft).pop()![1];
    if (dt > 0) {
      v1.subVectors(this.pos, this.prev).divideScalar(dt);
      this.tinto.trailWidth = [0.5, 0.22, 1.15, 0.4][this.mood] * smooth(4, 7, t) * (1 - smooth(LAND - 2, LAND, t));
      v2.set(this.mood === 1 ? 9 : 2, 0, 0).addScaledVector(v1, -1.1);
      if (t > LAND) v2.set(7, 5, 3);
      this.tinto.update(dt, c, v2, this.camera.position);
    }
  }

  step(dt: number) {
    const S = this.shared;
    this.clock += dt;
    this.t += dt;
    const t = this.t;
    S.uTime.value = this.clock;
    if (!this.freeMood) {
      const want = MOOD_AT.filter((x) => t >= x).length - 1;
      if (want > this.mood) this.setMood(want);
    }
    // Steuerung: weiche Feder, vor Durchbruch und Landung führt die Regie
    const free = smooth(6, 9, t) * (1 - smooth(LAND - 7, LAND - 2, t)) * (1 - 0.8 * smooth(32, 34.5, t) * (1 - smooth(36, 38, t)));
    this.vel.x += ((this.steer.x * 9 * free - this.off.x) * 5 - this.vel.x * 3.4) * dt;
    this.vel.y += ((this.steer.y * 4.5 * free - this.off.y) * 5 - this.vel.y * 3.4) * dt;
    this.off.addScaledVector(this.vel, dt);
    this.prev.copy(this.pos);
    this.place();
    this.pose(dt);

    // Farbwelle und Aquarell-Werte
    this.front.t += dt;
    const f = Math.min(1, this.front.t / (this.mood === 2 ? 2.6 : 6)); // der Durchbruch ist schnell
    if (this.front.t < 90) S.uFrontR.value = 2 + 1500 * f * f * f + 90 * f;
    if (t > MOOD_AT[2] || this.mood === 2) S.uBloomR.value = Math.max(S.uBloomR.value as number, Math.min(700, (this.mood === 2 ? this.front.t : 9) * 85));
    const m = MOODS[this.mood];
    const e = 1 - Math.exp(-dt * 0.9);
    this.look.bleed += (m.bleed - this.look.bleed) * e;
    this.look.drip += (m.drip - this.look.drip) * e;
    this.look.gran += (m.gran - this.look.gran) * e;
    this.look.ink += (m.ink - this.look.ink) * e;
    this.look.edge += (m.edge - this.look.edge) * e;
    this.look.storm += (m.storm - this.look.storm) * e;
    S.uFog.value += (m.fog - (S.uFog.value as number)) * e;
    this.sky.uniforms.uStorm.value = this.look.storm;
    this.splat = Math.min(1, this.splat + dt / 3.2);

    this.camera.position.set(0, 0, 0);
    this.moveCamera(t);
    this.animate(dt, t);

    if (!this.landed && t > LAND) {
      this.landed = true;
      this.burst(v1.copy(this.pos).setY(this.pos.y - 1), 16, 5);
      this.onEvent({ type: "land" });
    }
    if (!this.ended && t > END) {
      this.ended = true;
      this.onEvent({ type: "end" });
    }
  }

  private moveCamera(t: number) {
    const c = curve(CAM, Math.min(t, END), buf);
    // Kamera folgt der Lenkung nur zum Teil, dadurch bewegt sich Tinto im Bild
    const cx = this.pos.x - this.off.x * 0.45;
    const cy = this.pos.y - this.off.y * 0.45;
    const breathe = Math.sin(this.clock * 0.35) * 0.25;
    this.camera.position.set(cx + c[0] + breathe, cy + c[1] + Math.sin(this.clock * 0.5) * 0.15, this.pos.z + c[2]);
    const gy = ground(this.camera.position.x, this.camera.position.z) + 1.2;
    if (this.camera.position.y < gy) this.camera.position.y = gy;
    this.lookAt.set(cx + c[3], cy + c[4], this.pos.z + c[5]);
    // Hochformat: Tinto höher ins Bild rücken, unten steht der Text
    if (this.camera.aspect < 1) this.lookAt.y -= 1.6 * smooth(6, 9, t) + 2.6 * smooth(LAND, END, t);
    // Übergabe aus Akt 1: Kamera schaut erst senkrecht nach unten
    const down = 1 - smooth(1.5, 5.5, t);
    this.camera.up.set(0, 1 - down, -down - 0.001).normalize();
    // Hochformat: weiter aufziehen, damit Tinto und die Welt ins Bild passen
    const wide = this.camera.aspect < 1 ? 1 + (1 - this.camera.aspect) * 0.6 : 1;
    this.camera.fov = Math.min(80, c[6] * wide);
    this.camera.lookAt(this.lookAt);
    if (this.mood === 2 && this.front.t < 1.6) this.camera.rotateZ(Math.sin(this.clock * 38) * 0.006 * (1.6 - this.front.t));
    this.camera.updateProjectionMatrix();
  }

  private animate(dt: number, t: number) {
    const c = this.clock;
    const S = this.shared;
    this.ridges.forEach((m, k) => m.position.set(this.camera.position.x * 0.8, 0, this.camera.position.z - 40 + k * 10));
    // Vögel ziehen in einem lockeren Keil mit; im Regen sind sie weg
    const away = smooth(20, 24, t) * (1 - smooth(36, 40, t)) * 120;
    for (let i = 0; i < 26; i++) {
      const row = Math.ceil(i / 2);
      const s = i % 2 ? 1 : -1;
      const flap = Math.sin(c * (6 + (i % 5) * 0.5) + i * 1.3);
      v1.set(this.pos.x - 16 + s * row * 2.3 + Math.sin(c * 0.4 + i) * 1.4, 47 + Math.sin(c * 0.6 + i * 2) * 1.6 + away, this.pos.z - 58 + row * 2.6 + Math.sin(c * 0.3) * 10);
      m4.compose(v1, q4.identity(), v2.set(1, 0.25 + flap * 1.1, 1));
      this.birds.setMatrixAt(i, m4);
    }
    this.birds.instanceMatrix.needsUpdate = true;
    this.kites.forEach((k, i) => {
      k.position.y = k.userData.y + Math.sin(c * 0.9 + i) * 1.6;
      k.rotation.set(-0.35 + Math.sin(c * 1.3 + i) * 0.15, Math.sin(c * 0.7 + i * 2) * 0.4, Math.sin(c * 1.1 + i) * 0.3);
    });
    this.boats.forEach((b) => {
      const z = b.userData.z + c * 0.8;
      b.position.set(river(z) + b.userData.o, 0.1 + Math.sin(c * 1.6 + b.userData.p) * 0.2, z);
      b.rotation.set(0, 1.2 + Math.sin(c * 0.4 + b.userData.p) * 0.3, Math.sin(c * 1.3 + b.userData.p) * 0.12);
      b.scale.setScalar(1.5);
    });
    this.sheets.forEach(({ m, base, s }) => {
      m.position.set(base.x + Math.sin(c * 0.6 + s) * 0.9, base.y + Math.sin(c * 0.8 + s * 2) * 0.7, base.z);
      m.rotation.set(-0.12 + Math.sin(c * 0.9 + s) * 0.16, -base.x * 0.012 + Math.sin(c * 0.5 + s) * 0.22 + (this.camera.position.z < base.z ? Math.PI : 0), Math.sin(c * 0.7 + s) * 0.2);
    });
    // Regen fällt in einem Kasten, der mitwandert
    const wet = this.mood === 1 ? smooth(0.5, 3, this.front.t) : 0;
    this.rain.visible = wet > 0.01;
    if (this.rain.visible) {
      const n = Math.floor(420 * wet);
      this.rain.count = n;
      q4.setFromEuler(eul.set(0, 0, 0.13));
      for (let i = 0; i < n; i++) {
        const p = this.rainP[i];
        p.y -= 42 * dt;
        if (p.y < 0) p.y += 46;
        const wz = ((((p.z - this.pos.z) % 90) + 90) % 90) - 62;
        m4.compose(v1.set(this.pos.x + p.x - p.y * 0.13, this.pos.y - 23 + p.y, this.pos.z + wz), q4, v2.set(1, 0.6 + (i % 5) * 0.2, 1));
        this.rain.setMatrixAt(i, m4);
      }
      this.rain.instanceMatrix.needsUpdate = true;
    }
    // Wolkenwal: taucht nach dem Durchbruch auf und schwimmt eine Weile neben Tinto
    const wk = smooth(37.5, 43.5, t);
    this.whale.visible = t > 37 && t < 58;
    this.whale.position.set(this.pos.x - 52 + wk * 12 + smooth(41, 57, t) * 34, -20 + wk * 78 + Math.sin(c * 0.6) * 2.2 + smooth(49, 57, t) * 26, this.pos.z - 82 - smooth(47, 57, t) * 90);
    this.whale.rotation.set((1 - wk) * 0.85 + Math.sin(c * 0.6) * 0.05, -1.05, Math.sin(c * 0.45) * 0.1 - 0.12);
    // Blätter
    this.leafP.forEach((l, i) => {
      l.p.y -= dt * (0.5 + (i % 4) * 0.15);
      l.p.x += Math.sin(c + l.s) * dt * 0.7 + dt * 0.35;
      const gy = ground(l.p.x, l.p.z);
      if (l.p.y < gy) {
        l.p.y += 13;
        l.p.x -= 8;
      }
      this.leaves.setMatrixAt(i, m4.compose(l.p, q4.setFromEuler(eul.set(c * 1.4 + l.s, l.s, c + l.s)), v2.set(1, 1, 1)));
    });
    this.leaves.instanceMatrix.needsUpdate = true;
    // Farbtropfen: wabbeln; in der Nähe kommen sie Tinto entgegen, bei Berührung platzen sie
    this.drops.forEach((d, i) => {
      if (d.hit) return;
      curve(PATH, d.t, buf);
      d.mesh.visible = t > d.t - 7 && t < d.t + 1.5;
      if (!d.mesh.visible) return;
      const near = 1 - smooth(0.1, 0.7, Math.abs(t - d.t));
      v1.set(buf[0] + d.off.x, buf[1] + d.off.y + Math.sin(c * 1.5 + i) * 0.5, buf[2]);
      if (v1.distanceTo(this.pos) < 7.5) v1.lerp(this.pos, near * 0.6);
      d.mesh.position.copy(v1);
      const j = Math.sin(c * 5 + i * 2) * 0.07;
      d.mesh.scale.set(1 + j, 1 - j, 1 + j);
      if (v1.distanceTo(this.pos) < 2.7) {
        d.hit = true;
        d.mesh.visible = false;
        const k = this.stainNext++ % 6;
        this.stains[k] = { t: 0, max: 26 + Math.random() * 14 };
        (S.uStain.value as THREE.Vector4[])[k].set(this.pos.x, Math.max(6, this.pos.y - 14), this.pos.z - 32, 0);
        (S.uStainC.value as THREE.Vector4[])[k].set(d.color.x, d.color.y, d.color.z, 1);
        this.burst(this.pos, 14, 8);
        this.tinto.face = "froh";
        this.onEvent({ type: "splash", index: i });
      }
    });
    this.drops.forEach((d) => d.hit && (d.mesh.visible = false));
    this.stains.forEach((s, k) => {
      s.t += dt;
      const w = (S.uStain.value as THREE.Vector4[])[k];
      w.w = s.t < 12 ? s.max * (1 - Math.exp(-s.t * 1.5)) : 0;
      (S.uStainC.value as THREE.Vector4[])[k].w = 1 - smooth(5, 11, s.t);
    });
    // Farbspritzer
    this.blobP.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt * 0.75;
        b.v.y -= 11 * dt;
        b.p.addScaledVector(b.v, dt);
      }
      const s = b.life > 0 ? b.s * Math.min(1, b.life * 2.5) : 0;
      this.blobs.setMatrixAt(i, m4.compose(b.p, q4.identity(), v2.set(s, s * 1.25, s)));
    });
    this.blobs.instanceMatrix.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ Ausgabe: Szene malen, verlaufen lassen, auf Papier bringen
export class AquarellRenderer {
  gl: THREE.WebGLRenderer;
  scale = 1;
  private rt: THREE.WebGLRenderTarget;
  private b: THREE.WebGLRenderTarget[];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private qs = new THREE.Scene();
  private qc = new THREE.Camera();
  private blur: THREE.ShaderMaterial;
  paper: THREE.ShaderMaterial;
  private h = 1;

  constructor(canvas: HTMLCanvasElement, private world: AquarellWorld) {
    this.gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace; // Farben sind schon fertig gemischt
    this.gl.setClearColor(0, 0);
    this.rt = new THREE.WebGLRenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType });
    this.rt.textures[1].minFilter = this.rt.textures[1].magFilter = THREE.NearestFilter;
    this.b = [0, 1, 2, 3].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }));
    const mk = (f: string, u: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULL_VERT, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    this.blur = mk(BLUR_FRAG, { tSrc: { value: null }, uDir: { value: new THREE.Vector2() } });
    const v = (value: unknown) => ({ value });
    this.paper = mk(PAPER_FRAG, {
      tCol: v(this.rt.textures[0]), tData: v(this.rt.textures[1]), tBlur: v(this.b[1].texture), tWide: v(this.b[3].texture),
      uNoise: world.shared.uNoise, uPaper: v(paperTexture()), uRes: v(new THREE.Vector2()), uTime: world.shared.uTime,
      uBleed: v(0), uDrip: v(0), uGran: v(0), uInk: v(0), uEdge: v(0), uSplat: v(0), uTear: v(0), uSheet: v(0), uPaint: v(0),
      uInkC: v(new THREE.Vector3(0.17, 0.13, 0.22)), uSplatC: v(new THREE.Vector3()),
    });
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
  }

  resize(cssW: number, cssH: number, dpr: number) {
    this.gl.setPixelRatio(dpr * this.scale);
    this.gl.setSize(cssW, cssH, false);
    const s = this.gl.getDrawingBufferSize(new THREE.Vector2());
    this.h = s.y;
    this.rt.setSize(s.x, s.y);
    this.b.forEach((t, i) => t.setSize(Math.ceil(s.x / (i < 2 ? 2 : 6)), Math.ceil(s.y / (i < 2 ? 2 : 6))));
    this.paper.uniforms.uRes.value.set(s.x, s.y);
    this.world.camera.aspect = cssW / cssH;
    this.world.camera.updateProjectionMatrix();
  }

  private pass(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.gl.setRenderTarget(to);
    this.gl.render(this.qs, this.qc);
  }

  render() {
    const W = this.world;
    this.gl.setRenderTarget(this.rt);
    this.gl.clear();
    this.gl.render(W.scene, W.camera);
    const blur = (src: THREE.Texture, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, r: number) => {
      const u = this.blur.uniforms;
      u.tSrc.value = src;
      u.uDir.value.set(r / a.width, 0);
      this.pass(this.blur, a);
      u.tSrc.value = a.texture;
      u.uDir.value.set(0, r / a.height);
      this.pass(this.blur, b);
    };
    const k = this.h / 1080;
    blur(this.rt.textures[0], this.b[0], this.b[1], 1.3 * k);
    blur(this.b[1].texture, this.b[2], this.b[3], 1.5 * Math.max(k, 0.6));
    const u = this.paper.uniforms;
    const L = W.look;
    u.uBleed.value = L.bleed;
    u.uDrip.value = L.drip;
    u.uGran.value = L.gran;
    u.uInk.value = L.ink;
    u.uEdge.value = L.edge;
    u.uSplat.value = W.splat >= 1 ? 0 : W.splat;
    (u.uSplatC.value as THREE.Vector3).copy((W.shared.uPalB.value as THREE.Vector3[])[5]);
    // Übergang: nasses Blatt breitet sich über Akt 1 aus, kurz danach läuft die Farbe hinein
    u.uSheet.value = smooth(0, 1.7, W.t) * 1.35;
    u.uPaint.value = smooth(0.7, 4.6, W.t) * 1.35;
    u.uTear.value = smooth(END + 0.5, END + 2.5, W.t);
    this.pass(this.paper, null);
  }

  dispose() {
    this.rt.dispose();
    this.b.forEach((t) => t.dispose());
    this.world.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.ShaderMaterial).uniforms?.uMap?.value?.dispose();
      (m.material as THREE.Material).dispose();
    });
    (this.world.shared.uNoise.value as THREE.Texture).dispose();
    (this.paper.uniforms.uPaper.value as THREE.Texture).dispose();
    this.paper.dispose();
    this.blur.dispose();
    this.gl.dispose();
  }
}
