"use client";
import { Html } from "@react-three/drei";
import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { brickGeometry, rng } from "@/lib/bricks";
import { SCREENS, screenCells, screenMaterial, tileGeometry } from "@/lib/screenBricks";
import { emberTexture } from "@/lib/textures";

// Tiefen in mm (negativ = unter der Platte)
export const SHAFT_DEPTH = 1400;
export const SHAFT_R = 62;
const IDEAS_FROM = -1700;
const IDEAS_TO = -4700;
export const PROJECT_Y = [-5600, -7400];
export const CLOUD_Y = -8900;
export const END_Y = -8960;
const IDEA_COUNT = 39;
const STREAKS = 90;
const EMBERS = 520;
const BEAMS_PER = 3;

const IDEA_COLORS = ["#e5533d", "#f2b632", "#3a6fd8", "#46b35a", "#f4f1ea", "#a35bd6", "#f28c28", "#2b2f3a"];
// Unfertige Projekte und Ideen aus der Projektliste (Abschnitt B)
const IDEA_NAMES = [
  "Avocado at Law", "Discord Helper", "KI-Ideen-Bewerter", "IdeenHub", "Manim Studio",
  "Excel Formel Retter", "KI-Antwort-Verifizierer", "Viele WebApps", "Pfotennotruf",
  "Perry Rat", "Quizelt", "MediaStack Regler", "weltraum-shader",
]

type Idea = {
  pos: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  vel: THREE.Vector3;
  bricks: { off: THREE.Vector3; rotY: number; color: THREE.Color; ghost: boolean }[];
  beams: { off: THREE.Vector3; rot: THREE.Euler; len: number }[];
  label?: string;
  hit: boolean;
};

type Shard = { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; spin: THREE.Vector3 };
type ProjectState = { center: THREE.Vector3; shattered: boolean; shards: Shard[]; brick: number; brickified: boolean };

export type FallEvent = { type: "bonk" } | { type: "brickify" } | { type: "shatter"; title: string };
export type FallWorldHandle = {
  update: (fig: THREE.Vector3, dt: number, active: boolean, emit: (e: FallEvent) => void) => void;
  reset: () => void;
};

const m4 = new THREE.Matrix4();
const m4b = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const one = new THREE.Vector3(1, 1, 1);
const tmp = new THREE.Vector3();

function makeIdeas(): Idea[] {
  const r = rng(42);
  const ideas: Idea[] = [];
  for (let i = 0; i < IDEA_COUNT; i++) {
    const y = IDEAS_FROM + (IDEAS_TO - IDEAS_FROM) * (i / IDEA_COUNT) - r() * 60;
    const a = r() * Math.PI * 2;
    const rad = 40 + r() * 170;
    const n = 3 + Math.floor(r() * 5);
    const bricks: Idea["bricks"] = [];
    for (let b = 0; b < n; b++) {
      bricks.push({
        off: new THREE.Vector3((Math.floor(r() * 3) - 1) * 16, Math.floor(r() * 3) * 9.6, (Math.floor(r() * 3) - 1) * 8),
        rotY: r() < 0.5 ? 0 : Math.PI / 2,
        color: new THREE.Color(IDEA_COLORS[Math.floor(r() * IDEA_COLORS.length)]),
        ghost: r() < 0.4, // unfertig: Teile sind nur als Entwurf da
      });
    }
    // Gerüst: lange dunkle Träger, an denen die halbfertigen Steine hängen
    const beams: Idea["beams"] = [];
    for (let b = 0; b < BEAMS_PER; b++)
      beams.push({
        off: new THREE.Vector3((r() - 0.5) * 30, (r() - 0.3) * 20, (r() - 0.5) * 30),
        rot: new THREE.Euler(r() * Math.PI, r() * Math.PI, 0),
        len: 40 + r() * 70,
      });
    ideas.push({
      beams,
      pos: new THREE.Vector3(Math.cos(a) * rad, y, Math.sin(a) * rad),
      rot: new THREE.Euler(r() * 6, r() * 6, r() * 6),
      spin: new THREE.Vector3((r() - 0.5) * 0.6, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6),
      vel: new THREE.Vector3(),
      bricks,
      label: i % 3 === 0 ? IDEA_NAMES[i / 3] : undefined,
      hit: false,
    });
  }
  return ideas;
}

function makeProjects(): ProjectState[] {
  return SCREENS.map((_, i) => ({
    center: new THREE.Vector3(0, PROJECT_Y[i], 0),
    shattered: false,
    shards: [],
    brick: 0,
    brickified: false,
  }));
}

const FallWorld = forwardRef<FallWorldHandle>(function FallWorld(_, ref) {
  const ideas = useRef<Idea[]>(makeIdeas());
  const projects = useRef<ProjectState[]>(makeProjects());
  const solid = useRef<THREE.InstancedMesh>(null);
  const ghost = useRef<THREE.InstancedMesh>(null);
  const proj = useRef<(THREE.InstancedMesh | null)[]>([]);
  const labelGroups = useRef<(THREE.Group | null)[]>([]);
  const labelEls = useRef<(HTMLDivElement | null)[]>([]);
  const projLabels = useRef<(THREE.Group | null)[]>([]);
  const streaks = useRef<THREE.InstancedMesh>(null);
  const streakPos = useRef<THREE.Vector3[]>([]);
  const beamMesh = useRef<THREE.InstancedMesh>(null);
  const embers = useRef<THREE.Points>(null);
  const emberData = useMemo(() => {
    const pos = new Float32Array(EMBERS * 3).fill(99999);
    const speed = new Float32Array(EMBERS);
    for (let i = 0; i < EMBERS; i++) speed[i] = 15 + Math.random() * 60;
    return { pos, speed };
  }, []);
  const emberMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: emberTexture(),
        color: "#ffb36b",
        size: 4.2,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    [],
  );
  const beamMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#4b4f58", roughness: 0.55, metalness: 0.35 }), []);
  const [shattered, setShattered] = useState<boolean[]>(SCREENS.map(() => false));
  // Echte Screenshots als Stein-Kacheln: je Projekt ein InstancedMesh mit eigenem Material
  const screens = useMemo(
    () =>
      SCREENS.map((p) => {
        const { tile, rows, cells } = screenCells(p);
        const geo = tileGeometry(tile);
        const cell = new Float32Array(cells.length * 2);
        cells.forEach((c, k) => {
          cell[k * 2] = c.c;
          cell[k * 2 + 1] = c.r;
        });
        geo.setAttribute("aCell", new THREE.InstancedBufferAttribute(cell, 2));
        const { material, uniforms } = screenMaterial(p, p.cols, rows, tile);
        return { tile, rows, cells, geo, material, uniforms };
      }),
    [],
  );
  const [nextLabel, setNextLabel] = useState(-1);

  const brick24 = useMemo(() => brickGeometry(2, 4, 9.6), []);
  const counts = useMemo(() => {
    let s = 0;
    let g = 0;
    for (const it of ideas.current) for (const b of it.bricks) b.ghost ? g++ : s++;
    return { s, g };
  }, []);
  const solidMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.4, envMapIntensity: 0.8 }), []);
  const ghostMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#7fc4ff", emissive: "#2a6fd0", emissiveIntensity: 0.9, transparent: true, opacity: 0.28, depthWrite: false, wireframe: false }),
    [],
  );

  // Farben einmalig setzen
  useLayoutEffect(() => {
    let si = 0;
    for (const it of ideas.current)
      for (const b of it.bricks) if (!b.ghost) solid.current!.setColorAt(si++, b.color);
    solid.current!.instanceColor!.needsUpdate = true;
    const r = rng(5);
    streakPos.current = Array.from({ length: STREAKS }, () => new THREE.Vector3((r() - 0.5) * 500, -2000 - r() * 900, (r() - 0.5) * 500));
  }, []);

  const writeIdeas = () => {
    let si = 0;
    let gi = 0;
    ideas.current.forEach((it, idx) => {
      q.setFromEuler(it.rot);
      m4.compose(it.pos, q, one);
      for (const b of it.bricks) {
        e.set(0, b.rotY, 0);
        m4b.compose(b.off, q.setFromEuler(e), one);
        m4b.premultiply(m4);
        if (b.ghost) ghost.current!.setMatrixAt(gi++, m4b);
        else solid.current!.setMatrixAt(si++, m4b);
      }
      it.beams.forEach((bm, k) => {
        q.setFromEuler(bm.rot);
        m4b.compose(bm.off, q, tmp.set(5, 5, bm.len));
        m4b.premultiply(m4);
        beamMesh.current!.setMatrixAt(idx * BEAMS_PER + k, m4b);
      });
      const lg = labelGroups.current[idx];
      if (lg) lg.position.copy(it.pos).add(tmp.set(0, 28, 0));
    });
    solid.current!.instanceMatrix.needsUpdate = true;
    ghost.current!.instanceMatrix.needsUpdate = true;
    beamMesh.current!.instanceMatrix.needsUpdate = true;
  };

  const writeProject = (i: number) => {
    const p = projects.current[i];
    const mesh = proj.current[i]!;
    const sc = screens[i];
    sc.uniforms.uBrick.value = p.brick;
    sc.cells.forEach((c, k) => {
      if (p.shattered) {
        const s = p.shards[k];
        q.setFromEuler(s.rot);
        m4.compose(s.pos, q, one);
      } else {
        m4.compose(tmp.set(p.center.x + c.x, p.center.y, p.center.z + c.z), q.identity(), one);
      }
      mesh.setMatrixAt(k, m4);
    });
    mesh.instanceMatrix.needsUpdate = true;
    const lg = projLabels.current[i];
    // Schild unter dem Bildschirm (im Bild unten), damit es die Figur nicht verdeckt
    if (lg) lg.position.set(p.center.x, p.center.y + 20, p.center.z + (sc.rows * sc.tile) / 2 + 45);
  };

  useLayoutEffect(() => {
    writeIdeas();
    projects.current.forEach((_, i) => writeProject(i));
  });

  useImperativeHandle(ref, () => ({
    reset: () => {
      ideas.current = makeIdeas();
      projects.current = makeProjects();
      setShattered(SCREENS.map(() => false));
      writeIdeas();
      projects.current.forEach((_, i) => writeProject(i));
    },
    update: (fig, dt, active, emit) => {
      // Trümmer: langsam treiben, bei Berührung wegschleudern
      for (const it of ideas.current) {
        it.rot.x += it.spin.x * dt;
        it.rot.y += it.spin.y * dt;
        it.rot.z += it.spin.z * dt;
        if (it.hit) it.pos.addScaledVector(it.vel, dt);
        else if (active && it.pos.distanceTo(fig) < 38) {
          it.hit = true;
          it.vel.subVectors(it.pos, fig).setY(0).normalize().multiplyScalar(160).add(tmp.set(0, 140, 0));
          it.spin.multiplyScalar(8);
          emit({ type: "bonk" });
        }
      }
      writeIdeas();
      // Schilder nur zeigen, wenn die Figur aus der Röhre ist und das Teil in der Nähe (HTML liegt sonst über allem)
      ideas.current.forEach((it, i) => {
        const el = labelEls.current[i];
        if (!el) return;
        const near = active && fig.y < -SHAFT_DEPTH - 40 && it.pos.y < fig.y + 60 && it.pos.y > fig.y - 650 && !it.hit;
        el.style.opacity = near ? "1" : "0";
      });
      // Projekte: kommen unter die Figur, zerfallen kurz vor der Berührung
      projects.current.forEach((p, i) => {
        if (!p.shattered) {
          const dy = fig.y - p.center.y;
          if (dy < 1200 && dy > 0) {
            const k = 1 - Math.exp(-dt * 1.5);
            p.center.x += (fig.x - p.center.x) * k;
            p.center.z += (fig.z - p.center.z) * k;
          }
          // Bildschirm wird zu Steinen: Welle von der Mitte aus
          const b = THREE.MathUtils.clamp((620 - dy) / 440, 0, 1);
          p.brick = b * b * (3 - 2 * b);
          if (active && !p.brickified && p.brick > 0.02) {
            p.brickified = true;
            emit({ type: "brickify" });
          }
          if (active && dy < 90) {
            p.shattered = true;
            p.brick = 1;
            const r = rng(100 + i);
            p.shards = screens[i].cells.map((c) => {
              const out = new THREE.Vector3(c.x, 0, c.z);
              const len = out.length() || 1;
              out.multiplyScalar(1 / len);
              return {
                pos: new THREE.Vector3(p.center.x + c.x, p.center.y, p.center.z + c.z),
                vel: out.multiplyScalar(90 + r() * 220 + len * 1.4).add(new THREE.Vector3(0, 60 + r() * 220, 0)),
                rot: new THREE.Euler(),
                spin: new THREE.Vector3((r() - 0.5) * 14, (r() - 0.5) * 14, (r() - 0.5) * 14),
              };
            });
            setShattered((s) => s.map((v, j) => (j === i ? true : v)));
            emit({ type: "shatter", title: SCREENS[i].title });
          }
        } else {
          for (const s of p.shards) {
            s.pos.addScaledVector(s.vel, dt);
            s.vel.multiplyScalar(1 - dt * 0.6);
            s.rot.x += s.spin.x * dt;
            s.rot.y += s.spin.y * dt;
            s.rot.z += s.spin.z * dt;
          }
        }
        writeProject(i);
      });
      // Nur das nächste Projekt bekommt sein Schild, solange es noch nicht zu nah ist
      let nl = -1;
      projects.current.forEach((p, i) => {
        const dy = fig.y - p.center.y;
        if (nl !== -1 || p.shattered || dy < 0) return;
        nl = dy > 420 && dy < 1500 ? i : -2; // -2: ein Projekt ist gerade zu nah, dann gar kein Schild
      });
      if (nl !== nextLabel) setNextLabel(nl);
      // Funken und Glut: steigen langsam, die Figur fällt an ihnen vorbei
      const ep = emberData.pos;
      const inShaft = fig.y > -SHAFT_DEPTH;
      for (let i = 0; i < EMBERS; i++) {
        const k = i * 3;
        ep[k + 1] += emberData.speed[i] * dt;
        ep[k] += Math.sin(ep[k + 1] * 0.02 + i) * 6 * dt;
        if (ep[k + 1] > fig.y + 30 || ep[k + 1] < fig.y - 1400) {
          const a = Math.random() * Math.PI * 2;
          const rad = inShaft ? 8 + Math.random() * (SHAFT_R - 14) : 20 + Math.random() * 420;
          ep[k] = fig.x * (inShaft ? 0 : 1) + Math.cos(a) * rad;
          ep[k + 1] = fig.y - 60 - Math.random() * 1200;
          ep[k + 2] = fig.z * (inShaft ? 0 : 1) + Math.sin(a) * rad;
        }
      }
      const eg = embers.current!.geometry;
      (eg.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      embers.current!.visible = active;
      // Fahrtwind-Streifen: stehen in der Welt, die Figur fällt an ihnen vorbei
      const sm = streaks.current!;
      streakPos.current.forEach((s, i) => {
        if (s.y > fig.y + 220) {
          const a = Math.random() * Math.PI * 2;
          const rad = 50 + Math.random() * 260;
          s.set(fig.x + Math.cos(a) * rad, fig.y - 300 - Math.random() * 700, fig.z + Math.sin(a) * rad);
        }
        m4.makeTranslation(s.x, s.y, s.z);
        sm.setMatrixAt(i, m4);
      });
      sm.instanceMatrix.needsUpdate = true;
      sm.visible = active && fig.y < -SHAFT_DEPTH;
    },
  }));

  return (
    <group>
      <instancedMesh ref={solid} args={[brick24, solidMat, counts.s]} frustumCulled={false} />
      <instancedMesh ref={ghost} args={[brick24, ghostMat, counts.g]} frustumCulled={false} />
      {ideas.current.map((it, i) =>
        it.label ? (
          <group key={i} ref={(g) => { labelGroups.current[i] = g; }}>
            <Html center distanceFactor={520} zIndexRange={[10, 0]}>
              <div className="tag tag-idea" style={{ opacity: 0 }} ref={(d) => { labelEls.current[i] = d; }}>
                {it.label}
              </div>
            </Html>
          </group>
        ) : null,
      )}
      {SCREENS.map((p, i) => (
        <group key={p.key}>
          <instancedMesh
            ref={(m) => { proj.current[i] = m; }}
            args={[screens[i].geo, screens[i].material, screens[i].cells.length]}
            frustumCulled={false}
          />
          {!shattered[i] && nextLabel === i && (
            <group ref={(g) => { projLabels.current[i] = g; }}>
              <Html center distanceFactor={600} zIndexRange={[10, 0]}>
                <div className="tag tag-project">
                  <em>{p.kind}</em>
                  <b>{p.title}</b>
                  <span>{p.subtitle}</span>
                </div>
              </Html>
            </group>
          )}
        </group>
      ))}
      <instancedMesh ref={beamMesh} args={[undefined, beamMat, IDEA_COUNT * BEAMS_PER]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <points ref={embers} material={emberMat} frustumCulled={false} visible={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[emberData.pos, 3]} />
        </bufferGeometry>
      </points>
      <instancedMesh ref={streaks} args={[undefined, undefined, STREAKS]} frustumCulled={false} visible={false}>
        <boxGeometry args={[0.35, 60, 0.35]} />
        <meshBasicMaterial color="#cfe3ff" transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
      </instancedMesh>
    </group>
  );
});

export default FallWorld;
