"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BAYS, FLOOR_Y, LAST, R, RISE, STEP_A, TOP_Y } from "@/lib/archive/layout";
import type { Project } from "@/lib/archive/projects";
import InkEffect from "./InkEffect";
import Tower, { plaqueMatrix } from "./Tower";
import Walker from "./Walker";
import { engraveUniforms } from "./engrave";
import { stageFor } from "./stages";

export type Nav = { u: number; vel: number; target: number; idle: number };
export type Shown = { project: Project; bay: number; open: boolean };

const INTRO = 6.5;
const ease = (x: number) => {
  const t = THREE.MathUtils.clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

type Props = {
  nav: React.RefObject<Nav>;
  font: string;
  shown: Shown | null;
  sharp: boolean;
  calm: boolean;
  intro: boolean;
  shot: boolean;
  onIntroDone: () => void;
  onFocus: (bay: number) => void;
  onPick: (bay: number) => void;
  onGone: () => void;
  onStep: () => void;
};

const mA = new THREE.Matrix4();
const qBay = new THREE.Quaternion();
const qDown = new THREE.Quaternion();
const pBay = new THREE.Vector3();
const eye = new THREE.Vector3();
const look = new THREE.Vector3();
const dir = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function Rig({ nav, shown, calm, intro, onIntroDone, onFocus }: Pick<Props, "nav" | "shown" | "calm" | "intro" | "onIntroDone" | "onFocus">) {
  const { camera, size } = useThree();
  const s = useRef({ intro: intro ? 0 : 1, quiet: 0, back: 0, focus: -1, sway: new THREE.Vector2(), t: 0 });
  const lamp = useRef<THREE.PointLight>(null);

  useFrame(({ pointer }, rawDt) => {
    const st = s.current;
    const n = nav.current;
    // Lange Schritte (Prüfmodus) in kleine zerlegen, sonst schwingt die Feder auf
    const steps = Math.max(1, Math.ceil(Math.min(rawDt, 4) / 0.034));
    const dt = Math.min(rawDt, 4) / steps;
    for (let i = 0; i < steps; i++) {
      st.t += dt;
      n.idle += dt;
      if (n.idle > 0.16) n.target = Math.round(n.target);
      const want = THREE.MathUtils.clamp((n.target - n.u) * 4.2, -52, 52);
      n.vel += (want - n.vel) * (1 - Math.exp(-dt * 13));
      n.u += n.vel * dt;
      if (calm || (Math.abs(n.target - n.u) < 0.002 && Math.abs(n.vel) < 0.02)) {
        n.u = n.target;
        n.vel = 0;
      }
      if (st.intro < 1) st.intro = intro ? Math.min(1, st.intro + dt / INTRO) : 1;
      st.quiet += ((shown?.open ? 1 : 0) - st.quiet) * (1 - Math.exp(-dt * 3.2));
      // Auf langen Wegen weicht die Kamera zurück und zeigt den ganzen Turm
      st.back += (THREE.MathUtils.smoothstep(Math.abs(n.vel), 4, 40) - st.back) * (1 - Math.exp(-dt * 3));
      if (st.intro >= 1 && intro) onIntroDone();
    }
    engraveUniforms.uQuiet.value = st.quiet;
    if (!calm) engraveUniforms.uSeed.value = Math.floor(st.t * 5) * 0.31; // der Druck lebt mit eigener Bildrate
    const f = THREE.MathUtils.clamp(Math.round(n.u), 0, LAST);
    if (f !== st.focus) {
      st.focus = f;
      onFocus(f);
    }

    const cam = camera as THREE.PerspectiveCamera;
    const portrait = THREE.MathUtils.clamp((1.25 - size.width / size.height) / 0.75, 0, 1);
    cam.fov = 38 + portrait * 14;
    const a = n.u * STEP_A;
    const y = n.u * RISE;
    st.sway.lerp(calm ? st.sway.set(0, 0) : pointer, 0.05);
    // Gegenüberliegende Seite des Turms, leicht erhöht
    const r = THREE.MathUtils.lerp(-3.4, -7.5, st.back) + st.quiet * 1.2;
    const ca = a - 0.07 + st.sway.x * 0.05;
    eye.set(Math.cos(ca) * r, y + 3.3 + st.sway.y * 0.35 + st.back * 2.2, Math.sin(ca) * r);
    look.set(Math.cos(a) * R, y + 2.0, Math.sin(a) * R);
    qBay.setFromRotationMatrix(mA.lookAt(eye, look, UP));
    pBay.copy(eye);
    if (st.intro < 1) {
      // Ankunft: durch das offene Dach hinab, der Blick hebt sich erst kurz vor dem Boden
      const fall = ease(st.intro / 0.9);
      const turn = ease((st.intro - 0.42) / 0.58);
      const ang = a - (1 - fall) * Math.PI * 1.5;
      dir.set(Math.cos(ang), 0, Math.sin(ang));
      eye.copy(dir).multiplyScalar(-1.2);
      eye.y = THREE.MathUtils.lerp(TOP_Y + 9, pBay.y, fall);
      qDown.setFromRotationMatrix(mA.lookAt(eye, look.copy(dir).multiplyScalar(1.5).setY(FLOOR_Y), dir));
      cam.position.lerpVectors(eye, pBay, turn);
      cam.quaternion.slerpQuaternions(qDown, qBay, turn);
      cam.fov += (1 - turn) * 22;
    } else {
      cam.position.copy(pBay);
      cam.quaternion.copy(qBay);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // Laterne: wandert mit, links oberhalb der Nische
    const la = a - 0.3;
    lamp.current!.position.set(Math.cos(la) * 5.5, y + 4.2, Math.sin(la) * 5.5);
  }, -1);

  return <pointLight ref={lamp} intensity={15} distance={24} decay={1.3} />;
}

/** Sonne durch das offene Dach. Der Turm steht still, also reicht ein einziger Schattenwurf. */
function Sun() {
  const light = useRef<THREE.DirectionalLight>(null);
  const { gl } = useThree();
  const mid = (TOP_Y + FLOOR_Y) / 2;
  useEffect(() => {
    light.current!.target.position.set(0, mid, 0);
    light.current!.target.updateMatrixWorld();
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl, mid]);
  return (
    <directionalLight
      ref={light}
      position={[13, mid + 44, 7]}
      intensity={3.4}
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-22}
      shadow-camera-right={22}
      shadow-camera-top={22}
      shadow-camera-bottom={-22}
      shadow-camera-near={2}
      shadow-camera-far={95}
      shadow-bias={-0.0006}
      shadow-normalBias={0.06}
    />
  );
}

function SpacingByDpr() {
  const dpr = useThree((s) => s.viewport.dpr);
  useEffect(() => {
    engraveUniforms.uSpacing.value = 3.6 * dpr + 0.8;
  }, [dpr]);
  return null;
}

/** Prüfmodus ?shot: keine laufende Zeichenschleife, window.__archiv(sekunden) spult vor und zeichnet ein Bild */
function ShotHook() {
  const advance = useThree((s) => s.advance);
  useEffect(() => {
    let t = 0;
    (window as unknown as { __archiv?: (dt: number) => void }).__archiv = (dt) => advance((t += dt), true);
  }, [advance]);
  return null;
}

export default function Scene(p: Props) {
  const stageDepth = useRef(0);
  const hidden = useRef(-99);
  const { nav, shown } = p;
  const position = useMemo(() => ({ get current() { return nav.current.u; } }) as React.RefObject<number>, [nav]);
  hidden.current = shown ? shown.bay : -99;
  const from = useMemo(() => (shown ? plaqueMatrix(shown.bay) : null), [shown?.bay]); // eslint-disable-line react-hooks/exhaustive-deps
  const Stage = shown ? stageFor(shown.project.world) : null;

  return (
    <Canvas
      shadows="percentage"
      frameloop={p.shot ? "never" : "always"}
      dpr={[1, 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ fov: 38, near: 0.3, far: 160, position: [0, TOP_Y + 9, 0] }}
    >
      <Rig nav={nav} shown={shown} calm={p.calm} intro={p.intro} onIntroDone={p.onIntroDone} onFocus={p.onFocus} />
      <hemisphereLight args={["#ffffff", "#8a8a8a", 0.34]} />
      <Sun />
      <SpacingByDpr />
      {p.shot && <ShotHook />}
      <Tower font={p.font} position={position} hidden={hidden} onPick={p.onPick} />
      <Suspense fallback={null}>
        <Walker position={position} onStep={p.onStep} />
      </Suspense>
      {shown && Stage && from && (
        <Stage key={shown.project.slug} project={shown.project} from={from} open={shown.open} sharp={p.sharp} depth={stageDepth} calm={p.calm} onGone={p.onGone} />
      )}
      <EffectComposer multisampling={4}>
        <InkEffect stageDepth={stageDepth} />
      </EffectComposer>
    </Canvas>
  );
}

export const isBay = (i: number) => i >= 0 && i < BAYS.length;
