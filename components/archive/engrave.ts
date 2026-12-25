import * as THREE from "three";

/**
 * Kupferstich-Material: normales three.js-Licht, aber statt Farbe werden Schraffuren gedruckt.
 * Je dunkler eine Stelle, desto dicker die Linien und desto mehr Lagen liegen übereinander.
 * Die Linien kleben an den Flächen, ihre Dichte bleibt auf dem Bildschirm trotzdem gleich.
 */
export const INK = new THREE.Color("#12303a");
export const PAPER = new THREE.Color("#e4e8e3");

export const engraveUniforms = {
  uInk: { value: INK },
  uPaper: { value: PAPER },
  uSpacing: { value: 5 }, // Linienabstand in Bildschirmpixeln
  uFade: { value: new THREE.Vector2(13, 40) }, // Entfernung, ab der die Druckfarbe verblasst
  uQuiet: { value: 0 }, // 1 = Turm tritt hinter das geöffnete Projekt zurück
  uSeed: { value: 0 },
};

type Kind = "plain" | "bay" | "plaque";

const HEAD = /* glsl */ `
  uniform vec3 uInk; uniform vec3 uPaper; uniform float uSpacing; uniform vec2 uFade; uniform float uQuiet; uniform float uSeed;
  varying vec3 vLp; varying vec3 vLn; varying float vDist;
  float eHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float eNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(eHash(i), eHash(i+vec2(1,0)), f.x), mix(eHash(i+vec2(0,1)), eHash(i+vec2(1,1)), f.x), f.y); }
  // Eine Lage Linien entlang c, fw = Änderung von c pro Pixel, cover = gewünschte Deckung
  float eLines(float c, float fw, float cover){
    if (cover <= 0.01) return 0.0;
    float lvl = log2(1.0 / max(fw * uSpacing, 1e-7));
    float f = exp2(floor(lvl)); float k = fract(lvl);
    float toPx = 1.0 / (fw * f);
    float w = cover * toPx * 0.5 / (1.0 + k);
    float d1 = abs(fract(c * f - 0.5) - 0.5) * toPx;
    float d2 = abs(fract(c * f) - 0.5) * toPx;
    float a = smoothstep(w + 0.55, w - 0.55, d1);
    float b = smoothstep(w * k + 0.55, w * k - 0.55, d2) * smoothstep(0.0, 0.25, k);
    return max(a, b) * smoothstep(0.0, 0.35, w);
  }
`;

const BAY_HEAD = /* glsl */ `
  varying float vBuild;
  const float H = ${5.2};
`;

export function engrave(m: THREE.MeshLambertMaterial, kind: Kind = "plain") {
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, engraveUniforms, m.userData.uniforms ?? {});
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vLp; varying vec3 vLn; varying float vDist;
        ${kind === "bay" ? "attribute float aBuild; varying float vBuild;" : ""}
        ${kind === "plaque" ? "attribute vec3 aCell; varying vec3 vCell; varying vec2 vPuv;" : ""}`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        vLp = position; vLn = normal; vDist = -mvPosition.z;
        ${kind === "bay" ? "vBuild = aBuild;" : ""}
        ${kind === "plaque" ? "vCell = aCell; vPuv = uv;" : ""}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        ${HEAD}
        ${kind === "bay" ? BAY_HEAD : ""}
        ${kind === "plaque" ? "varying vec3 vCell; varying vec2 vPuv; uniform sampler2D uAtlas; uniform vec2 uGrid; uniform float uFocus; uniform float uHide;" : ""}`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        vec3 eCol = vec3(1.0);
        ${
          kind === "plaque"
            ? `if (abs(vCell.z - uHide) < 0.5) discard;
               if (vLn.z > 0.5) {
                 vec4 px = texture2D(uAtlas, vec2((vCell.x + vPuv.x) / uGrid.x, 1.0 - (vCell.y + 1.0 - vPuv.y) / uGrid.y));
                 if (px.a < 0.5) discard;
                 eCol = px.rgb;
               } else eCol = vec3(0.35);
               diffuseColor.rgb = vec3(pow(dot(eCol, vec3(0.3, 0.6, 0.1)), 0.7));`
            : ""
        }
        ${
          kind === "bay"
            ? `float row = floor(vLp.y / 0.325);
               vec2 blk = vec2(floor(vLp.x / 0.79 + 0.5 * mod(row, 2.0)), row);
               if (vBuild < 0.99 && vLp.y > 0.02) {
                 float top = mix(1.25, H, vBuild) + (eHash(vec2(floor(vLp.x / 0.395 + 0.5), floor(vBuild * 200.0))) - 0.5) * 1.5;
                 if ((row + 0.5) * 0.325 > top) discard;
               }`
            : ""
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `
        float lum = dot(outgoingLight, vec3(0.3, 0.6, 0.1));
        vec3 an = abs(normalize(vLn));
        ${
          kind === "bay"
            ? `// Schatten, die das Licht allein nicht kennt: Tiefe der Nische, Unterseite des Gangs, Ecken
               float ao = 1.0;
               float ceilD = H - 0.35 - vLp.y;
               if (vLp.z > 0.04 && vLp.y > 0.5) {
                 ao *= mix(0.72, 0.30, smoothstep(0.05, 1.0, vLp.z));
                 ao *= mix(1.0, 0.45, smoothstep(1.6, 3.3, vLp.y));
                 ao *= mix(1.25, 0.6, smoothstep(-0.95, 0.95, vLp.x)); // Licht kommt von links
               } else if (vLp.z > -0.45 && vLp.y > 0.02 && vBuild >= 0.99) {
                 ao *= mix(0.38, 1.0, smoothstep(0.0, 1.5, ceilD));
               }
               if (vLp.y < 0.02 && an.y > 0.7) ao *= mix(1.0, 0.55, smoothstep(-0.7, 0.0, vLp.z));
               if (vLn.y < -0.5) ao *= 0.45;
               lum *= ao;`
            : ""
        }
        float tone = clamp(1.0 - sqrt(max(lum, 0.0)), 0.0, 1.0);
        vec3 px3 = dFdx(vLp), py3 = dFdy(vLp);
        vec2 q, dx, dy;
        if (an.y > an.x && an.y > an.z) { q = vLp.xz; dx = px3.xz; dy = py3.xz; }
        else if (an.z > an.x) { q = vLp.xy; dx = px3.xy; dy = py3.xy; }
        else { q = vLp.zy; dx = px3.zy; dy = py3.zy; }
        float pxs = length(vec2(length(dx), length(dy)));
        // Handgestochen: Linien schwingen leicht und werden mal dünner, mal dicker
        float sc = exp2(floor(log2(1.0 / max(pxs * 60.0, 1e-6))));
        float n1 = eNoise(q * sc + uSeed), n2 = eNoise(q * sc * 3.0 + 7.0 + uSeed);
        float hand = (n1 - 0.5) * 2.2 * pxs;
        float vary = 0.82 + 0.36 * n2;
        float ink = eLines(q.y + hand, length(vec2(dx.y, dy.y)), smoothstep(0.10, 0.75, tone) * 0.62 * vary);
        float dA = (q.x + q.y) * 0.7071, dB = (q.x * 0.82 - q.y * 0.57);
        ink = max(ink, eLines(dA + hand, length(vec2(dx.x + dx.y, dy.x + dy.y)) * 0.7071, smoothstep(0.42, 0.95, tone) * 0.55 * vary));
        ink = max(ink, eLines(dB - hand, length(vec2(dx.x * 0.82 - dx.y * 0.57, dy.x * 0.82 - dy.y * 0.57)), smoothstep(0.66, 1.0, tone) * 0.6 * vary));
        ink = max(ink, smoothstep(0.86, 1.0, tone) * 0.75);
        ${
          kind === "bay"
            ? `// Fugen im Mauerwerk, nur aus der Nähe
               if (an.z > 0.7 && vLp.z < 0.04 && vLp.y > 0.0) {
                 float fy = abs(fract(vLp.y / 0.325 + 0.5) - 0.5) * 0.325 / max(length(vec2(dx.y, dy.y)), 1e-6);
                 float fx = abs(fract(vLp.x / 0.79 + 0.5 * mod(row, 2.0) + 0.5) - 0.5) * 0.79 / max(length(vec2(dx.x, dy.x)), 1e-6);
                 float joint = max(smoothstep(1.3, 0.3, fy), smoothstep(1.3, 0.3, fx)) * step(0.3, n2);
                 ink = max(ink, joint * 0.8 * smoothstep(26.0, 14.0, vDist));
               }`
            : ""
        }
        float far = smoothstep(uFade.x, uFade.y, vDist);
        float strength = mix(1.0, 0.30, far) * mix(1.0, 0.34, uQuiet);
        vec3 printed = mix(uPaper, uInk, ink * strength);
        ${
          kind === "plaque"
            ? `// Beim Näherkommen läuft Farbe in den Stich
               float near = 1.0 - smoothstep(0.35, 1.0, abs(vCell.z - uFocus));
               float r = length(vPuv - 0.5) * 1.42;
               float wash = smoothstep(r - 0.12, r + 0.12, near * 1.25 - 0.02) * step(0.001, near);
               printed = mix(printed, eCol * mix(0.8, 1.15, vPuv.y), wash * (1.0 - uQuiet));`
            : ""
        }
        outgoingLight = printed;
        #include <opaque_fragment>`,
      )
      .replace("#include <tonemapping_fragment>", "")
      .replace("#include <fog_fragment>", "");
  };
  m.customProgramCacheKey = () => `engrave-${kind}`;
  return m;
}
