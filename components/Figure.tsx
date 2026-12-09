"use client";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { forwardRef, useEffect, useImperativeHandle, useMemo } from "react";
import * as THREE from "three";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const FIGURE_URL = `${BASE}/models/figure.glb`;

/**
 * Austauschbare Teile der Figur: Materialname im GLB -> Dateiname im Skin-Ordner.
 * Ein neuer Skin ist einfach ein Ordner unter public/skins/<name>/ mit denselben PNGs.
 */
const SKIN_SLOTS: Record<string, string> = {
  M_head: "head.png",
  M_torso: "torso.png",
  M_sleeve: "sleeve.png",
  M_pants: "pants.png",
  M_shoe: "shoe.png",
};

export type FigureHandle = {
  root: THREE.Object3D | null;
  play: () => void;
  time: () => number;
  duration: number;
};

type Props = { skin?: string };

const Figure = forwardRef<FigureHandle, Props>(function Figure({ skin = "pixel-miner" }, ref) {
  const { scene, animations } = useGLTF(FIGURE_URL);
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const actions = useMemo(() => animations.map((c) => mixer.clipAction(c)), [animations, mixer]);
  // Eigene Uhr mit begrenztem Zeitschritt: Ruckler oder Ladepausen lassen keine Animation ueberspringen.
  // ?t=3.2 friert die Szene zum Pruefen auf diesem Zeitpunkt ein.
  const frozen = useMemo(() => {
    if (typeof window === "undefined") return null;
    const t = new URLSearchParams(window.location.search).get("t");
    return t === null ? null : Number(t);
  }, []);
  useFrame((_, dt) => {
    if (frozen !== null) mixer.setTime(frozen);
    else mixer.update(Math.min(dt, 1 / 20));
  });
  const duration = useMemo(() => Math.max(...animations.map((a) => a.duration)), [animations]);

  // Skin austauschen: Texturen aus public/skins/<skin>/ laden
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats as THREE.MeshStandardMaterial[]) {
        const file = SKIN_SLOTS[m.name];
        if (!file) continue;
        loader.load(`${BASE}/skins/${skin}/${file}`, (tex) => {
          tex.flipY = false; // glTF-Konvention
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.magFilter = THREE.NearestFilter;
          tex.minFilter = THREE.LinearMipmapLinearFilter;
          tex.anisotropy = 8;
          m.map = tex;
          m.needsUpdate = true;
        });
      }
    });
  }, [scene, skin]);

  useImperativeHandle(
    ref,
    () => ({
      root: scene.getObjectByName("fig") ?? null,
      duration,
      time: () => mixer.time,
      play: () => {
        mixer.stopAllAction();
        mixer.setTime(0);
        actions.forEach((a) => {
          a.reset();
          a.setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
          a.play();
        });
      },
    }),
    [scene, actions, mixer, duration],
  );

  return <primitive object={scene} />;
});

useGLTF.preload(FIGURE_URL);
export default Figure;
