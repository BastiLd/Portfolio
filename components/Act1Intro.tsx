"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import BrickPlate, { HOLE_R } from "./BrickPlate";
import Figure, { type FigureHandle } from "./Figure";

// Zeitmarken aus blender/scene_jump.py (24 fps)
const T_EDGE = 56 / 24;
const T_TAKEOFF = 72 / 24;
const SKY = "#cfd9e4";

const v = new THREE.Vector3();
const camTarget = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const look = new THREE.Vector3(0, 15, -40);

function CameraRig({ fig, onFallen }: { fig: React.RefObject<FigureHandle | null>; onFallen: () => void }) {
  const { camera } = useThree();
  const fallen = useRef(false);
  const lamp = useRef<THREE.PointLight>(null);
  useEffect(() => {
    camera.position.set(140, 70, -30);
    fallen.current = false;
  }, [camera]);

  useFrame((_, dt) => {
    const h = fig.current;
    if (!h?.root) return;
    h.root.getWorldPosition(v);
    const t = h.time();
    if (t < T_EDGE) {
      // seitlich mitlaufen
      camTarget.set(v.x + 95, v.y + 42, v.z + 30);
      lookTarget.set(v.x, v.y + 18, v.z + 12);
    } else if (t < T_TAKEOFF) {
      // über die Schulter ins Loch schauen
      camTarget.set(v.x + 35, v.y + 70, v.z - 75);
      lookTarget.set(0, 0, 0);
    } else {
      // hinterher, von oben in den Schacht
      camTarget.set(v.x * 0.25, v.y + 90, v.z * 0.25 - 6);
      lookTarget.set(v.x, v.y, v.z);
    }
    // Im Schacht bleibt die Kamera innerhalb der Lochwand
    if (camTarget.y < 6) {
      const r = Math.hypot(camTarget.x, camTarget.z);
      const max = HOLE_R - 8;
      if (r > max) camTarget.set((camTarget.x / r) * max, camTarget.y, (camTarget.z / r) * max);
    }
    const snap = typeof window !== "undefined" && window.location.search.includes("t=");
    const k = snap ? 1 : 1 - Math.exp(-Math.min(dt, 1 / 20) * (t < T_TAKEOFF ? 3.2 : 5));
    camera.position.lerp(camTarget, k);
    if (camera.position.y < 6) {
      const r = Math.hypot(camera.position.x, camera.position.z);
      const max = HOLE_R - 8;
      if (r > max) camera.position.set((camera.position.x / r) * max, camera.position.y, (camera.position.z / r) * max);
    }
    look.lerp(lookTarget, k);
    camera.lookAt(look);
    // Licht, das mitfällt: hält die Figur im dunklen Schacht lesbar
    lamp.current?.position.copy(camera.position);
    if (lamp.current) lamp.current.intensity = THREE.MathUtils.clamp(-v.y / 40, 0, 1) * 9000;
    if (!fallen.current && v.y < -260) {
      fallen.current = true;
      onFallen();
    }
  });
  return <pointLight ref={lamp} color="#ffd9a8" intensity={0} distance={300} decay={2} />;
}

function Scene({ runId, onFallen }: { runId: number; onFallen: () => void }) {
  const fig = useRef<FigureHandle>(null);
  useEffect(() => {
    fig.current?.play();
  }, [runId]);
  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 260, 620]} />
      <hemisphereLight args={["#eef3ff", "#3c5a3a", 0.9]} />
      <directionalLight
        position={[-120, 220, 140]}
        intensity={2.4}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-160}
        shadow-camera-right={160}
        shadow-camera-top={160}
        shadow-camera-bottom={-160}
        shadow-camera-near={10}
        shadow-camera-far={700}
        shadow-bias={-0.0004}
      />
      <directionalLight position={[160, 60, -120]} intensity={0.6} color="#dfe8ff" />
      <BrickPlate />
      <Figure ref={fig} />
      <CameraRig key={runId} fig={fig} onFallen={onFallen} />
    </>
  );
}

export default function Act1Intro() {
  const [runId, setRunId] = useState(0);
  const [done, setDone] = useState(false);
  return (
    <>
      <Canvas shadows dpr={[1, 2]} camera={{ fov: 40, near: 1, far: 3000, position: [140, 70, -30] }}>
        <Suspense fallback={null}>
          <Scene runId={runId} onFallen={() => setDone(true)} />
        </Suspense>
      </Canvas>
      <div className="overlay" style={{ opacity: done ? 1 : 0, background: "#000" }}>
        <p>Akt 1 · Der Fall folgt hier.</p>
        {done && <button
          onClick={() => {
            setDone(false);
            setRunId((r) => r + 1);
          }}
        >
          Nochmal springen
        </button>}
      </div>
      <div className="hint">Prototyp · Akt 1 Anfang</div>
    </>
  );
}
