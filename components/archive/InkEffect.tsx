"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { Effect, EffectAttribute } from "postprocessing";
import { useMemo } from "react";
import * as THREE from "three";
import { INK, PAPER, engraveUniforms } from "./engrave";

/**
 * Letzter Druckgang: Konturen aus der Tiefe, Papierkorn und der ausgefranste Rand der Druckplatte.
 * 1/Tiefe ist auf jeder ebenen Fläche linear im Bild, die zweite Ableitung ist also nur an Kanten ungleich null.
 */
const FRAG = /* glsl */ `
  uniform vec3 ink; uniform vec3 paper; uniform float line; uniform float quiet; uniform float mask; uniform vec4 edge;
  float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  float iz(vec2 uv){ return -1.0 / getViewZ(readDepth(uv)); }
  void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
    vec2 px = texelSize * line;
    float c = -1.0 / getViewZ(depth);
    float l = iz(uv - vec2(px.x, 0.0)), r = iz(uv + vec2(px.x, 0.0));
    float u = iz(uv + vec2(0.0, px.y)), d = iz(uv - vec2(0.0, px.y));
    float lap = (abs(l + r - 2.0 * c) + abs(u + d - 2.0 * c)) / c;
    float dist = 1.0 / c;
    float e = smoothstep(0.0035, 0.011, lap) * smoothstep(60.0, 30.0, dist);
    e *= mix(1.0, 0.35, smoothstep(13.0, 40.0, dist)) * mix(1.0, 0.4, quiet);
    // Was dicht vor der Kamera schwebt, gehört einer anderen Welt und bekommt keine Kontur
    float front = max(c, max(max(l, r), max(u, d)));
    float foreign = step(1.0 / mask, front);
    e *= 1.0 - foreign;
    vec3 col = mix(inputColor.rgb, ink, e);
    // Rand der Platte
    vec2 fc = uv * resolution;
    float unit = min(resolution.x, resolution.y);
    float wob = (vn(fc / unit * 9.0) - 0.5) * 0.05 + (vn(fc / unit * 60.0) - 0.5) * 0.018;
    vec4 m = vec4(uv.x, 1.0 - uv.x, uv.y, 1.0 - uv.y) + wob;
    vec4 k = smoothstep(edge * vec4(0.25, mix(0.25, 0.72, quiet), 0.25, 0.25), edge, m);
    float plate = k.x * k.y * k.z * k.w;
    col = mix(paper, col, mix(plate, 1.0, foreign));
    // Papierkorn
    float g = vn(fc * 0.55) * 0.6 + h21(floor(fc)) * 0.4;
    col *= mix(1.0 + (g - 0.5) * 0.07, 1.0, foreign);
    outputColor = vec4(col, inputColor.a);
  }`;

class InkEffectImpl extends Effect {
  constructor() {
    super("InkEffect", FRAG, {
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map<string, THREE.Uniform>([
        ["ink", new THREE.Uniform(INK)],
        ["paper", new THREE.Uniform(PAPER)],
        ["line", new THREE.Uniform(1)],
        ["quiet", new THREE.Uniform(0)],
        ["mask", new THREE.Uniform(0.01)],
        ["edge", new THREE.Uniform(new THREE.Vector4(0.06, 0.13, 0.08, 0.16))],
      ]),
    });
  }
}

export default function InkEffect({ stageDepth }: { stageDepth: React.RefObject<number> }) {
  const effect = useMemo(() => new InkEffectImpl(), []);
  const dpr = useThree((s) => s.viewport.dpr);
  const wide = useThree((s) => s.size.width >= 820);
  useFrame(() => {
    effect.uniforms.get("line")!.value = Math.max(1, dpr * 0.75);
    effect.uniforms.get("quiet")!.value = engraveUniforms.uQuiet.value;
    // Neben dem geöffneten Projekt bleibt das Papier frei für den Text
    const q = engraveUniforms.uQuiet.value;
    effect.uniforms.get("edge")!.value.y = wide ? 0.16 + q * 0.4 : 0.05;
    effect.uniforms.get("mask")!.value = Math.max(0.01, stageDepth.current);
  });
  return <primitive object={effect} dispose={null} />;
}
