"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { iconCells } from "@/lib/archive/atlas";
import { ICON_SIZE } from "@/lib/archive/icons";
import type { Project } from "@/lib/archive/projects";
import { rng } from "@/lib/bricks";
import { INK } from "./engrave";
import type { StageProps } from "./stage";

const DIST = 4.4; // Abstand der Bühne zur Kamera
const FLY = 1.7; // Sekunden

/** Ein Stein in Einheiten seiner eigenen Kantenlänge, Noppe zeigt zum Betrachter (+z) */
function tileGeometry() {
  const body = new THREE.BoxGeometry(1, 1, 0.42).toNonIndexed();
  const stud = new THREE.CylinderGeometry(0.31, 0.31, 0.2, 16, 1).toNonIndexed();
  stud.rotateX(Math.PI / 2).translate(0, 0, 0.31);
  const mark = (g: THREE.BufferGeometry, v: number) =>
    g.setAttribute("isStud", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(v), 1));
  mark(body, 0);
  mark(stud, 1);
  return mergeGeometries([body, stud])!;
}

function build(project: Project, narrow: boolean) {
  const image = project.image;
  const cols = image ? (image.aspect > 1 ? (narrow ? 40 : 60) : narrow ? 22 : 30) : ICON_SIZE;
  const rows = image ? Math.round(cols / image.aspect) : ICON_SIZE;
  const cells: { c: number; r: number; lift: number }[] = [];
  let map: THREE.Texture;
  if (image) {
    const corner = image.aspect > 1 ? 1.2 : 3;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const dx = Math.max(0, corner - (c + 0.5), c + 0.5 - (cols - corner));
        const dy = Math.max(0, corner - (r + 0.5), r + 0.5 - (rows - corner));
        if (dx * dx + dy * dy <= corner * corner) cells.push({ c, r, lift: 0 });
      }
    map = new THREE.TextureLoader().load(image.src);
    map.anisotropy = 8;
  } else {
    const data = new Uint8Array(cols * rows * 4);
    for (const { c, r, color, raised } of iconCells(project)) {
      cells.push({ c, r, lift: raised ? 0.45 : 0 });
      const v = parseInt(color.slice(1), 16);
      data.set([v >> 16, (v >> 8) & 255, v & 255, 255], ((rows - 1 - r) * cols + c) * 4);
    }
    map = new THREE.DataTexture(data, cols, rows);
    map.magFilter = map.minFilter = THREE.NearestFilter;
    map.needsUpdate = true;
  }
  map.colorSpace = THREE.SRGBColorSpace;

  const geometry = tileGeometry();
  const rnd = rng(project.slug.length * 97 + 5);
  geometry.setAttribute("aCell", new THREE.InstancedBufferAttribute(new Float32Array(cells.flatMap((c) => [c.c, c.r, c.lift])), 3));
  geometry.setAttribute("aRnd", new THREE.InstancedBufferAttribute(new Float32Array(cells.flatMap(() => [rnd(), rnd(), rnd()])), 3));

  const uniforms = {
    uGridS: { value: new THREE.Vector2(cols, rows) },
    uFrom: { value: new THREE.Matrix4() },
    uTo: { value: new THREE.Matrix4() },
    uT: { value: 0 },
    uSharp: { value: 0 },
    uPtr: { value: new THREE.Vector3(9, 9, 0) },
    uInkS: { value: INK },
  };
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.34, metalness: 0 });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        attribute vec3 aCell; attribute vec3 aRnd; attribute float isStud;
        uniform vec2 uGridS; uniform mat4 uFrom, uTo; uniform float uT, uSharp; uniform vec3 uPtr;
        varying vec2 vCellUv, vFine; varying float vArrive; varying vec4 vLoc; varying vec3 vFace;
        mat3 spin(vec3 a, float t){ a = normalize(a); float s = sin(t), c = cos(t), o = 1.0 - c;
          return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.z*a.x-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.z*a.x+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
        float tileT(){ float d = aRnd.x * 0.45 + length((aCell.xy + 0.5) / uGridS - 0.5) * 0.4;
          return smoothstep(0.0, 1.0, clamp(uT * 1.75 - d, 0.0, 1.0)); }`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        /* glsl */ `float tt = tileT();
        mat3 rot = spin(aRnd - 0.5 + 0.001, sin(tt * 3.14159) * (3.0 + aRnd.y * 5.0));
        vec3 objectNormal = normalize(mix(normalize(mat3(uFrom) * normal), normalize(mat3(uTo) * normal), tt));
        objectNormal = rot * objectNormal;`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `vec2 g = vec2((aCell.x + 0.5) / uGridS.x - 0.5, (0.5 - (aCell.y + 0.5) / uGridS.y) * uGridS.y / uGridS.x);
        vec3 lp = position;
        // Scharfes Bild: Noppen sinken ein
        if (isStud > 0.5) lp.z -= 0.25 * uSharp;
        lp.z += aCell.z * (lp.z > 0.0 ? 1.0 : 0.0);
        // Steine weichen dem Zeiger aus
        float near = exp(-dot(g - uPtr.xy, g - uPtr.xy) * 90.0) * uPtr.z * (1.0 - uSharp);
        vec3 centre = vec3(g, near * 0.10);
        vec3 off = lp / uGridS.x;
        vec3 a = (uFrom * vec4(centre, 1.0)).xyz, b = (uTo * vec4(centre, 1.0)).xyz;
        vec3 oa = mat3(uFrom) * off, ob = mat3(uTo) * off;
        float arc = sin(tt * 3.14159);
        vec3 transformed = mix(a, b, tt) + rot * mix(oa, ob, tt);
        transformed += normalize(mat3(uTo) * vec3(1.0, 0.0, 0.0)) * (aRnd.y - 0.5) * arc * 2.6;
        transformed.y += (0.35 + aRnd.z) * arc * 0.8;
        vArrive = tt; vLoc = vec4(position, isStud); vFace = vec3(normal.xy, aRnd.y);
        vCellUv = vec2((aCell.x + 0.5) / uGridS.x, 1.0 - (aCell.y + 0.5) / uGridS.y);
        vFine = vCellUv + clamp(position.xy, -0.5, 0.5) / uGridS;`,
      );
    // Instanzmatrix ist nicht nötig, die Lage kommt aus uFrom und uTo
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uSharp; uniform vec3 uInkS; varying vec2 vCellUv, vFine; varying float vArrive; varying vec4 vLoc; varying vec3 vFace;`,
      )
      .replace(
        "#include <map_fragment>",
        `vec4 tc = mix(textureLod(map, vCellUv, ${image ? "2.0" : "0.0"}), texture2D(map, vFine), uSharp);
        // Aus dem Stich kommt der Stein grau an die Luft und bekommt im Flug seine Farbe
        vec3 grey = mix(uInkS, vec3(0.85), dot(tc.rgb, vec3(0.3, 0.6, 0.1)));
        tc.rgb = mix(grey, tc.rgb, smoothstep(0.05, 0.5, vArrive));
        // Plastik: Schatten der Noppe auf dem Stein, dunkle Fugen, jeder Stein minimal anders
        float side = length(vFace.xy);
        float shade = 0.95 + 0.1 * vFace.z;
        if (vLoc.w < 0.5) {
          shade *= mix(0.62, 1.0, smoothstep(0.27, 0.43, length(vLoc.xy - vec2(0.05, -0.07))));
          shade *= mix(0.45, 1.0, 1.0 - side);
          vec2 rim = abs(vLoc.xy);
          shade *= mix(1.0, 0.72, smoothstep(0.43, 0.49, max(rim.x, rim.y)) * (1.0 - side));
        } else shade *= side > 0.5 ? 0.95 + 0.25 * dot(vFace.xy, vec2(-0.6, 0.8)) : 1.07;
        tc.rgb *= mix(shade, 1.0, uSharp);
        diffuseColor.rgb *= tc.rgb * mix(0.4, 0.05, uSharp);`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += tc.rgb * mix(${image ? "0.85" : "0.5"}, 0.97, uSharp);`,
      )
      .replace(
        "#include <opaque_fragment>",
        `// Seitenflächen spiegeln streifend zu stark, das gäbe weiße Fugen
        if (vLoc.w < 0.5) outgoingLight = mix(outgoingLight, tc.rgb, side * smoothstep(0.6, 1.0, vArrive));
        outgoingLight = mix(outgoingLight, tc.rgb, uSharp * 0.9);
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `brickStage-${image ? "bild" : "motiv"}`;
  return { geometry, material, uniforms, count: cells.length, aspect: cols / rows, map };
}

const ray = new THREE.Raycaster();
const plane = new THREE.Plane();
const hit = new THREE.Vector3();
const inv = new THREE.Matrix4();
const n = new THREE.Vector3();
const p0 = new THREE.Vector3();

/** Bühne der Steine-Welt (Akt 1): Steine fliegen aus der Nische und setzen Bild oder Motiv zusammen */
export default function BrickStage({ project, from, open, sharp, depth, calm, onGone }: StageProps) {
  const { gl, camera, size } = useThree();
  const narrow = size.width < 820;
  const b = useMemo(() => build(project, narrow), [project, narrow]);
  const st = useRef({ t: 0, sharp: 0, gone: false, tilt: new THREE.Vector2(), hover: 0 });
  const identity = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04);
    b.material.envMap = env.texture;
    b.material.envMapIntensity = 0.75;
    b.material.needsUpdate = true;
    const eye = new THREE.Matrix4();
    for (let i = 0; i < b.count; i++) identity.current!.setMatrixAt(i, eye);
    identity.current!.instanceMatrix.needsUpdate = true;
    return () => {
      env.dispose();
      pm.dispose();
      b.geometry.dispose();
      b.material.dispose();
      b.map.dispose();
      depth.current = 0;
    };
  }, [b, gl, depth]);

  useFrame(({ pointer }, rawDt) => {
    const s = st.current;
    const dt = Math.min(rawDt, 1);
    s.t = THREE.MathUtils.clamp(s.t + ((open ? 1 : -1.25) * dt) / (calm ? 0.05 : FLY), 0, 1);
    if (!open && s.t <= 0 && !s.gone) {
      s.gone = true;
      onGone();
    }
    s.sharp += ((sharp ? 1 : 0) - s.sharp) * (1 - Math.exp(-dt * 7));
    const cam = camera as THREE.PerspectiveCamera;
    cam.updateMatrixWorld();
    // Platz: am Rechner links neben dem Textblatt, am Handy darüber
    const vh = 2 * DIST * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const vw = vh * cam.aspect;
    const wide = size.width >= 820;
    const maxW = wide ? vw * 0.5 : vw * 0.84;
    const maxH = wide ? vh * 0.62 : vh * 0.34;
    const w = Math.min(maxW, maxH * b.aspect);
    const x = wide ? -vw * 0.19 : 0;
    const y = wide ? vh * 0.015 : vh * 0.2;
    s.tilt.lerp(pointer, 1 - Math.exp(-dt * 4));
    const still = calm ? 0 : 1 - s.sharp * 0.8;
    b.uniforms.uTo.value
      .copy(cam.matrixWorld)
      .multiply(inv.makeTranslation(x, y, -DIST))
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.05 * still - s.tilt.y * 0.14 * still, 0.2 * still + s.tilt.x * 0.2 * still, 0)))
      .multiply(new THREE.Matrix4().makeScale(w, w, w));
    const tall = Math.max(1, 1 / b.aspect);
    b.uniforms.uFrom.value.copy(from).multiply(inv.makeScale(1 / tall, 1 / tall, 1 / tall));
    b.uniforms.uT.value = s.t;
    b.uniforms.uSharp.value = s.sharp;
    depth.current = s.t > 0.02 ? DIST + 1.6 : 0;
    // Zeiger auf die Bühnenebene übertragen
    ray.setFromCamera(pointer, cam);
    n.setFromMatrixColumn(b.uniforms.uTo.value, 2).normalize();
    plane.setFromNormalAndCoplanarPoint(n, p0.setFromMatrixPosition(b.uniforms.uTo.value));
    const on = !calm && s.t === 1 && ray.ray.intersectPlane(plane, hit);
    s.hover += ((on ? 1 : 0) - s.hover) * (1 - Math.exp(-dt * 5));
    if (on) {
      hit.applyMatrix4(inv.copy(b.uniforms.uTo.value).invert());
      b.uniforms.uPtr.value.set(hit.x, hit.y, s.hover);
    } else b.uniforms.uPtr.value.z = s.hover;
  });

  return <instancedMesh ref={identity} args={[b.geometry, b.material, b.count]} frustumCulled={false} />;
}
