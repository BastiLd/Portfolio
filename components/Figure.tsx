"use client";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const FIGURE_URL = `${BASE}/models/figure.glb`;

/**
 * Austauschbare Teile der Figur: Materialname im GLB -> Dateiname im Skin-Ordner.
 * Ein neuer Skin ist ein Ordner unter public/skins/<name>/ mit denselben PNGs.
 */
const SKIN_SLOTS: Record<string, string> = {
  M_torso: "torso.png",
  M_sleeve: "sleeve.png",
  M_pants: "pants.png",
  M_shoe: "shoe.png",
  M_hair: "hair.png",
};
export type Expression = "neutral" | "surprised" | "happy";
const FACE_FILES: Record<Expression, string> = {
  neutral: "head.png",
  surprised: "head_surprised.png",
  happy: "head_happy.png",
};

export type FigureParts = Record<"fig" | "head" | "torso" | "arm_L" | "arm_R" | "hand_L" | "hand_R" | "leg_L" | "leg_R", THREE.Object3D>;

export type FigureHandle = {
  parts: FigureParts;
  mixer: THREE.AnimationMixer;
  duration: number;
  /** Blender-Animation ab Zeitpunkt t starten */
  play: (t?: number) => void;
  /** Animation anhalten, Figur wird ab jetzt per Code bewegt */
  release: () => void;
  setExpression: (e: Expression) => void;
  /** Grundstellung der Arme (Neigung aus Blender), damit Code-Posen darauf aufbauen */
  restArm: { L: THREE.Euler; R: THREE.Euler };
  restHead: THREE.Euler;
  restHand: { L: number; R: number };
};

function prepTexture(tex: THREE.Texture) {
  tex.flipY = false; // glTF-Konvention
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 8;
  return tex;
}

const Figure = forwardRef<FigureHandle, { skin?: string }>(function Figure({ skin = "pixel-miner" }, ref) {
  const { scene, animations } = useGLTF(FIGURE_URL);
  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const actions = useMemo(() => animations.map((c) => mixer.clipAction(c)), [animations, mixer]);
  const duration = useMemo(() => Math.max(...animations.map((a) => a.duration)), [animations]);
  const faces = useRef<Partial<Record<Expression, THREE.Texture>>>({});
  const headMat = useRef<THREE.MeshStandardMaterial | null>(null);
  const blinkTex = useRef<THREE.Texture | null>(null);
  const expr = useRef<Expression>("neutral");
  const blink = useRef({ next: 1.8, until: 0 });

  const parts = useMemo(() => {
    const p = {} as FigureParts;
    for (const n of ["fig", "head", "torso", "arm_L", "arm_R", "hand_L", "hand_R", "leg_L", "leg_R"] as const)
      p[n] = scene.getObjectByName(n)!;
    return p;
  }, [scene]);
  const restArm = useMemo(() => ({ L: parts.arm_L.rotation.clone(), R: parts.arm_R.rotation.clone() }), [parts]);
  const restHead = useMemo(() => parts.head.rotation.clone(), [parts]);
  const restHand = useMemo(() => ({ L: parts.hand_L.rotation.z, R: parts.hand_R.rotation.z }), [parts]);

  useEffect(() => {
    const loader = new THREE.TextureLoader();
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]) as THREE.MeshStandardMaterial[];
      for (const m of mats) {
        // Plastik: leichter Glanz, Spiegelungen aus der Umgebung
        m.envMapIntensity = 0.9;
        m.roughness = Math.min(m.roughness, 0.32);
        if (m.name === "M_head") headMat.current = m;
        const file = SKIN_SLOTS[m.name];
        if (file)
          loader.load(`${BASE}/skins/${skin}/${file}`, (tex) => {
            m.map = prepTexture(tex);
            m.needsUpdate = true;
          });
      }
    });
    for (const [e, file] of Object.entries(FACE_FILES))
      loader.load(`${BASE}/skins/${skin}/${file}`, (tex) => {
        faces.current[e as Expression] = prepTexture(tex);
        if (e === "neutral" && headMat.current) {
          headMat.current.map = faces.current.neutral!;
          headMat.current.needsUpdate = true;
        }
      });
    loader.load(`${BASE}/skins/${skin}/head_blink.png`, (tex) => (blinkTex.current = prepTexture(tex)));
  }, [scene, skin]);

  // Blinzeln: alle paar Sekunden kurz die Augen zu, manchmal doppelt
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const b = blink.current;
    const m = headMat.current;
    if (!m || !blinkTex.current || expr.current !== "neutral") return;
    if (t > b.next) {
      b.until = t + 0.11;
      b.next = t + (Math.random() < 0.2 ? 0.25 : 2.2 + Math.random() * 3);
    }
    const want = t < b.until ? blinkTex.current : faces.current.neutral;
    if (want && m.map !== want) m.map = want; // gleiche Shader-Variante, kein Neu-Kompilieren nötig
  });

  useImperativeHandle(
    ref,
    () => ({
      parts,
      mixer,
      duration,
      restArm,
      restHead,
      restHand,
      play: (t = 0) => {
        mixer.stopAllAction();
        actions.forEach((a) => {
          a.reset();
          a.paused = false;
          a.setLoop(THREE.LoopOnce, 1);
          a.clampWhenFinished = true;
          a.play();
        });
        mixer.setTime(t);
      },
      release: () => {
        actions.forEach((a) => (a.paused = true));
      },
      setExpression: (e) => {
        expr.current = e;
        const tex = faces.current[e];
        if (tex && headMat.current && headMat.current.map !== tex) {
          headMat.current.map = tex;
          headMat.current.needsUpdate = true;
        }
      },
    }),
    [parts, mixer, duration, restArm, restHead, restHand, actions],
  );

  return <primitive object={scene} />;
});

useGLTF.preload(FIGURE_URL);
export default Figure;
