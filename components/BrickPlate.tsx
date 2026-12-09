"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { brickWallTexture } from "@/lib/bricks";
import { SHAFT_DEPTH } from "./FallWorld";

// Masse in mm, passend zu blender/scene_jump.py
export const PITCH = 8;
export const HOLE_R = 24;
export const PLATE_H = 3.2;

/** Grüne Bauplatte mit rundem Loch in der Mitte und dunklem Schacht darunter. */
export default function BrickPlate({ studs = 48 }: { studs?: number }) {
  const half = (studs * PITCH) / 2;
  const plastic = useMemo(
    () => new THREE.MeshPhysicalMaterial({ color: "#2f7d32", roughness: 0.42, clearcoat: 0.08, clearcoatRoughness: 0.35, envMapIntensity: 0.7 }),
    [],
  );

  const wall = useMemo(() => {
    const t = brickWallTexture();
    t.repeat.set(4, SHAFT_DEPTH / 70);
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
      {/* Schacht: gemauerte Röhre, unten offen in die Tiefe */}
      <mesh position={[0, -PLATE_H - SHAFT_DEPTH / 2, 0]} material={wall}>
        <cylinderGeometry args={[HOLE_R, HOLE_R, SHAFT_DEPTH, 64, 1, true]} />
      </mesh>
    </group>
  );
}
