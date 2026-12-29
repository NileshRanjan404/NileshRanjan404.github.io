// One floor of loose steel blocks that every world is built from. A world is only a function that says how high
// each block stands and what colour it has, so changing the function rebuilds the place.
// The wall of light is computed exactly (a glowing strip has a closed formula), so it needs no extra light passes.
import * as THREE from 'three';
import { grainTexture } from '../scenes/hall.js';
import { Soil } from './soil.js';
import { LAMPS } from './light.js';
import { SNOW } from './snow.js';

export const CELL = 2, DEPTH = 26, WALL = 15;
const YELLOW = new THREE.Color('#ffc21a');

// A block without its underside. `corner` says which edge a vertex belongs to, so blocks of any size keep the same bevel.
// Plain top and sides for the still copies, which are only seen from further off.
export function boxGeometry() {
  const pos = [], corner = [], normal = [], face = (n, q) => { for (const i of [0, 1, 2, 0, 2, 3]) { const [x, y, z] = q[i]; pos.push(0, y, 0); corner.push(x, z); normal.push(...n); } };
  face([0, 1, 0], [[-1, 0, -1], [-1, 0, 1], [1, 0, 1], [1, 0, -1]]); for (const s of [-1, 1]) { const a = [[s, 0, s], [s, -DEPTH, s], [s, -DEPTH, -s], [s, 0, -s]], b = [[-s, 0, s], [-s, -DEPTH, s], [s, -DEPTH, s], [s, 0, s]]; face([s, 0, 0], a); face([0, 0, s], b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2)); return g;
}
function blockGeometry(b = 0.09) {
  const pos = [], corner = [], normal = [], put = (pts) => {
    const at = pts.map(([sx, sz, ox, y, oz]) => new THREE.Vector3(sx * 0.5 + ox * sx, y, sz * 0.5 + oz * sz));
    let n = at[1].clone().sub(at[0]).cross(at[2].clone().sub(at[0])).normalize(), order = pts.map((_, i) => i);
    const mid = at.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(at.length); mid.y = Math.max(mid.y, -b) + 0.2;
    if (n.dot(mid) < 0) { order.reverse(); n.negate(); }
    for (let i = 1; i < order.length - 1; i++) for (const k of [order[0], order[i], order[i + 1]]) { const [sx, sz, ox, y, oz] = pts[k]; pos.push(ox * sx, y, oz * sz); corner.push(sx, sz); normal.push(n.x, n.y, n.z); }
  };
  put([[-1, -1, -b, 0, -b], [1, -1, -b, 0, -b], [1, 1, -b, 0, -b], [-1, 1, -b, 0, -b]]);
  for (const s of [-1, 1]) {
    put([[s, -1, -b, 0, -b], [s, 1, -b, 0, -b], [s, 1, 0, -b, -b], [s, -1, 0, -b, -b]]); put([[-1, s, -b, 0, -b], [1, s, -b, 0, -b], [1, s, -b, -b, 0], [-1, s, -b, -b, 0]]);
    put([[s, -1, 0, -b, -b], [s, 1, 0, -b, -b], [s, 1, 0, -DEPTH, -b], [s, -1, 0, -DEPTH, -b]]); put([[-1, s, -b, -b, 0], [1, s, -b, -b, 0], [1, s, -b, -DEPTH, 0], [-1, s, -b, -DEPTH, 0]]);
    for (const t of [-1, 1]) { put([[s, t, -b, 0, -b], [s, t, 0, -b, -b], [s, t, -b, -b, 0]]); put([[s, t, 0, -b, -b], [s, t, -b, -b, 0], [s, t, -b, -DEPTH, 0], [s, t, 0, -DEPTH, -b]]); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  return g;
}

const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// Cuts the ground into square slabs, four units a side. No slab crosses the lines given, so rooms get straight edges.
function mosaic({ x0, x1, z0, z1 }, cutsX, cutsZ) {
  const nx = Math.round((x1 - x0) / CELL), nz = Math.round((z1 - z0) / CELL), owner = new Int32Array(nx * nz).fill(-1), list = [], rnd = random(11);
  const cut = (n, from, cuts, odd = 0) => { const at = new Set(cuts.map((v) => Math.round((v - from) / CELL))), out = [0]; for (let i = 1; i <= n; i++) if (i === n || i % 2 === odd || at.has(i)) out.push(i); return out; }, X = cut(nx, x0, cutsX), Z = cut(nz, z0, cutsZ, 1);
  for (let q = 1; q < Z.length; q++) for (let p = 1; p < X.length; p++) {
    const [i, j, w, d] = [X[p - 1], Z[q - 1], X[p] - X[p - 1], Z[q] - Z[q - 1]], cells = [];
    for (let a = 0; a < d; a++) for (let b = 0; b < w; b++) { owner[(j + a) * nx + i + b] = list.length; cells.push([(j + a) * nx + i + b, (b + 0.5 - w / 2) * CELL, (a + 0.5 - d / 2) * CELL]); }
    list.push({ lit: true, x: x0 + (i + w / 2) * CELL, z: z0 + (j + d / 2) * CELL, w: w * CELL, d: d * CELL, r: rnd(), q: rnd(), cells });
  }
  return { list, owner, nx, nz, x0, z0 };
}

const RISE = (at) => `\n float up_ = 1. - smoothstep(wave.z - 46., wave.z, distance(${at}, wave.xy)); transformed.y -= (1. - up_) * 5.; bP.y -= (1. - up_) * 5.; bT.rgb *= .1 + .9 * up_;`;
const GLSL = /* glsl */`
  varying vec3 bP, bN, bL; varying vec2 bS; varying vec4 bT; varying float bR;
  uniform sampler2D grain, range, soilMap; uniform vec4 sheet; uniform float wallZ, wallLevel, wallH, sight, beamAt, depthOn, clock; uniform vec3 wallColor; uniform vec4 eye, look, body, torch; uniform vec2 zero, trail; uniform float lamps, snow; uniform sampler2D tracks;
  ${LAMPS}
  // The soft dark patch under the robot, where no light reaches.
  float under(vec3 P) { if (body.w < .01) return 1.; vec2 q = P.xz - body.xy; float c = cos(body.z), s = sin(body.z); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); float d = length(max(abs(q - vec2(.75, 0.)) - vec2(1.15, .75), 0.)); return 1. - body.w * .82 * exp(-d * d * 2.2) * smoothstep(1.2, .1, abs(P.y - eye.y + 1.4)); }
  // Light from an endless glowing strip of height h standing on the ground (exact form factor), plus its mirror image.
  vec3 wallLight(vec3 P, vec3 n, vec3 v, vec3 base, float rough) {
    float dz = wallZ - P.z, d = max(abs(dz), .05), top = max(wallH - P.y, .1), s = inversesqrt(d * d + top * top);
    float e = .5 * (max(n.y, 0.) * (1. - d * s) + max(n.z * sign(dz), 0.) * top * s);
    vec3 R = reflect(-v, n); float t = dz / (abs(R.z) < 1e-4 ? 1e-4 : R.z), y = P.y + R.y * t, soft = 1. + rough * abs(t) * .5;
    float hit = step(0., t) * (1. - smoothstep(wallH - soft, wallH + soft, y)) * smoothstep(-soft, soft, y + 2.);
    float F = .06 + .94 * pow(1. - max(dot(n, v), 0.), 5.) * (1. - rough * .7);
    return wallColor * wallLevel * (base * e * 5. + hit * F * 1.5 / (1. + rough * 2.) * exp(-abs(t) * .006));
  }`;

// The test road: worn asphalt with a dashed middle, edge lines, a mark every metre, and stop bars at the crossings.
// bW is the place on the road: across, along, and which kind of piece it is (0 road, 1 crossing, 2 the way into a place).
const ASPHALT = /* glsl */`
  bool up = true; vec4 g1 = texture2D(soilMap, bP.xz * .009), g2 = texture2D(soilMap, bP.xz * .33 + .3), g3 = texture2D(soilMap, bP.xz * .06);
  float px = fwidth(bW.x) + 1e-4, py = fwidth(bW.y) + 1e-4, x = abs(bW.x), worn = bW.z > .5 && bW.z < 1.5 ? .4 : exp(-pow((x - 1.6) * 1.1, 2.));
  #define BAND(v, w, p) (1. - smoothstep(w, w + p * 1.3, abs(v)))
  float paint = 0., hot = 0., crack = (1. - smoothstep(.004, .012, abs(g3.b - .5))) * smoothstep(.5, .62, g1.b) * .7;
  if (bW.z < .5) {
    paint = max(BAND(x - 5.35, .09, px), BAND(bW.x, .08, px) * BAND(fract(bW.y / 6.) * 6. - 3., 1.5, py));
    paint = max(paint, BAND(fract(bW.y / 10. + .5) * 10. - 5., .06, py) * step(4.7, bW.x) * step(bW.x, 5.3));
  } else if (bW.z > 1.5) { hot = max(BAND(x - 5.35, .12, px), BAND(fract((bW.y + x * .9) / 5.) * 5. - 2.5, .35, py * 1.6) * step(x, 1.9) * step(.0, bW.y)); }
  else { vec2 e = 6. - abs(bW.xy); float m = min(e.x, e.y); paint = BAND(m - .55, .22, px) * step(min(x, abs(bW.y)), 4.6); }
  float chip = smoothstep(.3, .44, g3.r * .6 + g2.a * .4); paint *= chip; hot *= chip;
  diffuseColor.rgb = vec3(.034, .038, .046) * (.6 + .8 * g1.r) * (.75 + .3 * g2.a + .6 * g2.g) * (1. - .28 * worn) * (1. - crack * .6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .53, .57), paint * .8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .4, .03), hot * .85); paint = max(paint, hot);`;

// Graded earth: packed fines with gravel lying in them, coarser and darker where the bank is steep.
const EARTH = /* glsl */`
  WHOLE_
  bool up = true; vec4 g1 = texture2D(soilMap, bP.xz * .0073), g2 = texture2D(soilMap, bP.xz * .043 + .2), g3 = texture2D(soilMap, bP.xz * .085), g4 = texture2D(soilMap, bP.zx * .29 + .4);
  float bank = smoothstep(.015, .22, 1. - bN.y), loose = smoothstep(.42, .62, g1.r * .5 + g2.b * .5 + bank * .16), near_ = 1. / (1. + 14. * fwidth(bP.x) + 14. * fwidth(bP.z)), steep = smoothstep(.12, .4, 1. - bN.y); { vec2 q = abs(bN.x) > abs(bN.z) ? bP.zy : bP.xy; g3 = mix(g3, texture2D(soilMap, q * .085), steep); g4 = mix(g4, texture2D(soilMap, q * .29 + .4), steep); } float stone = max(g3.g, g4.g * .7) * (.35 + .65 * loose);
  diffuseColor.rgb = bT.rgb * (.55 + .8 * g1.b) * (.7 + .6 * g2.r) * (.8 + .4 * g3.a) * mix(vec3(1.06, 1.02, .96), vec3(.86, .9, .98), loose) * (.88 + stone * 1.5) * bT.a;
  vec2 bump = vec2(texture2D(soilMap, bP.xz * .085 + vec2(.004, 0.)).g - g3.g, texture2D(soilMap, bP.xz * .085 + vec2(0., .004)).g - g3.g) * (.5 + .9 * loose) * near_ + (vec2(texture2D(soilMap, bP.xz * .043 + .2 + vec2(.012, 0.)).b, texture2D(soilMap, bP.xz * .043 + .2 + vec2(0., .012)).b) - g2.b) * 1.1;`;
// Kerbs, posts and signs: their own colour, with cast concrete or paint grain.
const PROP = /* glsl */`
  bool up = bN.y > .6; vec2 q_ = up ? bP.xz : abs(bN.x) > abs(bN.z) ? bP.zy : bP.xy; vec3 g1 = texture2D(grain, q_ * .09).rgb, g2 = texture2D(grain, q_ * .6).rgb; diffuseColor.rgb *= (.7 + .4 * g1.r) * (.8 + .4 * g2.g);`;

// Ground picture that repeats without a seam: soft patches in red and blue, small round stones in green, fine sand in alpha.
let ground_; function groundTexture() {
  if (ground_) return ground_; const N = 512, d = new Uint8Array(N * N * 4), h = (i, j, s) => { let t = Math.imul(i * 374761 + j * 668265 + s * 982451, 1274126177); t ^= t >>> 13; t = Math.imul(t, 1103515245); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  const soft = (x, y, p, s) => { const u = (x / N) * p, v = (y / N) * p, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, A = a * a * (3 - 2 * a), B = b * b * (3 - 2 * b), I = (i + 1) % p, J = (j + 1) % p; return (h(i, j, s) * (1 - A) + h(I, j, s) * A) * (1 - B) + (h(i, J, s) * (1 - A) + h(I, J, s) * A) * B; };
  const fbm = (x, y, p, s, n) => { let v = 0, k = 0.5, w = 0; for (let o = 0; o < n; o++) { v += soft(x, y, p << o, s + o) * k; w += k; k *= 0.55; } return v / w; }, P = 56;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x / N) * P, v = (y / N) * P, i = Math.floor(u), j = Math.floor(v); let top = 0;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const c = (i + a + P) % P, e = (j + b + P) % P, q = Math.hypot(i + a + h(c, e, 1) - u, j + b + h(c, e, 2) - v), size = 0.22 + 0.5 * h(c, e, 3) ** 2; if (q < size) top = Math.max(top, Math.sqrt(1 - (q / size) ** 2) * (0.45 + 0.55 * h(c, e, 4))); }
    const o = (y * N + x) * 4; d[o] = fbm(x, y, 4, 11, 5) * 255; d[o + 1] = top * 255; d[o + 2] = fbm(x, y, 7, 31, 5) * 255; d[o + 3] = fbm(x, y, 64, 51, 3) * 255;
  }
  const t = (ground_ = new THREE.DataTexture(d, N, N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export class Blocks {
  constructor(scene, { area = { x0: -88, x1: 88, z0: -111, z1: 49 }, cutsX = [], cutsZ = [] } = {}) {
    Object.assign(this, mosaic(area, cutsX, cutsZ)); const n = (this.n = this.list.length);
    const range = new THREE.DataTexture(new Float32Array(360), 360, 1, THREE.RedFormat, THREE.FloatType); range.minFilter = range.magFilter = THREE.NearestFilter; range.needsUpdate = true;
    this.u = { grain: { value: grainTexture() }, soilMap: { value: groundTexture() }, range: { value: range }, wallZ: { value: -90 }, wallLevel: { value: 0 }, wallH: { value: WALL }, wallColor: { value: YELLOW.clone() }, sight: { value: 0 }, beamAt: { value: 0 }, depthOn: { value: 0 }, clock: { value: 0 }, eye: { value: new THREE.Vector4() }, look: { value: new THREE.Vector4(1, 0, 0, 1) }, zero: { value: new THREE.Vector2() }, area: { value: new THREE.Vector2(0, -31) }, lamps: { value: 0 }, body: { value: new THREE.Vector4(0, 0, 0, 0) }, sheet: { value: new THREE.Vector4() }, wave: { value: new THREE.Vector4() }, snow: { value: 0 }, tracks: { value: null }, torch: { value: new THREE.Vector4() }, puff: { value: new THREE.Vector4() }, trail: { value: new THREE.Vector2() }, gaze: { value: new THREE.Vector4(0, 0, 1, 0) }, wake: { value: new THREE.Vector4() } };
    const g = blockGeometry(), size = new Float32Array(n * 3);
    this.list.forEach((b, i) => size.set([b.w - 0.07, b.d - 0.07, b.r], i * 3));
    g.setAttribute('size', new THREE.InstancedBufferAttribute(size, 3));
    this.w = new Float32Array(n); this.w0 = new Float32Array(n); this.w1 = new Float32Array(n); this.off = new Float32Array(this.nx * this.nz); this.tint = new Float32Array(n * 4); g.setAttribute('tint', (this.tintAttr = new THREE.InstancedBufferAttribute(this.tint, 4).setUsage(THREE.DynamicDrawUsage)));
    this.material = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25, envMapIntensity: 0.9 }); this.dress(this.material, true);
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); this.dress(depth, false);
    const m = (this.mesh = new THREE.InstancedMesh(g, this.material, n)); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m);
    for (const k of ['h', 'h0', 'h1', 'late']) this[k] = new Float32Array(n);
    this.c0 = new Float32Array(n * 4); this.c1 = new Float32Array(n * 4); this.span = 0; this.soil = new Soil(scene, this); this.list.forEach((b, i) => this.move(i, -3));
  }
  // Adds block sizes, seams, wear, the wall's light and the robot's line of sight to a standard material.
  // `whole`: the same ground, but standing still and covering all the land. It leaves out the part the moving floor covers,
  // and rises where the wave (centre and radius) has passed.
  // Lit windows and signs answer the pointer: they burn brighter where it is, and for a moment where it has just been.
  glint(m) { m.onBeforeCompile = (s) => { Object.assign(s.uniforms, { gaze: this.u.gaze, wake: this.u.wake }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 sP;').replace('#include <project_vertex>', '#include <project_vertex>\nsP = gl_Position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 sP; uniform vec4 gaze, wake;').replace('#include <opaque_fragment>', '{ vec2 q = sP.xy / sP.w, a = (q - gaze.xy) * vec2(gaze.z, 1.), b = (q - wake.xy) * vec2(gaze.z, 1.); outgoingLight *= 1. + gaze.w * (2.6 * exp(-dot(a, a) * 26.) + 1.3 * exp(-dot(b, b) * 15.)); }\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'glint'; return m; }
  dress(material, full, kind = '', whole = false) {
    const road = kind === 'road', soil = kind === 'soil', prop = kind === 'prop';
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      if (road) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 way; varying vec3 bP, bN, bL, bW; varying vec2 bS; varying vec4 bT; varying float bR;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position; bL = vec3(0.); bP = (modelMatrix * vec4(position, 1.)).xyz; bN = vec3(0., 1., 0.); bS = vec2(1.); bT = vec4(0.); bR = 0.; bW = way;`);
      else if (soil || prop) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        ${soil ? 'attribute vec4 tint;' : ''} varying vec3 bP, bN, bL; varying vec2 bS; varying vec4 bT; varying float bR;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position; vec4 bW_ = vec4(position, 1.); vec3 bM_ = normal;
        #ifdef USE_INSTANCING
          bW_ = instanceMatrix * bW_; bM_ = mat3(instanceMatrix) * bM_;
        #endif
        bL = vec3(0.); bP = (modelMatrix * bW_).xyz; bN = normalize(mat3(modelMatrix) * bM_); bS = vec2(1.); bT = ${soil ? 'tint' : 'vec4(0.)'}; bR = 0.;${whole ? RISE('bP.xz') : ''}`);
      else s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 corner; attribute vec3 size; attribute vec4 tint; varying vec3 bP, bN, bL; varying vec2 bS; varying vec4 bT; varying float bR;`)
        .replace('#include <begin_vertex>', `vec3 transformed = position + vec3(corner.x * size.x * .5, 0., corner.y * size.y * .5); if (tint.w < -.99) transformed = vec3(0.);   // under the road nothing is seen, and faces edge-on to the camera would show as lines
       
        bL = transformed; bP = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz; bN = normal; bS = size.xy; bT = tint; bR = size.z;${whole ? `vec2 mid_ = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz; if (abs(mid_.x - area.x) < 87.99 && abs(mid_.y - area.y) < 79.99) transformed = vec3(0.);${RISE('mid_')}` : ''}`);
      if (whole) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 area; uniform vec4 wave;');
      if (!full) return;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${road ? 'varying vec3 bW;\n' : ''}${GLSL}`)
        .replace('#include <color_fragment>', road ? ASPHALT : soil ? EARTH.replace('WHOLE_', whole ? 'if (bP.x > sheet.x + .4 && bP.z > sheet.y + .4 && bP.x < sheet.z - .4 && bP.z < sheet.w - .4) discard;' : '') : prop ? '#include <color_fragment>' + PROP : `
          bool up = bN.y > .9; vec2 q = up ? bP.xz : abs(bN.x) > abs(bN.z) ? bP.zy : bP.xy; vec3 g1 = texture2D(grain, q * .07 + bR).rgb, g2 = texture2D(grain, q * .41 + bR * 3.).rgb;
          vec4 g0 = texture2D(soilMap, q * .011), g5 = texture2D(soilMap, q * .07 + bR); diffuseColor.rgb = bT.rgb * (.6 + .5 * g0.r + .25 * g5.b) * (.84 + .32 * g5.a) * (.92 + .16 * g2.g); if (up) diffuseColor.rgb *= 1. - .3 * smoothstep(.55, .72, g0.b);
          vec2 edge = bS * .5 - abs(bL.xz); float near_ = min(edge.x, edge.y), px = fwidth(near_), seam = 0.;
          
          if (!up) { float c = fract(bL.y / 2.2) * 2.2; seam = (1. - smoothstep(.03, .03 + fwidth(bL.y) * 1.4, min(c, 2.2 - c))) * .8; }
          diffuseColor.rgb *= 1. - .62 * seam;`)
        .replace('#include <roughnessmap_fragment>', `${SNOW(kind)}${soil ? ' bump *= 1. - .7 * white;' : ''}\n#include <roughnessmap_fragment>`)
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metalness * (1. - white);')
        .replace('#include <normal_fragment_maps>', soil ? '#include <normal_fragment_maps>\n normal = normalize(normal - (viewMatrix * vec4(bump.x, 0., bump.y, 0.)).xyz);' : '#include <normal_fragment_maps>')
        .replace('#include <roughnessmap_fragment>', road ? 'float roughnessFactor = clamp(.9 - .16 * worn - .1 * paint + (g2.g - .5) * .16, .5, 1.);' : soil ? 'float roughnessFactor = .95;' : prop ? 'float roughnessFactor = clamp(roughness + (g2.b - .5) * .3, .15, 1.);' : 'float roughnessFactor = clamp(roughness * (.75 + .5 * g0.b) + (g5.r - .5) * .3, .25, 1.);')
        .replace('#include <opaque_fragment>', `
          vec3 v_ = normalize(cameraPosition - bP); vec3 n_ = normalize(bN ${soil ? '- vec3(bump.x, 0., bump.y)' : ''} + (up ? vec3((g2.r - .5) * .05, 0., (g2.g - .5) * .05) : vec3(0.)));
          float floor_ = up ? 1. : clamp(1. + bL.y * .07, .25, 1.);
          outgoingLight = outgoingLight * floor_ + wallLight(bP, n_, v_, diffuseColor.rgb, roughnessFactor) * floor_;
          outgoingLight += vec3(.93, .96, 1.) * diffuseColor.rgb * street(bP, n_) * lamps * floor_; if (torch.w > .001) { vec3 t_ = torch.xyz + vec3(0., 1.6, 0.) - bP; float q_ = dot(t_, t_); outgoingLight += vec3(1., .66, .2) * diffuseColor.rgb * torch.w * (max(dot(n_, t_) / sqrt(q_), 0.) * .85 + .15) * 34. / (q_ + 15.) * smoothstep(900., 200., q_); } outgoingLight *= under(bP);
          if (sight > .001) {                               // only what the turning LiDAR can reach stays lit
            vec2 d = bP.xz - eye.xz; float r = length(d), a = atan(-d.y, d.x), far = texture2D(range, vec2(fract(a / 6.2831853), .5)).r;
            float seen = 1. - smoothstep(far + .25, far + .9, r), age = mod(beamAt - a, 6.2831853);
            float glow = seen * (.42 + .16 * white + (1.1 - .9 * white) * exp(-age * .8)) * exp(-r * .01);
            vec3 lit = outgoingLight * (.11 + 1.45 * glow) + wallColor * seen * (diffuseColor.rgb * .5 * exp(-age * 2.4) / (1. + r * .05));
            float line = (1. - smoothstep(.05, .05 + fwidth(bP.y) * 1.5, abs(bP.y - eye.y))) * ${soil ? 'smoothstep(.0, .12, 1. - bN.y)' : '(up ? 0. : 1.)'}; lit += wallColor * line * seen * (.6 + 3.5 * exp(-age * 3.));
            float rim = exp(-pow((r - far) * 2.2, 2.)) * (up ? .16 : 0.) * (.3 + exp(-age * 2.)); lit += wallColor * rim * step(bP.y, eye.y);
            outgoingLight = mix(outgoingLight, lit, sight);
          }
          if (depthOn > .001) {                             // colours by distance from a robot's depth camera
            vec2 d = bP.xz - eye.xz; float r = length(d), c = dot(d / max(r, .01), look.xy); float in_ = smoothstep(look.z, look.z + .02, c) * (1. - smoothstep(look.w, look.w + 2., r)), k = clamp(r / look.w, 0., 1.);
            vec3 heat = mix(vec3(1., .78, .12), mix(vec3(.75, .2, .22), vec3(.05, .09, .3), smoothstep(.4, 1., k)), smoothstep(0., .5, k)); float iso = 1. - smoothstep(.03, .03 + fwidth(r) * 1.4, abs(fract(r / 5. + .5) - .5) * 5.);
            outgoingLight = mix(outgoingLight, heat * (.16 + .9 * (diffuseColor.g + .2)) + iso * .12, in_ * depthOn * .85);
          }
${soil || prop ? '' : `if (bT.a > .01) { vec2 w = abs(bL.xz) - bS * .5 * .5; float in2 = up ? 1. - smoothstep(-.02, .02 + px, max(w.x, w.y)) : 0.; outgoingLight += wallColor * bT.a * in2 * (2.2 + .5 * sin(clock * 1.7 + bR * 40.)); }`}
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => `blocks${full}${kind}${whole}`;
  }
  move(i, h) { this.h[i] = h; const b = this.list[i], a = this.mesh.instanceMatrix.array, o = i * 16; a[o + 12] = b.x; a[o + 13] = h - Math.min(1, this.w[i] * 5) * 9; a[o] = a[o + 5] = a[o + 10] = this.w[i] < 0.2 ? 1 : 0; this.soil.dirty = true; a[o + 14] = b.z; this.mesh.instanceMatrix.needsUpdate = true; }
  paint(i, r, g, b, glow = 0) { this.tint.set([r, g, b, glow], i * 4); this.tintAttr.needsUpdate = this.soil.dirty = true; }
  // The pattern repeats, and there is one copy of every block, so any point has exactly one block that can stand there.
  find(x, z) { const { nx, nz } = this, i = ((Math.floor((x - this.x0) / CELL) % nx) + nx) % nx, j = ((Math.floor((z - this.z0) / CELL) % nz) + nz) % nz; return this.owner[j * nx + i]; }
  // Where the ground will stand once it has settled.
  h1busy(x, z) { const i = this.find(x, z); const w = this.busy ? this.w1[i] : this.w[i]; return (this.busy ? this.h1[i] : this.h[i]) + (w > 0.01 ? this.off[this.cellAt(x, z)] * w : 0); }
  cellAt(x, z) { const { nx, nz } = this; return (((Math.floor((z - this.z0) / CELL) % nz) + nz) % nz) * nx + (((Math.floor((x - this.x0) / CELL) % nx) + nx) % nx); }
  // Earth is not flat across a slab: how far each of its squares lies above or below the middle.
  relief(b, land = this.raw) { const h = land(b.x, b.z, b)[0]; for (const [c, dx, dz] of b.cells) { const r = land(b.x + dx, b.z + dz, b); this.off[c] = (r[4] ?? r[0]) - h; } }
  // Moves the floor along: blocks that fall behind reappear in front. Returns the ones that moved.
  centre(x, z) {
    const w = this.nx * CELL, d = this.nz * CELL, out = []; this.u.area.value.set(x, z);
    this.list.forEach((b, i) => { const kx = Math.round((x - b.x) / w), kz = Math.round((z - b.z) / d); if (kx || kz) { b.x += kx * w; b.z += kz * d; out.push(i); } }); return out;
  }
  // The land's zero point moved: everything keeps its place on screen.
  shift(dx, dz) { this.u.area.value.x += dx; this.u.area.value.y += dz; this.list.forEach((b, i) => { b.x += dx; b.z += dz; this.move(i, this.h[i]); }); this.refresh(); }
  refresh() { this.soil.refresh(this.u.area.value.x, this.u.area.value.y); }
  // Gives one block a new height and colour without disturbing the others.
  aim(i, [h, c, glow = 0, soil = 0], delay = 0) {
    if (!this.busy) { this.time = 0; this.span = 0.8; this.late.fill(-9); this.h0.set(this.h); this.h1.set(this.h); this.c0.set(this.tint); this.c1.set(this.tint); this.w0.set(this.w); this.w1.set(this.w); this.busy = true; }
    this.w0[i] = this.w[i]; this.w1[i] = soil; if (soil) this.relief(this.list[i]);
    this.h0[i] = this.h[i]; this.h1[i] = h; for (let j = 0; j < 4; j++) this.c0[i * 4 + j] = this.tint[i * 4 + j]; this.c1.set([c[0], c[1], c[2], glow], i * 4); this.late[i] = this.time + delay;
  }
  height(x, z) { const i = this.find(x, z); return i < 0 ? 0 : this.w[i] > 0.01 ? this.soil.at(x, z) ?? this.h[i] : this.h[i]; }
  // Starts rebuilding the ground. late(b) gives the second at which a block begins to move; Infinity waits for `front`.
  build(land, late, span = 0.8) {
    this.land = land; this.h0.set(this.h); this.c0.set(this.tint); this.time = 0; this.span = span;
    this.list.forEach((b, i) => { const [h, c, glow = 0, soil = 0] = land(b.x, b.z, b); this.h1[i] = h; this.w0[i] = this.w[i]; this.w1[i] = soil; if (soil) this.relief(b); this.c1.set([c[0], c[1], c[2], glow], i * 4); this.late[i] = late(b); });
    this.busy = true;
  }
  finish() { this.busy = false; this.w.set(this.w1); for (let i = 0; i < this.n; i++) this.move(i, this.h1[i]); this.tint.set(this.c1); this.tintAttr.needsUpdate = true; this.refresh(); }
  // front: the wall's position; blocks it has passed start to change.
  update(dt, front = null) {
    this.u.clock.value += dt; if (!this.busy) { if (this.soil.dirty) this.refresh(); return false; }
    this.time += dt; let left = 0;
    for (let i = 0; i < this.n; i++) {
      const b = this.list[i]; if (this.late[i] === Infinity && front !== null && (front === true || b.z > front)) this.late[i] = this.time + b.r * 0.22;
      const t = (this.time - this.late[i]) / this.span; if (t < 1) left++; else if (t > 1.5) continue; if (t <= 0) continue;
      const k = t >= 1 ? 1 : 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2;                     // slightly past the mark, then back
      this.w[i] = this.w0[i] + (this.w1[i] - this.w0[i]) * Math.min(1, t);
      this.move(i, this.h0[i] + (this.h1[i] - this.h0[i]) * k + (t < 1 && !this.w1[i] && this.c1[i * 4 + 3] >= 0 ? Math.sin(t * Math.PI) * (0.5 + b.q * 1.6) : 0));
      const c = Math.min(1, t * 2); for (let j = i * 4; j < i * 4 + 4; j++) this.tint[j] = this.c0[j] + (this.c1[j] - this.c0[j]) * c;
    }
    this.tintAttr.needsUpdate = true; if (!left) this.busy = false; this.refresh();
    return true;
  }
  // The LiDAR's view: 360 distances from (x, z), one per degree, counted anticlockwise from +x.
  see(x, y, z, ranges, beam) { const r = this.u.range.value; r.image.data.set(ranges); r.needsUpdate = true; this.u.eye.value.set(x, y, z, 0); this.u.beamAt.value = beam; }
}

// The wall of light itself: a bright edge on top and grain that streams along it.
export function lightWall(u) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(420, 1, 1, 1).translate(0, 0.5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...u, near: { value: 0 } },
    vertexShader: 'varying vec3 P; uniform float wallH; void main(){ vec4 w = modelMatrix * vec4(position.x, position.y * (wallH + 3.) - 3., position.z, 1.); P = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `varying vec3 P; uniform sampler2D grain; uniform float wallLevel, wallH, clock; uniform vec3 wallColor;
      void main(){ float h = clamp(P.y / wallH, 0., 1.); float s = texture2D(grain, vec2(P.x * .006 + clock * .05, P.y * .09)).r * .6 + texture2D(grain, vec2(P.x * .021 - clock * .09, P.y * .33 + .3)).g * .4;
        float speck = texture2D(grain, vec2(P.x * .3, P.y * .55 + clock * .02)).g; float edge = exp(-(1. - h) * 26.) * 3.2 + exp(-(1. - h) * 5.) * .9;
        float body = (.24 + .5 * smoothstep(.3, .75, s)) * (.55 + .45 * h) * (.75 + .5 * speck);
        vec3 c = mix(vec3(1., .46, .03), wallColor, smoothstep(.2, 1., h + s * .35)) * (body + edge); gl_FragColor = vec4(c * wallLevel * 1.35, clamp(wallLevel, 0., 1.) * (.55 + .35 * s)); }` }));
  m.frustumCulled = false; m.renderOrder = 4; m.layers.set(1);
  return m;
}
