"use client";
import type { ThreeEvent } from "@react-three/fiber";
import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bannerAtlas, PLAQUE_BAYS, PLAQUE_GRID, plaqueAtlas, plateAtlas, PLATE_GRID } from "@/lib/archive/atlas";
import { BAYS, BAY_W, FLOOR_Y, LAST, PLAQUE, POST, PRE, R, RISE, SILL, TOP_Y, WALK, bayMatrix, buildAt } from "@/lib/archive/layout";
import { CATEGORIES, PROJECTS } from "@/lib/archive/projects";
import { brickGeometry, rng } from "@/lib/bricks";
import { bayGeometry, doorGeometry } from "./bayGeometry";
import { engrave, engraveUniforms, INK, PAPER } from "./engrave";

const m = new THREE.Matrix4();
const flip = new THREE.Matrix4().makeRotationY(Math.PI);

/** Lage der Steine-Tafel in der Nische: x rechts, y oben, z zum Betrachter, Breite 1 */
export function plaqueMatrix(i: number, out = new THREE.Matrix4()) {
  return bayMatrix(i, out)
    .multiply(m.makeTranslation(0, SILL + 0.03 + PLAQUE / 2, 0.42))
    .multiply(flip)
    .multiply(new THREE.Matrix4().makeRotationX(-0.07))
    .multiply(new THREE.Matrix4().makeScale(PLAQUE, PLAQUE, PLAQUE));
}

function setInstances(mesh: THREE.InstancedMesh, mats: THREE.Matrix4[]) {
  mats.forEach((mat, i) => mesh.setMatrixAt(i, mat));
  mesh.instanceMatrix.needsUpdate = true;
}

/** Schilder und Banner: gedruckte Schrift, ohne Schraffur, verblasst wie der Rest mit der Entfernung */
function printMaterial(map: THREE.Texture) {
  const mat = new THREE.MeshBasicMaterial({ map });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, engraveUniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vDist;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvDist = -mvPosition.z;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uPaper; uniform vec2 uFade; uniform float uQuiet; varying float vDist;")
      .replace("#include <opaque_fragment>", "outgoingLight = mix(uPaper, outgoingLight, mix(1.0, 0.3, smoothstep(uFade.x, uFade.y, vDist)) * mix(1.0, 0.34, uQuiet));\n#include <opaque_fragment>");
  };
  mat.customProgramCacheKey = () => "archive-print";
  return mat;
}

function atlasPlane(w: number, h: number, c: number, r: number, grid: THREE.Vector2) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (c + uv.getX(i)) / grid.x, 1 - (r + 1 - uv.getY(i)) / grid.y);
  return g;
}

export default function Tower({
  font,
  position,
  hidden,
  onPick,
}: {
  font: string;
  position: React.RefObject<number>;
  hidden: React.RefObject<number>;
  onPick: (bay: number) => void;
}) {
  const solid = useRef<THREE.InstancedMesh>(null);
  const ruin = useRef<THREE.InstancedMesh>(null);
  const doors = useRef<THREE.InstancedMesh>(null);
  const plaques = useRef<THREE.InstancedMesh>(null);
  const proxy = useRef<THREE.InstancedMesh>(null);
  const heap = useRef<THREE.InstancedMesh>(null);

  const all = useMemo(() => {
    const list: { i: number; build: number }[] = [];
    // Zwei Windungen unter der ersten Nische: sie verschwinden im Boden
    for (let i = -PRE * 2; i <= LAST + POST; i++) list.push({ i, build: buildAt(i) });
    return { solid: list.filter((b) => b.build >= 1), ruin: list.filter((b) => b.build < 1) };
  }, []);
  const doorBays = useMemo(() => BAYS.filter((b) => b.project?.category === "closed"), []);

  const geo = useMemo(() => {
    const withBuild = (list: { build: number }[]) => {
      const g = bayGeometry();
      g.setAttribute("aBuild", new THREE.InstancedBufferAttribute(new Float32Array(list.map((b) => b.build)), 1));
      return g;
    };
    const plaque = new THREE.BoxGeometry(1, 1, 0.09);
    plaque.setAttribute(
      "aCell",
      new THREE.InstancedBufferAttribute(new Float32Array(PLAQUE_BAYS.flatMap((b, i) => [i % PLAQUE_GRID.x, Math.floor(i / PLAQUE_GRID.x), b.index])), 3),
    );
    return { solid: withBuild(all.solid), ruin: withBuild(all.ruin), door: doorGeometry(), plaque, brick: brickGeometry(2, 4, 9.6) };
  }, [all]);

  const mat = useMemo(() => {
    const plaque = new THREE.MeshLambertMaterial();
    const uniforms = {
      uAtlas: { value: plaqueAtlas() },
      uGrid: { value: PLAQUE_GRID },
      uFocus: { value: 0 },
      uHide: { value: -99 },
    };
    plaque.userData.uniforms = uniforms;
    return {
      bay: engrave(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), "bay"),
      plain: engrave(new THREE.MeshLambertMaterial()),
      plaque: engrave(plaque, "plaque"),
      uniforms,
    };
  }, []);

  const prints = useMemo(() => {
    const plates = PROJECTS.map((p, k) => {
      const bay = BAYS.find((b) => b.project === p)!.index;
      return atlasPlane(2.15, 0.42, k % PLATE_GRID.x, Math.floor(k / PLATE_GRID.x), PLATE_GRID).applyMatrix4(
        bayMatrix(bay).multiply(new THREE.Matrix4().makeTranslation(0, 0.5, -0.05)).multiply(flip),
      );
    });
    const grid = new THREE.Vector2(CATEGORIES.length, 1);
    const banners = CATEGORIES.map((c, k) => {
      const bay = BAYS.find((b) => b.banner === c.id)!.index;
      return atlasPlane(1.9, 3.8, k, 0, grid).applyMatrix4(
        bayMatrix(bay).multiply(new THREE.Matrix4().makeTranslation(0, 2.25, -0.3)).multiply(flip),
      );
    });
    return {
      plates: { geometry: mergeGeometries(plates)!, material: printMaterial(plateAtlas(font)) },
      banners: { geometry: mergeGeometries(banners)!, material: printMaterial(bannerAtlas(font)) },
    };
  }, [font]);
  useEffect(
    () => () => {
      for (const p of Object.values(prints)) {
        p.geometry.dispose();
        p.material.map?.dispose();
        p.material.dispose();
      }
    },
    [prints],
  );

  // Am Boden liegt, was beim Fall in Akt 1 zerbrochen ist
  const HEAP = 420;
  useLayoutEffect(() => {
    setInstances(solid.current!, all.solid.map((b) => bayMatrix(b.i)));
    setInstances(ruin.current!, all.ruin.map((b) => bayMatrix(b.i)));
    setInstances(doors.current!, doorBays.map((b) => bayMatrix(b.index)));
    setInstances(plaques.current!, PLAQUE_BAYS.map((b) => plaqueMatrix(b.index)));
    setInstances(
      proxy.current!,
      BAYS.map((b) => bayMatrix(b.index).multiply(new THREE.Matrix4().makeTranslation(0, 1.9, -0.1))),
    );
    const r = rng(11);
    const s = 0.045;
    setInstances(
      heap.current!,
      Array.from({ length: HEAP }, () => {
        const a = r() * Math.PI * 2;
        const rad = Math.pow(r(), 0.8) * 6;
        const h = Math.max(0, 1 - rad / 5) * 2.2 * r();
        return new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * rad, FLOOR_Y + 0.2 + h, Math.sin(a) * rad),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)),
          new THREE.Vector3(s, s, s),
        );
      }),
    );
  }, [all, doorBays]);

  useFrame(() => {
    mat.uniforms.uFocus.value = position.current;
    mat.uniforms.uHide.value = hidden.current;
  });

  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6 || e.instanceId === undefined) return;
    e.stopPropagation();
    onPick(e.instanceId);
  };

  return (
    <group>
      <instancedMesh ref={solid} args={[geo.solid, mat.bay, all.solid.length]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={ruin} args={[geo.ruin, mat.bay, all.ruin.length]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={doors} args={[geo.door, mat.plain, doorBays.length]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={plaques} args={[geo.plaque, mat.plaque, PLAQUE_BAYS.length]} frustumCulled={false} receiveShadow />
      <instancedMesh ref={heap} args={[geo.brick, mat.plain, HEAP]} frustumCulled={false} receiveShadow />
      <mesh geometry={prints.plates.geometry} material={prints.plates.material} frustumCulled={false} />
      <mesh geometry={prints.banners.geometry} material={prints.banners.material} frustumCulled={false} />
      <mesh position-y={FLOOR_Y} rotation-x={-Math.PI / 2} material={mat.plain} receiveShadow>
        <circleGeometry args={[R + 1, 64]} />
      </mesh>
      {/* einfache Klickflächen, damit nicht gegen jeden Stein geprüft wird */}
      <instancedMesh ref={proxy} args={[undefined, undefined, BAYS.length]} frustumCulled={false} onClick={pick} visible={false}>
        <boxGeometry args={[BAY_W * 0.96, 3.7, 0.3]} />
        <meshBasicMaterial />
      </instancedMesh>
      <Sky />
    </group>
  );
}

/** Offener Himmel über der Baustelle: gestochene Linien, ausgesparte Wolken */
function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: { ink: { value: INK }, paper: { value: PAPER }, uQuiet: engraveUniforms.uQuiet, uSpacing: engraveUniforms.uSpacing },
        vertexShader: `varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform vec3 ink, paper; uniform float uQuiet, uSpacing; varying vec3 d;
          float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
          float nz(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
            return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
          void main(){
            // Waagrecht gezogene Linien, Wolken bleiben als blankes Papier stehen
            vec3 n = normalize(d);
            vec2 p = n.xz / (abs(n.y) + 0.45);
            float cloud = nz(p * 2.2) * 0.55 + nz(p * 4.7 + 3.0) * 0.3 + nz(p * 11.0) * 0.15;
            float cover = 0.34 * smoothstep(0.62, 0.36, cloud) * smoothstep(-0.25, 0.75, n.y);
            float c = asin(clamp(n.y, -1.0, 1.0)) + (nz(p * 9.0) - 0.5) * 0.012;
            float fw = max(length(vec2(dFdx(c), dFdy(c))), 1e-6);
            float lvl = log2(1.0 / (fw * uSpacing * 1.3));
            float f = exp2(floor(lvl)), k = fract(lvl), toPx = 1.0 / (fw * f);
            float w = cover * toPx * 0.5;
            float l1 = smoothstep(w + 0.6, w - 0.6, abs(fract(c * f - 0.5) - 0.5) * toPx);
            float l2 = smoothstep(w * k + 0.6, w * k - 0.6, abs(fract(c * f) - 0.5) * toPx) * k;
            float ln = max(l1, l2) * smoothstep(0.0, 0.4, w);
            gl_FragColor = vec4(mix(paper, ink, ln * 0.6 * (1.0 - 0.66 * uQuiet)), 1.0);
          }`,
      }),
    [],
  );
  return (
    <mesh position-y={TOP_Y - 14} material={mat} renderOrder={-1} frustumCulled={false}>
      <sphereGeometry args={[85, 48, 24]} />
    </mesh>
  );
}

export const WALKER_R = R - WALK * 0.52;
export const stepHeight = (u: number) => {
  // Jede Nische ist eine Stufe, zwischen zwei Stufen kurz ansteigen
  const k = Math.floor(u + 0.5);
  const f = u + 0.5 - k;
  return (k + THREE.MathUtils.smoothstep(f, 0.94, 1.0)) * RISE;
};
