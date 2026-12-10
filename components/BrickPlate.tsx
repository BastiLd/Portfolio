"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { brickWallTexture } from "@/lib/bricks";
import { hazardTexture } from "@/lib/textures";
import { SHAFT_DEPTH, SHAFT_R } from "./FallWorld";

// Masse in mm, passend zu blender/scene_jump.py
export const PITCH = 8;
export const HOLE_R = 34;
export const PLATE_H = 3.2;
const NECK = 50;

/** Grüne Bauplatte mit rundem Loch in der Mitte und dunklem Schacht darunter. */
export default function BrickPlate({ studs = 48 }: { studs?: number }) {
  const half = (studs * PITCH) / 2;
  const plastic = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: "#2f7d32", roughness: 0.42, clearcoat: 0.08, clearcoatRoughness: 0.35, envMapIntensity: 0.7 }),
    [],
  );

  const wall = useMemo(() => {
    const t = brickWallTexture();
    t.repeat.set(4, NECK / 70);
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.BackSide });
  }, []);

  const plateGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-half, -half);
    s.lineTo(half, -half);
    s.lineTo(half, half);
    s.lineTo(-half, half);
    s.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, 0, HOLE_R, 0, Math.PI * 2, true);
    s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: PLATE_H, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 2, curveSegments: 64 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, -PLATE_H, 0);
    return g;
  }, [half]);

  const positions = useMemo(() => {
    const p: [number, number][] = [];
    for (let i = 0; i < studs; i++)
      for (let j = 0; j < studs; j++) {
        const x = -half + PITCH * (i + 0.5);
        const z = -half + PITCH * (j + 0.5);
        if (Math.hypot(x, z) >= HOLE_R + 2.6) p.push([x, z]);
      }
    return p;
  }, [studs, half]);

  const studRef = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    positions.forEach(([x, z], i) => {
      m.makeTranslation(x, 0.85, z);
      studRef.current!.setMatrixAt(i, m);
    });
    studRef.current!.instanceMatrix.needsUpdate = true;
  }, [positions]);

  return (
    <group>
      <mesh geometry={plateGeo} material={plastic} receiveShadow castShadow />
      <instancedMesh ref={studRef} args={[undefined, undefined, positions.length]} material={plastic} castShadow receiveShadow>
        <cylinderGeometry args={[2.4, 2.4, 1.7, 24]} />
      </instancedMesh>
      {/* Hals: gemauert, so breit wie das Loch */}
      <mesh position={[0, -PLATE_H - NECK / 2, 0]} material={wall}>
        <cylinderGeometry args={[HOLE_R, HOLE_R, NECK, 64, 1, true]} />
      </mesh>
      <Shaft />
    </group>
  );
}

/**
 * Der lange Schacht unter dem Hals: breiter, mit Warnringen und Lichtleisten,
 * die beim Fall von oben gesehen vorbeirasen.
 */
function Shaft() {
  const top = -PLATE_H - NECK;
  const len = SHAFT_DEPTH - NECK;
  const mats = useMemo(() => {
    const w = brickWallTexture();
    w.repeat.set(8, len / 70);
    const hz = hazardTexture();
    hz.repeat.set(1, 1);
    const hzSide = hazardTexture();
    hzSide.repeat.set(14, 1);
    return {
      wall: new THREE.MeshStandardMaterial({ map: w, color: "#9aa0ab", roughness: 0.8, metalness: 0.2, side: THREE.BackSide }),
      ringTop: new THREE.MeshStandardMaterial({ map: hz, roughness: 0.5, metalness: 0.1 }),
      ringMetal: new THREE.MeshStandardMaterial({ color: "#3a3d45", roughness: 0.45, metalness: 0.6 }),
      ringSide: new THREE.MeshStandardMaterial({ map: hzSide, roughness: 0.5, side: THREE.BackSide }),
      lamp: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#cfe6ff", emissiveIntensity: 5 }),
      lampWarm: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffb066", emissiveIntensity: 5 }),
    };
  }, [len]);
  // Warnstreifen als schmales Band am Innenrand, UV entlang des Umfangs
  const bandGeo = useMemo(() => {
    const g = new THREE.RingGeometry(RING_IN, RING_IN + 4, 128, 1);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const a = Math.atan2(y, x) / (Math.PI * 2) + 0.5;
      uv.setXY(i, a * 18, (Math.hypot(x, y) - RING_IN) / 4);
    }
    return g;
  }, []);
  const rings = useMemo(() => {
    const ys: number[] = [];
    for (let y = top - 60; y > -SHAFT_DEPTH + 20; y -= 110) ys.push(y);
    return ys;
  }, [top]);
  const lamps = useMemo(() => {
    const l: { pos: [number, number, number]; rot: number; warm: boolean }[] = [];
    rings.forEach((y, i) => {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + (i % 2) * 0.5;
        l.push({ pos: [Math.cos(a) * (SHAFT_R - 1), y - 55, Math.sin(a) * (SHAFT_R - 1)], rot: -a, warm: (i + k) % 5 === 0 });
      }
    });
    return l;
  }, [rings]);
  return (
    <group>
      <mesh position={[0, top - len / 2, 0]} material={mats.wall}>
        <cylinderGeometry args={[SHAFT_R, SHAFT_R, len, 72, 1, true]} />
      </mesh>
      {/* Deckel zwischen Hals und Schacht, von unten sichtbar */}
      <mesh position={[0, top, 0]} rotation-x={Math.PI / 2} material={mats.wall}>
        <ringGeometry args={[HOLE_R, SHAFT_R, 64]} />
      </mesh>
      {rings.map((y) => (
        <group key={y} position={[0, y, 0]}>
          <mesh rotation-x={-Math.PI / 2} material={mats.ringTop} geometry={bandGeo} />
          <mesh rotation-x={-Math.PI / 2} position-y={-0.05} material={mats.ringMetal}>
            <ringGeometry args={[RING_IN + 4, SHAFT_R, 64]} />
          </mesh>
          <mesh position={[0, -3, 0]} material={mats.ringSide}>
            <cylinderGeometry args={[RING_IN, RING_IN, 6, 64, 1, true]} />
          </mesh>
        </group>
      ))}
      {lamps.map((l, i) => (
        <mesh key={i} position={l.pos} rotation-y={l.rot} material={l.warm ? mats.lampWarm : mats.lamp}>
          <boxGeometry args={[1.2, 26, 5]} />
        </mesh>
      ))}
    </group>
  );
}
const RING_IN = 50;
