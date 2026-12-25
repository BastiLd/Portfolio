/**
 * Aquarell-Shader, komplett selbst geschrieben.
 *
 * Ablauf: Die Szene wird mit WASH/SKY in zwei Puffer gemalt (Farbe + Formnummer/Tiefe/Schutz).
 * PAPER macht daraus ein Aquarell: wackelnde Ränder, Pigmentsaum, Verlaufen, Körnung, Tropfnasen, Papier.
 * Alle Farben liegen als sRGB-Werte vor und werden ohne Farbumrechnung ausgegeben (Pigment auf Papier).
 */

/** Farbpalette mit Stimmungsfront: außerhalb der Front gilt noch die alte Stimmung, innerhalb die neue */
const PALETTE = /* glsl */ `
uniform vec3 uPalA[8];
uniform vec3 uPalB[8];
uniform vec3 uFrontC;
uniform float uFrontR;
uniform sampler2D uNoise;
float frontMix(vec3 w, out float rim) {
  float n = texture(uNoise, w.xz * 0.0045 + w.y * 0.003).r + 0.4 * texture(uNoise, w.xy * 0.017).g - 0.7;
  float d = distance(w, uFrontC) + n * (18.0 + uFrontR * 0.55);
  float soft = 5.0 + uFrontR * 0.07;
  rim = smoothstep(soft * 1.6, 0.0, abs(d - uFrontR)) * step(0.5, uFrontR);
  return 1.0 - smoothstep(uFrontR - soft, uFrontR + 0.001, d);
}
vec3 pal(int i, float k) { return mix(uPalA[i], uPalB[i], k); }
`;

export const WASH_VERT = /* glsl */ `
uniform float uTime, uFlutter, uSwim, uBloomR, uGrow, uSway, uId;
uniform vec3 uBloomC;
in float aPart;
in float aGrad;
out vec3 vW;
out vec3 vN;
out vec2 vUv;
out float vGrad;
flat out float vId;
flat out float vPart;
void main() {
  vec3 p = position;
  vec3 n = normal;
  vUv = uv;
  vGrad = aGrad;
  vPart = aPart;
  float inst = 0.0;
  // Stoff: der untere Rand flattert
  if (uFlutter > 0.0) {
    float a = atan(p.x, p.z);
    float low = 1.0 - aGrad;
    float w = sin(a * 5.0 + uTime * 9.0) * 0.6 + sin(a * 3.0 - uTime * 6.0 + p.y * 4.0) * 0.4;
    p.xz *= 1.0 + w * 0.14 * low * uFlutter;
    p.y += w * 0.07 * low * uFlutter;
  }
  // Schwimmbewegung des Wolkenwals
  if (uSwim > 0.0) {
    float tail = smoothstep(-6.0, 34.0, p.z);
    p.y += sin(uTime * 1.5 - p.z * 0.09) * 5.5 * tail * tail * uSwim;
  }
  #ifdef USE_INSTANCING
    inst = float(gl_InstanceID);
    vec3 root = instanceMatrix[3].xyz;
    if (uGrow > 0.0) {
      // Blüten gehen auf, sobald die Farbwelle sie erreicht (mit leichtem Überschwingen)
      float g = clamp((uBloomR - distance(root, uBloomC)) / 60.0, 0.0, 1.0);
      p *= g * (1.0 + 0.45 * sin(g * 3.14159) * (1.0 - g));
    }
    if (uSway > 0.0) {
      float s = sin(uTime * 1.3 + root.x * 0.1 + root.z * 0.07);
      p.x += s * 0.05 * uSway * p.y;
    }
    vec4 w4 = modelMatrix * instanceMatrix * vec4(p, 1.0);
    n = mat3(instanceMatrix) * n;
  #else
    vec4 w4 = modelMatrix * vec4(p, 1.0);
  #endif
  vN = normalize(mat3(modelMatrix) * n);
  vW = w4.xyz;
  vId = fract(uId + inst * 0.1373 + aPart * 0.317) * 0.9 + 0.05;
  gl_Position = projectionMatrix * viewMatrix * w4;
}
`;

export const WASH_FRAG = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oData;
${PALETTE}
#define STAINS 6
uniform vec4 uStain[STAINS];
uniform vec4 uStainC[STAINS];
uniform vec3 uSun;
uniform float uFog, uTime;
uniform int uSlots[4];
uniform vec3 uFixed[4];
uniform float uUseFixed, uProtect, uGradAmt, uDissolve, uFlat, uWater, uBrush, uAlpha;
uniform sampler2D uMap;
uniform float uUseMap;
in vec3 vW;
in vec3 vN;
in vec2 vUv;
in float vGrad;
flat in float vId;
flat in float vPart;
void main() {
  vec3 V = cameraPosition - vW;
  float dist = length(V);
  V /= dist;
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  vec4 nz = texture(uNoise, vW.xz * 0.02 + vW.yy * vec2(0.021, 0.013));
  vec4 nf = texture(uNoise, vW.xy * 0.09 + vW.zz * vec2(0.07, 0.05));

  // Wolken: Rand löst sich in Flecken auf
  if (uDissolve > 0.0) {
    float rim = abs(dot(N, V));
    if (rim < uDissolve * (0.25 + (nf.r - 0.3) * 1.5)) discard;
  }
  // Pinselstrich: läuft an den Seiten und am Ende trocken aus
  if (uBrush > 0.0) {
    float dry = texture(uNoise, vec2(vUv.x * 0.9, vUv.y * 0.35 + vId)).g;
    float side = abs(vUv.x - 0.5) * 2.0;
    if (dry < 0.3 + 0.4 * vUv.y + 0.26 * side * side) discard;
  }

  float rimF;
  float k = frontMix(vW, rimF);
  int part = int(vPart + 0.5);
  int slot = uSlots[part];
  vec3 dark = pal(6, k);
  vec3 col = uUseFixed > 0.5 ? uFixed[part] : pal(slot, k);
  // Verlauf nass in nass: zur Lichtseite heller, zum Boden hin satter
  float g = clamp(vGrad + (nz.r - 0.5) * 1.1, 0.0, 1.0);
  col = mix(col, mix(col, pal(7, k), 0.7), g * uGradAmt);
  col = mix(col, col * (0.72 + 0.56 * nz.g), 0.8 * (1.0 - uProtect));

  if (uUseMap > 0.5) {
    vec4 m = texture(uMap, vUv);
    col = mix(col, m.rgb, m.a);
  }
  // Zwei Lasuren statt weicher Beleuchtung, mit unruhiger Schattenkante
  float ndl = dot(N, uSun) + (nf.g - 0.5) * 0.55 * (1.0 - 0.6 * uProtect);
  float sh = (1.0 - smoothstep(-0.04, 0.16, ndl)) * (1.0 - uFlat);
  float sh2 = (1.0 - smoothstep(-0.62, -0.42, ndl)) * (1.0 - uFlat);
  vec3 glaze = mix(vec3(1.0), dark * 1.15 + 0.12, 0.62 - 0.27 * uUseFixed);
  col *= mix(vec3(1.0), glaze, sh);
  col *= mix(vec3(1.0), glaze, sh2 * 0.55);

  // Wasser: waagrechte Pinselstriche, dazwischen bleibt Papier stehen
  if (uWater > 0.0) {
    float s = texture(uNoise, vec2(vW.x * 0.006 + uTime * 0.004, vW.z * 0.045 - uTime * 0.012)).r;
    float s2 = texture(uNoise, vec2(vW.x * 0.012, vW.z * 0.11 + uTime * 0.02)).g;
    col = mix(col, pal(0, k), smoothstep(0.42, 0.66, s) * 0.8);
    col = mix(col, vec3(0.985, 0.97, 0.94), smoothstep(0.6, 0.68, s2) * 0.85);
  }
  // Farbkleckse, die man selbst auslöst
  for (int i = 0; i < STAINS; i++) {
    float r = uStain[i].w;
    if (r < 0.5) continue;
    float d = distance(vW, uStain[i].xyz) + (nz.b - 0.5) * r * 1.3;
    float m = 1.0 - smoothstep(r * 0.86, r, d);
    float e = smoothstep(r * 0.16, 0.0, abs(d - r * 0.92));
    float l = dot(col, vec3(0.3, 0.55, 0.15));
    col = mix(col, uStainC[i].rgb * (0.42 + 0.75 * l), m * uStainC[i].a * 0.8 * (1.0 - uProtect));
    col *= 1.0 - 0.3 * e * uStainC[i].a * (1.0 - uProtect);
  }
  // Pigmentsaum an der Stimmungsfront
  col = mix(col, col * (pal(5, 1.0) * 0.7 + 0.12), rimF * 0.75 * (1.0 - uProtect));
  // Ferne: Farbe wird dünner und geht in den Horizont über
  float f = 1.0 - exp(-dist * uFog * (0.8 + nz.a * 0.5));
  col = mix(col, pal(1, k), f * 0.92);

  oCol = vec4(col, 1.0);
  oData = vec4(vId, dist / 1500.0, uProtect, f);
}
`;

export const SKY_VERT = /* glsl */ `
out vec3 vD;
void main() {
  vD = position;
  gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position.z = gl_Position.w * 0.99999;
}
`;

export const SKY_FRAG = /* glsl */ `
precision highp float;
layout(location = 0) out vec4 oCol;
layout(location = 1) out vec4 oData;
${PALETTE}
uniform vec3 uSun;
uniform float uTime, uStorm, uClear;
in vec3 vD;
void main() {
  vec3 d = normalize(vD);
  float rim;
  float k = frontMix(cameraPosition + d * 520.0, rim);
  float h = d.y;
  vec2 sp = d.xz / (abs(h) + 0.35);
  vec4 a = texture(uNoise, sp * 0.16 + uTime * 0.0012);
  vec4 b = texture(uNoise, sp * 0.45 - uTime * 0.002);
  float n = a.r * 0.65 + b.g * 0.35;
  vec3 col = mix(pal(1, k), pal(0, k), smoothstep(-0.05, 0.62, h + (n - 0.5) * 0.75));
  // große nasse Flecken und ausgespartes Papier
  col = mix(col, pal(5, k), smoothstep(0.55, 0.72, a.b) * 0.34 * smoothstep(0.0, 0.3, h));
  vec3 paper = vec3(0.985, 0.97, 0.94);
  col = mix(col, paper, smoothstep(0.53, 0.66, n) * (0.78 - 0.6 * uStorm));
  col = mix(col, pal(6, k), uStorm * smoothstep(0.4, 0.62, b.r * 0.5 + a.g * 0.5) * 0.7);
  // Sonne: ein Kreis, der beim Malen frei gelassen wurde, mit Hof
  float sd = dot(d, uSun) + (b.a - 0.5) * 0.004;
  col = mix(col, pal(5, k), smoothstep(0.93, 0.985, sd) * 0.45 * (1.0 - uStorm));
  col = mix(col, paper, smoothstep(0.9885, 0.9905, sd) * (1.0 - uStorm));
  col = mix(col, paper, uClear);
  col = mix(col, col * (pal(5, 1.0) * 0.7 + 0.12), rim * 0.6);
  oCol = vec4(col, 1.0);
  oData = vec4(0.0, 1.0, 0.0, 1.0);
}
`;

export const FULL_VERT = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const BLUR_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uDir;
in vec2 vUv;
layout(location = 0) out vec4 o;
void main() {
  vec4 c = texture(tSrc, vUv) * 0.227;
  c += (texture(tSrc, vUv + uDir * 1.385) + texture(tSrc, vUv - uDir * 1.385)) * 0.316;
  c += (texture(tSrc, vUv + uDir * 3.231) + texture(tSrc, vUv - uDir * 3.231)) * 0.0705;
  o = c;
}
`;

export const PAPER_FRAG = /* glsl */ `
precision highp float;
uniform sampler2D tCol, tData, tBlur, tWide, uNoise, uPaper;
uniform vec2 uRes;
uniform float uTime, uBleed, uDrip, uGran, uInk, uEdge, uSplat, uTear;
uniform float uSheet, uPaint;
uniform vec3 uInkC, uSplatC;
in vec2 vUv;
layout(location = 0) out vec4 o;

float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float lum(vec3 c) { return dot(c, vec3(0.3, 0.57, 0.13)); }
vec3 pigment(vec3 c, float d) { return c - (c - c * c) * (d - 1.0); }

void main() {
  vec2 uv = vUv;
  float asp = uRes.x / uRes.y;
  vec2 p = uv * vec2(asp, 1.0);
  // Handgemalt: Ränder und Linien springen acht Mal pro Sekunde leicht um
  float fr = floor(uTime * 8.0);
  vec2 jit = vec2(h1(fr), h1(fr + 7.3));
  vec4 n1 = texture(uNoise, p * 0.55 + 0.13);
  vec4 n2 = texture(uNoise, p * 1.9 + jit * 0.012);
  vec4 n3 = texture(uNoise, p * 6.5 + jit * 0.05);
  // zwei verdrehte Lagen, damit kein Raster sichtbar wird
  float paperH = texture(uPaper, mat2(0.921, 0.389, -0.389, 0.921) * p * 2.3).r * 0.5 + texture(uPaper, mat2(0.485, -0.875, 0.875, 0.485) * p * 3.7).r * 0.5;
  paperH = clamp((paperH - 0.5) * 1.25 + 0.5, 0.0, 1.0);

  vec4 d0 = texture(tData, uv);
  float protect = d0.b;
  float amp = mix(1.0, 0.22, protect);
  vec2 warp = ((n2.rg - 0.5) * 0.017 + (n3.rg - 0.5) * 0.006) * amp / vec2(asp, 1.0);

  // Tropfnasen: Farbe läuft in einzelnen Spalten nach unten
  float colN = texture(uNoise, vec2(p.x * 2.3, 0.37)).r;
  float run = smoothstep(0.52, 0.75, colN) * uDrip * (1.0 - protect);
  vec2 suv = uv + warp;
  float wetY = texture(uNoise, vec2(p.x * 2.3, p.y * 0.35 + uTime * 0.05)).g;
  suv.y += run * 0.16 * wetY;

  // Figur und Blätter tropfen nicht nach unten aus
  if (protect < 0.5 && texture(tData, suv).b > 0.5) suv = uv + warp;

  vec2 px = 1.0 / uRes;
  vec4 dw = texture(tData, suv);
  vec3 col = (texture(tCol, suv + px * vec2(0.5, 0.2)).rgb + texture(tCol, suv + px * vec2(-0.5, 0.4)).rgb
            + texture(tCol, suv + px * vec2(0.2, -0.5)).rgb + texture(tCol, suv + px * vec2(-0.2, -0.4)).rgb) * 0.25;
  float guard = max(protect, dw.b);
  vec3 blur = texture(tBlur, suv).rgb;
  vec3 wide = texture(tWide, suv + (n1.ba - 0.5) * 0.06).rgb;

  // Nass in nass: fleckenweise verläuft alles, die Ferne stärker
  float wet = smoothstep(0.42, 0.68, n1.r * 0.6 + n2.b * 0.4) * uBleed + dw.a * 0.35;
  col = mix(col, wide, clamp(wet, 0.0, 0.92) * (1.0 - guard * 0.96));

  // Formkanten aus der Formnummer
  float s = uRes.y / 1080.0;
  float e1 = 0.0, e2 = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec2 dir = vec2(cos(a), sin(a)) * px * s;
    vec4 q = texture(tData, suv + dir * 2.2);
    e1 += step(0.004, abs(q.r - dw.r)) * (1.0 - 0.8 * min(q.a, dw.a));
    vec4 r = texture(tData, suv + (warp * 0.35) + dir * 1.3 + px * s * 2.5);
    e2 += step(0.004, abs(r.r - texture(tData, suv + warp * 0.35 + px * s * 2.5).r)) * (1.0 - 0.9 * r.a);
  }
  e1 /= 8.0;
  e2 /= 8.0;

  // Pigmentdichte: Turbulenz, Körnung in den Papiertälern, Saum am Rand der dunkleren Fläche, Wasserränder
  float dens = 1.0;
  dens += (n1.g - 0.5) * 1.5 * (1.0 - 0.6 * guard);
  dens += (0.5 - paperH) * uGran * 1.9;
  float edge = clamp((lum(blur) - lum(col)) * 5.0, 0.0, 1.0);
  dens += edge * uEdge * (0.5 + n3.b);
  float back = abs(n1.b * 0.7 + n2.r * 0.3 - 0.52);
  dens += (1.0 - smoothstep(0.0, 0.012, back)) * 0.45 * (1.0 - guard) * uBleed;
  col = pigment(col, clamp(dens, 0.1, 2.7));

  vec3 paper = vec3(0.976, 0.957, 0.914) * (0.955 + 0.075 * paperH);
  // Aussparungen: an manchen Kanten blitzt Papier durch
  float gap = smoothstep(0.1, 0.5, e1) * smoothstep(0.5, 0.62, n2.a) * (1.0 - guard * 0.85);
  col = mix(col, paper, gap * 0.85);
  // Trockener Pinsel: Papierspitzen bleiben hell
  col = mix(col, paper, smoothstep(0.66, 0.9, paperH) * smoothstep(0.56, 0.78, n1.a) * 0.38 * (1.0 - guard));

  // Lockere Tuschelinie, absichtlich neben der Farbfläche
  float ink = smoothstep(0.12, 0.5, e2) * mix(smoothstep(0.38, 0.62, n2.g), 1.0, guard * 0.75);
  col = mix(col, uInkC * (0.75 + 0.4 * paperH), ink * uInk * (0.7 + 0.3 * guard));

  // Spritzer beim Stimmungswechsel
  if (uSplat > 0.001) {
    for (int j = 0; j < 2; j++) {
      vec2 g = p * (j == 0 ? 5.0 : 13.0);
      vec2 id = floor(g);
      vec2 r = h2(id + float(j) * 31.0);
      float rad = 0.2 * r.x * r.x * smoothstep(r.y * 0.6, r.y * 0.6 + 0.25, uSplat);
      float d = length((fract(g) - 0.22 - 0.56 * h2(id + 7.7)) * vec2(1.0, 0.8 + 0.5 * r.y)) + (n3.a - 0.5) * 0.16 + (n2.b - 0.5) * 0.2;
      float m = 1.0 - smoothstep(rad * 0.82, rad, d);
      float ring = smoothstep(rad * 0.6, rad, d) * m;
      col = mix(col, pigment(uSplatC, 0.8 + ring), m * step(0.84, r.x) * (1.0 - smoothstep(0.75, 1.0, uSplat)) * (1.0 - guard) * 0.85);
    }
  }

  // Die Welt wird aufs Papier gemalt: erst breitet sich das nasse Blatt aus, dann die Farbe
  // Beginnt an der fallenden Figur (in Akt 1 etwas über der Bildmitte) und franst nach außen immer stärker aus
  float cd = length((uv - vec2(0.5, 0.6)) * vec2(asp, 1.0));
  float ctr = cd + ((n1.r - 0.5) * 0.95 + (n2.g - 0.5) * 0.22) * smoothstep(-0.05, 0.6, cd);
  float reach = 0.62 + 0.5 * asp;
  float pm = uPaint * reach - ctr;
  float painted = smoothstep(0.0, 0.025, pm);
  float wetEdge = smoothstep(0.07, 0.0, pm) * painted * (1.0 - smoothstep(0.92, 1.0, uPaint));
  col = pigment(col, 1.0 + wetEdge * 1.5);

  // Ungemalter Rand rund ums Bild, mit sichtbaren Pinselenden
  vec2 b = min(uv, 1.0 - uv) * vec2(asp, 1.0);
  float br = min(b.x, b.y) + (n2.r - 0.5) * 0.05 * min(1.0, asp) + (texture(uNoise, vec2(p.x * 0.4, p.y * 7.0)).g - 0.5) * 0.045 * min(1.0, asp);
  float frame = smoothstep(0.018, 0.026, br);
  col = pigment(col, 1.0 + 0.7 * smoothstep(0.05, 0.026, br));
  col = mix(paper, col, painted * frame);

  float sm = uSheet * reach - ctr;
  float alpha = smoothstep(0.0, 0.012, sm);
  col *= 1.0 - 0.16 * smoothstep(0.05, 0.0, sm) * (1.0 - smoothstep(0.95, 1.0, uSheet));

  // Eingerissene Ecke: darunter wartet schon die nächste Welt
  if (uTear > 0.0) {
    float t = (1.0 - uv.x) * asp + uv.y * 1.15 + (n2.a - 0.5) * 0.07 + (n3.g - 0.5) * 0.02;
    float edgeT = uTear * 0.34;
    float under = 1.0 - smoothstep(edgeT - 0.002, edgeT, t);
    float lip = 1.0 - smoothstep(edgeT + 0.012 + n3.r * 0.012, edgeT + 0.016 + n3.r * 0.012, t);
    vec2 dg = mat2(0.866, -0.5, 0.5, 0.866) * p * 95.0;
    float dots = smoothstep(0.32, 0.27, length(fract(dg) - 0.5) - 0.18 * (n1.r - 0.5));
    vec3 next = mix(vec3(0.07, 0.065, 0.075), vec3(0.93, 0.2, 0.24), dots * 0.9);
    col *= 1.0 - 0.28 * (1.0 - smoothstep(edgeT, edgeT + 0.07, t));
    col = mix(col, vec3(0.99, 0.98, 0.96) * (0.9 + 0.12 * paperH), lip);
    col = mix(col, next, under);
  }
  o = vec4(col * alpha, alpha);
}
`;
