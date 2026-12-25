"use client";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { STEP_A, WALK, R } from "@/lib/archive/layout";
import { FIGURE_URL } from "../Figure";
import { stepHeight } from "./Tower";
import { engrave } from "./engrave";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const SKIN = "pixel-miner";
const FILES: Record<string, string> = {
  M_torso: "torso.png",
  M_sleeve: "sleeve.png",
  M_pants: "pants.png",
  M_shoe: "shoe.png",
  M_hair: "hair.png",
  M_head: "head.png",
};
const SCALE = 0.047; // Modell ist in Millimetern gebaut
const RAD = R - WALK * 0.55;

/** Die Figur aus Akt 1, hier selbst als Stich. Sie geht den Gang entlang, während man blättert. */
export default function Walker({ position, onStep }: { position: React.RefObject<number>; onStep: () => void }) {
  const { scene } = useGLTF(FIGURE_URL);
  const root = useRef<THREE.Group>(null);
  const body = useMemo(() => {
    const s = scene.clone(true);
    const fig = s.getObjectByName("fig")!;
    fig.position.set(0, 0.7, 0);
    const mats = new Map<string, THREE.MeshLambertMaterial>();
    s.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const old = mesh.material as THREE.MeshStandardMaterial;
      if (!mats.has(old.name)) mats.set(old.name, engrave(new THREE.MeshLambertMaterial({ name: old.name, map: old.map, color: old.map ? "#ffffff" : old.color })));
      mesh.material = mats.get(old.name)!;
    });
    const part = (n: string) => s.getObjectByName(n)!;
    const parts = { fig, head: part("head"), armL: part("arm_L"), armR: part("arm_R"), legL: part("leg_L"), legR: part("leg_R") };
    return { s, mats, parts, armRest: [parts.armL.rotation.x, parts.armR.rotation.x] };
  }, [scene]);

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    for (const [name, file] of Object.entries(FILES))
      loader.load(`${BASE}/skins/${SKIN}/${file}`, (t) => {
        const mat = body.mats.get(name);
        if (!mat) return;
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = t.minFilter = THREE.NearestFilter;
        t.generateMipmaps = false;
        mat.map = t;
        mat.color.set("#ffffff");
        mat.needsUpdate = true;
      });
  }, [body]);

  const st = useRef({ last: position.current, phase: 0, amp: 0, yaw: null as number | null, t: 0, side: 0 });
  useFrame((_, dt) => {
    const s = st.current;
    const g = root.current!;
    s.t += dt;
    const u = position.current - 0.6;
    const du = position.current - s.last;
    s.last = position.current;
    const speed = du / Math.max(dt, 1e-3);
    const moving = Math.min(1, Math.abs(speed) / 0.8);
    s.amp += (moving - s.amp) * (1 - Math.exp(-dt * 10));
    s.phase += Math.min(Math.abs(du) * 5.2, dt * 17);
    const a = u * STEP_A;
    g.position.set(Math.cos(a) * RAD, stepHeight(u), Math.sin(a) * RAD);
    // Blickrichtung: beim Gehen nach vorn, im Stehen halb zum Betrachter, halb zur Tafel
    const dir = Math.abs(speed) > 0.25 ? Math.sign(speed) : 0;
    const fx = dir ? -Math.sin(a) * dir : -Math.cos(a) - Math.sin(a) * 0.85;
    const fz = dir ? Math.cos(a) * dir : -Math.sin(a) + Math.cos(a) * 0.85;
    const want = Math.atan2(fx, fz);
    if (s.yaw === null) s.yaw = want;
    const diff = Math.atan2(Math.sin(want - s.yaw), Math.cos(want - s.yaw));
    s.yaw += diff * (1 - Math.exp(-dt * 9));
    g.rotation.y = s.yaw;
    const sw = Math.sin(s.phase) * 0.75 * s.amp;
    const p = body.parts;
    p.legL.rotation.x = sw;
    p.legR.rotation.x = -sw;
    const breath = Math.sin(s.t * 2.1) * 0.03;
    p.armL.rotation.x = body.armRest[0] - sw * 0.9 + breath;
    p.armR.rotation.x = body.armRest[1] + sw * 0.9 - breath;
    p.fig.position.y = 0.7 + Math.abs(Math.cos(s.phase)) * 0.9 * s.amp;
    p.head.rotation.y = Math.sin(s.t * 0.7) * 0.18 * (1 - s.amp);
    const side = Math.sign(sw);
    if (side !== s.side && s.amp > 0.4) onStep();
    s.side = side;
  });

  return (
    <group ref={root}>
      <primitive object={body.s} scale={SCALE} />
    </group>
  );
}
