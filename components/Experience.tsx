"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, BlendFunction } from "postprocessing";
import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { AudioEngine } from "@/lib/audio";
import { cloudTexture, earthTexture } from "@/lib/textures";
import BrickPlate, { HOLE_R } from "./BrickPlate";
import FallWorld, { CLOUD_Y, END_Y, PROJECT_Y, SHAFT_DEPTH, SHAFT_R, type FallEvent, type FallWorldHandle } from "./FallWorld";
import Figure, { type Expression, type FigureHandle } from "./Figure";

// Akt 2 lädt erst während des Falls nach
const WatercolorAct = dynamic(() => import("./WatercolorAct"), { ssr: false });

// ---------------------------------------------------------------- Zeitplan
const INTRO = 4.2; // Kranfahrt bis zur Figur
const T_EDGE = 56 / 24; // Zeiten in der Blender-Animation
const T_CROUCH = 62 / 24;
const T_TAKEOFF = 72 / 24;
const HANDOFF_Y = -40; // ab hier steuert der Code die Figur
const G = 420;
const V_MAX = 320;
const STEER_R = 150;

const SKY_TOP = new THREE.Color("#3f63a8");
const SKY_HORIZON = new THREE.Color("#f7b67e");
// Tiefe Abendsonne, leicht von hinten: Gegenlicht und lange Schatten
const SUN_DIR = new THREE.Vector3(-0.5, 0.52, 0.69).normalize();
const DEEP = new THREE.Color("#22305a"); // Himmel oben, hoch über der Erde
const DEEP_GLOW = new THREE.Color("#e4ebf5"); // Dunst über den Wolken
const SHAFT_DARK = new THREE.Color("#0c0d12");
const HAZE = new THREE.Color("#b9c7da");

type Phase = "title" | "intro" | "walk" | "fall" | "end";
export type UiState = { phase: Phase; hint: boolean; flash: string | null; preload: boolean };

type Sim = {
  phase: Phase;
  t: number; // Zeit in der Phase
  total: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  steer: THREE.Vector2;
  lastLeg: number;
  exprUntil: number;
  expr: Expression;
  riser: boolean;
  musicFall: boolean;
  fallen: boolean;
  preload: boolean;
  slow: number;
  slowSent: number;
  ring: number;
  dive: THREE.Quaternion;
};

const v = new THREE.Vector3();
const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
const qGoal = new THREE.Quaternion();
const qMix = new THREE.Quaternion();
const qYaw = new THREE.Quaternion();
const orbitGoal = new THREE.Vector3();
const orbitLook = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const box = new THREE.Box3();
export const clipMax = { value: 0 };
const eTmp = new THREE.Euler();
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Himmel als Verlauf auf einer großen Kugel, blendet beim Fall in die Tiefe über */
function Sky({ depth }: { depth: React.RefObject<number> }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: SKY_TOP.clone() },
          horizon: { value: SKY_HORIZON.clone() },
          deep: { value: DEEP.clone() },
          glow: { value: DEEP_GLOW.clone() },
          mixDeep: { value: 0 },
          sunDir: { value: SUN_DIR },
        },
        vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 top, horizon, deep, glow, sunDir; uniform float mixDeep; varying vec3 vDir;
          void main(){
            vec3 d = normalize(vDir);
            float h = d.y;
            float sd = max(dot(d, sunDir), 0.0);
            // Verlauf: warmer Horizont, kühles Blau oben, zur Sonne hin heller
            vec3 sky = mix(horizon, top, smoothstep(-0.02, 0.55, h - 0.12 * sd));
            sky += vec3(1.0, 0.55, 0.25) * pow(sd, 6.0) * 0.45 * (1.0 - smoothstep(0.0, 0.7, h));
            // unter dem Horizont: Wolkenmeer im Abendlicht
            vec3 sea = mix(vec3(1.0, 0.70, 0.50), vec3(0.36, 0.43, 0.62), 1.0 - smoothstep(-0.45, -0.02, h));
            sea += vec3(1.0, 0.6, 0.3) * pow(sd, 3.0) * 0.35;
            sky = mix(sky, sea, 1.0 - smoothstep(-0.05, 0.0, h));
            // Sonnenscheibe mit Hof (Werte über 1 -> Bloom)
            sky += vec3(1.0, 0.85, 0.6) * (smoothstep(0.9993, 0.9997, sd) * 6.0 + pow(sd, 400.0) * 1.5 + pow(sd, 40.0) * 0.25);
            vec3 abyss = mix(glow, deep, smoothstep(-0.9, 0.4, h));
            gl_FragColor = vec4(mix(sky, abyss, mixDeep), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ camera }) => {
    ref.current!.position.copy(camera.position);
    mat.uniforms.mixDeep.value = THREE.MathUtils.clamp((depth.current - SHAFT_DEPTH + 100) / 300, 0, 1);
  });
  return (
    <mesh ref={ref} material={mat} renderOrder={-1}>
      <sphereGeometry args={[2500, 32, 16]} />
    </mesh>
  );
}

/** Tief unten: Wolkendecken und die Erde. Ohne Nebel, damit man sie schon von Weitem sieht. */
function Below() {
  const layers = useMemo(() => {
    const mk = (seed: number, rep: number, opacity: number) => {
      const t = cloudTexture(seed);
      t.repeat.set(rep, rep);
      return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity, depthWrite: false, fog: false });
    };
    const earth = earthTexture();
    earth.repeat.set(10, 10);
    return {
      clouds: [mk(1, 7, 0.9), mk(2, 11, 0.75), mk(3, 5, 0.85)],
      earth: new THREE.MeshBasicMaterial({ map: earth, fog: false, color: "#a9bbd3" }),
    };
  }, []);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    // Wolken ziehen langsam
    layers.clouds.forEach((m, i) => m.map!.offset.set(clock.elapsedTime * 0.004 * (i + 1), clock.elapsedTime * 0.002));
  });
  return (
    <group ref={ref}>
      <mesh position={[0, CLOUD_Y - 5000, 0]} rotation-x={-Math.PI / 2} material={layers.earth}>
        <planeGeometry args={[90000, 90000]} />
      </mesh>
      {[0, 260, 620].map((dy, i) => (
        <mesh key={dy} position={[0, CLOUD_Y - dy, 0]} rotation-x={-Math.PI / 2} material={layers.clouds[i]} renderOrder={2 + i}>
          <planeGeometry args={[40000, 40000]} />
        </mesh>
      ))}
    </group>
  );
}

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.42;
    return () => {
      env.dispose();
      pm.dispose();
    };
  }, [gl, scene]);
  return null;
}

function World({
  runId,
  started,
  audio,
  shot,
  onUi,
}: {
  runId: number;
  started: boolean;
  audio: React.RefObject<AudioEngine | null>;
  shot: number | null;
  onUi: (u: Partial<UiState>) => void;
}) {
  const fig = useRef<FigureHandle>(null);
  const fall = useRef<FallWorldHandle>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const lamp = useRef<THREE.DirectionalLight>(null);
  const glow = useRef<THREE.DirectionalLight>(null);
  const fog = useRef<THREE.Fog>(null);
  const depth = useRef(0);
  const look = useRef(new THREE.Vector3(0, 10, -40));
  const pointer = useRef(new THREE.Vector2());
  const keys = useRef(new Set<string>());
  const frozen = useRef(false);
  const { camera } = useThree();
  const sim = useRef<Sim>(null!);

  const reset = useCallback(() => {
    sim.current = {
      phase: "title",
      t: 0,
      total: 0,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      steer: new THREE.Vector2(),
      lastLeg: 0,
      exprUntil: 0,
      expr: "neutral",
      riser: false,
      musicFall: false,
      fallen: false,
      preload: false,
      slow: 1,
      slowSent: 1,
      ring: 0,
      dive: new THREE.Quaternion(),
    };
    fig.current?.play(0);
    fig.current?.setExpression("neutral");
    fall.current?.reset();
    frozen.current = false;
  }, []);

  useEffect(() => {
    reset();
    if (runId > 0) sim.current.phase = "intro";
  }, [runId, reset]);
  useEffect(() => {
    if (started && sim.current.phase === "title") {
      sim.current.phase = "intro";
      sim.current.t = 0;
      audio.current?.setSection("intro");
    }
  }, [started, audio]);

  // Steuerung: Maus/Finger-Position und WASD/Pfeile
  useEffect(() => {
    const mv = (e: PointerEvent) => pointer.current.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    const kd = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase());
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    addEventListener("pointermove", mv);
    addEventListener("pointerdown", mv);
    addEventListener("keydown", kd);
    addEventListener("keyup", ku);
    return () => {
      removeEventListener("pointermove", mv);
      removeEventListener("pointerdown", mv);
      removeEventListener("keydown", kd);
      removeEventListener("keyup", ku);
    };
  }, []);

  const setExpr = (s: Sim, e: Expression, hold = 0) => {
    if (s.total < s.exprUntil && hold === 0) return;
    s.expr = e;
    s.exprUntil = s.total + hold;
    fig.current?.setExpression(e);
  };

  const onFallEvent = (ev: FallEvent) => {
    const s = sim.current;
    if (ev.type === "bonk") {
      audio.current?.bonk();
      setExpr(s, "surprised", 0.7);
    } else if (ev.type === "brickify") {
      audio.current?.brickify();
      setExpr(s, "surprised", 0.9);
    } else {
      audio.current?.shatter();
      setExpr(s, "happy", 1.2);
      onUi({ flash: ev.title });
    }
  };

  const step = (rawDt: number) => {
    const s = sim.current;
    const h = fig.current;
    if (!h || !s) return;
    // Zeitlupe kurz vor und nach jedem Projekt, damit man den Screenshot und den Zerfall wirklich sieht
    let slowGoal = 1;
    if (s.phase === "fall")
      for (const py of PROJECT_Y) {
        const dy = s.pos.y - py;
        const inK = 1 - THREE.MathUtils.smoothstep(dy, 450, 750); // 0 weit weg, 1 nah
        const outK = 1 - THREE.MathUtils.smoothstep(dy, -220, -40); // nach dem Durchbruch wieder schneller
        slowGoal = Math.min(slowGoal, 1 - 0.5 * inK * (1 - outK));
      }
    // Absprung in Zeitlupe: der Moment, in dem die Figur über dem Loch hängt
    let jumpCam = 0;
    if (s.phase === "walk") {
      const at = h.mixer.time;
      jumpCam = THREE.MathUtils.clamp((at - (T_TAKEOFF - 0.4)) / 0.95, 0, 1);
      if (at > T_TAKEOFF - 0.12 && at < T_TAKEOFF + 0.42) slowGoal = 0.28;
    }
    s.slow += (slowGoal - s.slow) * (1 - Math.exp(-rawDt * 5));
    if (Math.abs(s.slow - s.slowSent) > 0.02) {
      s.slowSent = s.slow;
      audio.current?.setSlow((1 - s.slow) / 0.72);
    }
    const dt = rawDt * s.slow;
    const P = h.parts;
    s.t += dt;
    s.total += dt;

    if (s.phase !== "fall" && s.phase !== "end") camera.up.set(0, 1, 0);
    if (s.phase === "title") {
      // langsame Kreisfahrt über die Platte
      const a = -0.6 + s.total * 0.06;
      camGoal.set(Math.sin(a) * 260, 120, -40 + Math.cos(a) * 260);
      lookGoal.set(0, 8, -40);
      camera.position.lerp(camGoal, 1 - Math.exp(-dt * 2));
      look.current.lerp(lookGoal, 1 - Math.exp(-dt * 2));
    } else if (s.phase === "intro") {
      // Kranfahrt: von weit oben hinunter auf Augenhöhe der Figur
      const k = ease(s.t / INTRO);
      // Mikro-Animation: atmen, sich umschauen, dann neugierig ins Loch blicken
      const t = s.t;
      const yaw = t < 1.3 ? 0.55 * ease(t / 0.8) : t < 2.7 ? THREE.MathUtils.lerp(0.55, -0.4, ease((t - 1.3) / 0.7)) : THREE.MathUtils.lerp(-0.4, 0, ease((t - 2.7) / 0.6));
      const pitch = t > 2.9 ? 0.3 * ease((t - 2.9) / 0.5) : 0;
      P.head.rotation.set(h.restHead.x + pitch + Math.sin(t * 2.4) * 0.015, h.restHead.y + yaw, h.restHead.z + Math.sin(t * 1.1) * 0.03);
      const breath = Math.sin(t * 2.4);
      P.arm_L.rotation.set(h.restArm.L.x + breath * 0.03, h.restArm.L.y, h.restArm.L.z - Math.max(0, breath) * 0.02);
      P.arm_R.rotation.set(h.restArm.R.x - breath * 0.03, h.restArm.R.y, h.restArm.R.z + Math.max(0, breath) * 0.02);
      camGoal.set(THREE.MathUtils.lerp(240, 70, k), THREE.MathUtils.lerp(170, 26, k), THREE.MathUtils.lerp(-160, -40, k));
      lookGoal.set(0, THREE.MathUtils.lerp(0, 26, k), THREE.MathUtils.lerp(-30, -70, k));
      camera.position.lerp(camGoal, 1 - Math.exp(-dt * 4));
      look.current.lerp(lookGoal, 1 - Math.exp(-dt * 4));
      if (s.t > INTRO) {
        s.phase = "walk";
        s.t = 0;
        h.play(0);
      }
    } else if (s.phase === "walk") {
      h.mixer.update(dt);
      const at = h.mixer.time;
      P.fig.getWorldPosition(v);
      // Schritte hörbar machen
      const leg = P.leg_L.rotation.x;
      if (at < T_EDGE && Math.sign(leg) !== Math.sign(s.lastLeg)) audio.current?.step();
      s.lastLeg = leg;
      if (at > T_EDGE + 0.15 && at < T_TAKEOFF) setExpr(s, "surprised");
      // An der Kante: Kopf senkt sich, Blick ins Loch, dann wieder hoch zum Absprung
      const peek = THREE.MathUtils.clamp((at - (T_EDGE - 0.35)) / 0.35, 0, 1) * (1 - THREE.MathUtils.clamp((at - T_CROUCH) / 0.2, 0, 1));
      P.head.rotation.x += 0.42 * ease(peek);
      P.head.rotation.y += Math.sin(at * 9) * 0.04 * ease(peek);
      if (at > T_TAKEOFF) setExpr(s, "happy");
      if (!s.riser && at > T_CROUCH - 0.4) {
        s.riser = true;
        audio.current?.riser(1.0);
      }
      if (!s.musicFall && at > T_TAKEOFF + 0.25) {
        s.musicFall = true;
        audio.current?.setSection("shaft");
      }
      if (at < T_EDGE) {
        camGoal.set(v.x + 92, v.y + 30, v.z + 46);
        lookGoal.set(v.x, v.y + 17, v.z + 10);
      } else if (at < T_TAKEOFF) {
        camGoal.set(v.x + 70, v.y + 95, v.z - 135);
        lookGoal.set(v.x * 0.5, v.y + 6, v.z * 0.5);
      } else {
        camGoal.set(v.x * 0.3, v.y + 85, v.z * 0.3 + 30);
        lookGoal.set(v.x, v.y - 20, v.z);
      }
      // Kamerafahrt um die Figur, während sie in Zeitlupe über dem Loch hängt
      if (jumpCam > 0 && jumpCam < 1) {
        const a = THREE.MathUtils.lerp(Math.PI * 0.5, Math.PI * 0.06, ease(jumpCam));
        const R = THREE.MathUtils.lerp(85, 60, ease(jumpCam));
        orbitGoal.set(v.x + Math.sin(a) * R, v.y + THREE.MathUtils.lerp(18, 95, ease(jumpCam)), v.z + Math.cos(a) * R);
        const w = Math.sin(Math.PI * jumpCam); // weich rein und raus
        camGoal.lerp(orbitGoal, Math.min(1, w * 1.6));
        lookGoal.lerp(orbitLook.set(v.x, v.y + 2, v.z), Math.min(1, w * 1.6));
      }
      const k = 1 - Math.exp(-rawDt * (at < T_TAKEOFF - 0.4 ? 3 : 9));
      camera.position.lerp(camGoal, k);
      look.current.lerp(lookGoal, k);
      if (v.y < HANDOFF_Y && at > T_TAKEOFF) {
        // Übergabe an die Fallsteuerung, Geschwindigkeit aus dem Blender-Wurf übernehmen
        // Wichtig: Beim Stoppen setzt three.js alle Teile auf die Ausgangspose zurück.
        // Deshalb die aktuelle Pose vorher sichern und danach wieder setzen, sonst springt die Figur.
        const saved = (["fig", "head", "torso", "arm_L", "arm_R", "hand_L", "hand_R", "leg_L", "leg_R"] as const).map(
          (n) => [P[n], P[n].position.clone(), P[n].quaternion.clone()] as const,
        );
        h.release();
        h.mixer.stopAllAction();
        for (const [o, p, q] of saved) {
          o.position.copy(p);
          o.quaternion.copy(q);
        }
        s.phase = "fall";
        s.t = 0;
        s.pos.copy(P.fig.position);
        s.vel.set(0, -200, 0);
        s.dive.copy(P.fig.quaternion);
        setExpr(s, "surprised", 1.4);
        onUi({ phase: "fall", hint: true });
      }
    } else if (s.phase === "fall") {
      // Eingabe -> Zielposition in der Ebene
      const kx = (keys.current.has("d") || keys.current.has("arrowright") ? 1 : 0) - (keys.current.has("a") || keys.current.has("arrowleft") ? 1 : 0);
      const kz = (keys.current.has("s") || keys.current.has("arrowdown") ? 1 : 0) - (keys.current.has("w") || keys.current.has("arrowup") ? 1 : 0);
      if (kx || kz) s.steer.set(THREE.MathUtils.clamp(s.steer.x + kx * dt * 1.6, -1, 1), THREE.MathUtils.clamp(s.steer.y + kz * dt * 1.6, -1, 1));
      else if (shot === null) s.steer.set(pointer.current.x, -pointer.current.y);
      else s.steer.set(Math.sin(s.t * 0.7) * 0.6, Math.cos(s.t * 0.5) * 0.4);
      // In den ersten Metern hält die Röhre die Figur in der Mitte
      const inShaft = s.pos.y > -SHAFT_DEPTH;
      const R = inShaft ? 0 : STEER_R * ease((-s.pos.y - SHAFT_DEPTH) / 300);
      const tx = s.steer.x * R;
      const tz = s.steer.y * R;
      const ax = (tx - s.pos.x) * 6 - s.vel.x * 3.2;
      const az = (tz - s.pos.z) * 6 - s.vel.z * 3.2;
      s.vel.x += ax * dt;
      s.vel.z += az * dt;
      s.vel.y = Math.max(s.vel.y - G * dt, -V_MAX);
      s.pos.addScaledVector(s.vel, dt);
      if (inShaft) {
        s.pos.x *= 1 - dt * 3;
        s.pos.z *= 1 - dt * 3;
      }
      P.fig.position.copy(s.pos);
      // Pose: auf dem Rücken, Gesicht zur Kamera, Arme und Beine rudern
      const t = s.t;
      // In der Röhre: senkrechter Kopfsprung (passt sicher durch). Danach dreht sie sich auf den Rücken.
      const lie = ease((-s.pos.y - SHAFT_DEPTH + 20) / 260);
      eTmp.set(-Math.PI / 2 + Math.sin(t * 2.1) * 0.12 + s.vel.z * 0.0025, Math.sin(t * 0.8) * 0.25, -s.vel.x * 0.004);
      qGoal.setFromEuler(eTmp);
      qMix.slerpQuaternions(s.dive, qGoal, lie);
      // In der Röhre dreht sie sich langsam um die eigene Achse (Schraube)
      qYaw.setFromAxisAngle(UP, s.t * 2.2 * (1 - lie));
      qMix.premultiply(qYaw);
      P.fig.quaternion.slerp(qMix, 1 - Math.exp(-dt * (lie > 0 && lie < 1 ? 4 : 8)));
      const flail = lie;
      P.arm_L.rotation.set(h.restArm.L.x + THREE.MathUtils.lerp(-3.0, -2.3 + Math.sin(t * 7) * 0.35, flail), h.restArm.L.y - 0.5 * flail, h.restArm.L.z);
      P.arm_R.rotation.set(h.restArm.R.x + THREE.MathUtils.lerp(-3.0, -2.3 + Math.sin(t * 7 + 1.7) * 0.35, flail), h.restArm.R.y + 0.5 * flail, h.restArm.R.z);
      P.leg_L.rotation.x = Math.sin(t * 5.5) * 0.4 * flail + 0.1 * (1 - flail);
      P.leg_R.rotation.x = -Math.sin(t * 5.5) * 0.4 * flail - 0.1 * (1 - flail);
      P.head.rotation.set(-0.25 + Math.sin(t * 1.3) * 0.08, Math.sin(t * 0.9) * 0.2, 0);
      if (s.t > 1.6) setExpr(s, "happy");
      audio.current?.setWind(Math.min(1, -s.vel.y / V_MAX) * (0.4 + 0.6 * s.slow));
      // Warnringe rauschen vorbei, unten öffnet sich der Himmel: Drop
      const ring = Math.floor((-s.pos.y + 60) / 110);
      if (inShaft && ring !== s.ring && ring > 0) audio.current?.whoosh();
      s.ring = ring;
      if (!inShaft && audio.current?.section === "shaft") audio.current.setSection("fall");
      // Kamera: über der Figur, leicht Richtung Füße, mit Atem und Wackeln
      const shake = Math.min(1, -s.vel.y / V_MAX);
      // In der Röhre dicht dran, draußen weiter weg und schräg
      // Wie im Referenzvideo: Kamera senkrecht über der Figur, Blick gerade nach unten
      camGoal.set(s.pos.x * 0.5 * lie, s.pos.y + THREE.MathUtils.lerp(80, 150, lie), s.pos.z * 0.5 * lie + THREE.MathUtils.lerp(4, 12, lie));
      camGoal.x += Math.sin(s.total * 13) * 0.8 * shake;
      camGoal.z += Math.cos(s.total * 11) * 0.8 * shake;
      lookGoal.set(s.pos.x, s.pos.y - 400, s.pos.z - 6);
      camera.up.set(0, 0, -1);
      const k = 1 - Math.exp(-dt * (s.t < 1 ? 9 : 6));
      camera.position.lerp(camGoal, k);
      look.current.lerp(lookGoal, k);
      // Kamera in der Röhre halten
      if (camera.position.y < 0 && camera.position.y > -SHAFT_DEPTH) {
        const r = Math.hypot(camera.position.x, camera.position.z);
        const maxR = camera.position.y > -60 ? HOLE_R - 10 : SHAFT_R - 14;
        if (r > maxR) camera.position.setX((camera.position.x / r) * maxR).setZ((camera.position.z / r) * maxR);
      }
      // Akt 2 schon im freien Himmel vorbereiten, weit weg von den Projekten
      if (!s.preload && s.pos.y < -SHAFT_DEPTH - 500) {
        s.preload = true;
        onUi({ preload: true });
      }
      if (s.pos.y < END_Y && !s.fallen) {
        s.fallen = true;
        s.phase = "end";
        audio.current?.setSection("end");
        audio.current?.setWind(0);
        onUi({ phase: "end", hint: false });
      }
    } else if (s.phase === "end") {
      s.pos.y -= 300 * dt;
      P.fig.position.copy(s.pos);
      camera.position.y -= 260 * dt;
      look.current.y -= 300 * dt;
    }

    if (shot !== null && v.y > -SHAFT_DEPTH - 60 && ((s.phase === "walk" && h.mixer.time > T_TAKEOFF) || s.phase === "fall")) {
      // Prüfmodus: jeder Eckpunkt der Figur unterhalb der Plattenkante muss im Loch liegen
      let worst = 0;
      P.fig.updateWorldMatrix(true, true);
      P.fig.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        box.setFromObject(m);
        let w = 0;
        for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) if (box.min.y < -1) w = Math.max(w, Math.hypot(x, z));
        if (w > HOLE_R) console.warn(`CLIPPART ${m.name} t=${s.total.toFixed(2)} ph=${s.phase} pos=${v.x.toFixed(0)},${v.y.toFixed(0)},${v.z.toFixed(0)} box=${box.min.toArray().map((n) => n.toFixed(0))}/${box.max.toArray().map((n) => n.toFixed(0))}`);
        worst = Math.max(worst, w);
      });
      if (worst > HOLE_R) console.warn(`CLIP t=${s.total.toFixed(2)} r=${worst.toFixed(1)}`);
      clipMax.value = Math.max(clipMax.value, worst);
    }
    P.fig.getWorldPosition(v);
    fall.current?.update(v, dt, s.phase === "fall", onFallEvent);
    camera.lookAt(look.current);
    const pcam = camera as THREE.PerspectiveCamera;
    const fov = s.phase === "fall" ? 44 + Math.min(1, -s.vel.y / V_MAX) * 14 : 40;
    pcam.fov += (fov - pcam.fov) * (1 - Math.exp(-dt * 2));
    pcam.updateProjectionMatrix();

    // Licht und Nebel je nach Tiefe
    depth.current = Math.max(0, -v.y);
    const shaftK = THREE.MathUtils.clamp((depth.current - 60) / 240, 0, 1);
    const openK = THREE.MathUtils.clamp((depth.current - SHAFT_DEPTH) / 250, 0, 1);
    const deep = Math.max(shaftK, openK);
    if (fog.current) {
      fog.current.color.copy(SKY_HORIZON).lerp(SHAFT_DARK, shaftK).lerp(HAZE, openK);
      fog.current.near = THREE.MathUtils.lerp(THREE.MathUtils.lerp(300, 200, shaftK), 500, openK);
      fog.current.far = THREE.MathUtils.lerp(THREE.MathUtils.lerp(900, 1000, shaftK), 2600, openK);
    }
    if (sun.current) {
      sun.current.intensity = 3.6 * (1 - deep);
      sun.current.target.position.set(v.x, Math.min(0, v.y), v.z);
      sun.current.position.set(v.x + SUN_DIR.x * 300, Math.min(0, v.y) + SUN_DIR.y * 300, v.z + SUN_DIR.z * 300);
      sun.current.target.updateMatrixWorld();
    }
    // Im Fall: Richtungslichter, die mitwandern (keine Punktlichter: die überstrahlen direkt vor der Kamera)
    if (lamp.current) {
      lamp.current.position.set(v.x + 80, v.y + 200, v.z + 120);
      lamp.current.target.position.copy(v);
      lamp.current.target.updateMatrixWorld();
      lamp.current.intensity = 1.3 * shaftK * (1 - openK) + 2.6 * openK;
    }
    if (glow.current) {
      glow.current.position.set(v.x - 60, v.y - 300, v.z - 40);
      glow.current.target.position.copy(v);
      glow.current.target.updateMatrixWorld();
      glow.current.intensity = 0.5 * shaftK * (1 - openK) + 1.3 * openK;
    }
  };

  useFrame((_, dt) => {
    if (frozen.current) return;
    if (shot !== null && fig.current && sim.current) {
      // Prüfmodus: deterministisch bis zum gewünschten Zeitpunkt vorspulen und einfrieren
      sim.current.phase = "intro";
      for (let t = 0; t < shot; t += 1 / 30) step(1 / 30);
      console.warn(`CLIPMAX ${clipMax.value.toFixed(1)} (Loch ${HOLE_R}) figY=${sim.current.pos.y.toFixed(0)} slow=${sim.current.slow.toFixed(2)}`);
      frozen.current = true;
      return;
    }
    step(Math.min(dt, 1 / 20));
  });

  return (
    <>
      <Sky depth={depth} />
      <fog ref={fog} attach="fog" args={[SKY_HORIZON, 300, 900]} />
      <Env />
      <hemisphereLight args={["#b9cdf5", "#3d5a3a", 0.32]} />
      <directionalLight
        ref={sun}
        color="#ffc58f"
        intensity={3.6}
        position={[SUN_DIR.x * 300, SUN_DIR.y * 300, SUN_DIR.z * 300]}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-200}
        shadow-camera-right={200}
        shadow-camera-top={200}
        shadow-camera-bottom={-200}
        shadow-camera-near={10}
        shadow-camera-far={800}
        shadow-bias={-0.0004}
        shadow-normalBias={0.4}
      />
      {/* kühles Fülllicht von vorn, damit die Gesichter im Gegenlicht lesbar bleiben */}
      <directionalLight position={[170, 90, -220]} intensity={0.85} color="#9fb8ff" />
      <directionalLight ref={lamp} color="#ffe2bf" intensity={0} />
      <directionalLight ref={glow} color="#dfe9ff" intensity={0} />
      <BrickPlate />
      <Figure ref={fig} />
      <FallWorld ref={fall} />
      <Below />
    </>
  );
}

export default function Experience() {
  const audio = useRef<AudioEngine | null>(null);
  const [started, setStarted] = useState(false);
  const [runId, setRunId] = useState(0);
  const [ui, setUi] = useState<UiState>({ phase: "title", hint: false, flash: null, preload: false });
  // Akt 1 pausiert, sobald das Aquarell ihn ganz verdeckt
  const [covered, setCovered] = useState(false);
  const [direct, setDirect] = useState(false); // ?akt=2 springt direkt in die Aquarellwelt
  // Prüfmodus ?shot=12 erst nach dem Laden lesen (sonst passt das HTML nicht zum Server-Render)
  const [shot, setShot] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const p = query.get("shot");
    if (query.get("akt") === "2") {
      setDirect(true);
      setUi({ phase: "end", hint: false, flash: null, preload: true });
    }
    setShot(p === null ? null : Number(p));
    setReady(true);
  }, []);
  const onUi = useCallback((u: Partial<UiState>) => setUi((s) => ({ ...s, ...u })), []);

  useEffect(() => {
    if (!ui.flash) return;
    const id = setTimeout(() => setUi((s) => ({ ...s, flash: null })), 1600);
    return () => clearTimeout(id);
  }, [ui.flash]);
  useEffect(() => () => audio.current?.stop(), []);

  const start = async () => {
    if (!audio.current) audio.current = new AudioEngine();
    await audio.current.start();
    audio.current.setSection("intro");
    setStarted(true);
    setUi({ phase: "intro", hint: false, flash: null, preload: false });
  };
  const onCovered = useCallback(() => setCovered(true), []);
  const again = () => {
    audio.current?.setSection("intro");
    setCovered(false);
    setDirect(false);
    setStarted(true);
    setUi({ phase: "intro", hint: false, flash: null, preload: false });
    setRunId((r) => r + 1);
  };

  const cinema = (shot !== null || ui.phase !== "title") && ui.phase !== "end";

  return (
    <>
      <Canvas frameloop={covered || direct ? "never" : "always"} shadows dpr={[1, 2]} gl={{ antialias: true }} camera={{ fov: 40, near: 1, far: 30000, position: [240, 140, -200] }}>
        <Suspense fallback={null}>
          {ready && !direct && <World runId={runId} started={started || shot !== null} audio={audio} shot={shot} onUi={onUi} />}
          <EffectComposer multisampling={4}>
            {/* Kontaktschatten zwischen Noppen, in Fugen und unter der Figur */}
            <N8AO aoRadius={7} distanceFalloff={1.5} intensity={2.2} quality="medium" halfRes />
            <Bloom mipmapBlur intensity={0.55} luminanceThreshold={0.97} luminanceSmoothing={0.2} />
            <Vignette offset={0.28} darkness={0.62} />
            <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.2} />
            <ToneMapping mode={ToneMappingMode.AGX} />
          </EffectComposer>
        </Suspense>
      </Canvas>

      <div className={`bars ${cinema ? "on" : ""}`}>
        <i />
        <i />
      </div>

      {ready && shot === null && ui.phase === "title" && (
        <div className="title">
          <h1>Portfolio</h1>
          <p>Ein Sprung durch fünf Welten</p>
          <button onClick={start}>Starten · mit Ton</button>
          <small>Kopfhörer empfohlen</small>
        </div>
      )}
      {ui.phase === "intro" && shot === null && <div className="chapter">Akt 1 · Klemmbaustein</div>}
      {ui.hint && ui.phase === "fall" && <div className="hint-fall">Steuern: Maus, Finger oder WASD</div>}
      {ui.flash && <div className="flash">{ui.flash}</div>}
      {(ui.preload || ui.phase === "end") && (
        <WatercolorAct active={ui.phase === "end"} shot={direct ? shot : null} audio={audio} onCovered={onCovered} onRestart={again} />
      )}
    </>
  );
}
