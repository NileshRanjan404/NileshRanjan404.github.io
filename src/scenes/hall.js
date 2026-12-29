// The laboratory: a hall modelled and lit in Blender (tools/build_lab.py). Its light is baked into two pictures that
// hold six lighting circuits, so each circuit can be dimmed on its own for almost nothing.
// The yellow LiDAR beam is drawn by the surfaces themselves: a point lights up only if the scanner can really see it.
import * as THREE from 'three';
import { pull } from '../lib/progress.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { gl } from '../lib/stage.js';

export const CIRCUITS = ['front', 'mid', 'far', 'warm', 'left', 'right'];
const TINTS = ['#e8f0ff', '#dce9ff', '#d2e3ff', '#ffc98c', '#ffd9bd', '#e4eeff'];
const YELLOW = new THREE.Color('#ffc21a');
// Half the memory of a half-float picture. Good for light that is blurred anyway; the main picture keeps the finer format.
// Some phones can't draw into it, and they get the bigger one.
const slim = () => (gl().extensions.has('EXT_color_buffer_float') ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType });
export const EYE = new THREE.Vector3(0, 1.42, 0);          // the LiDAR's place in the hall

const COMMON = /* glsl */`
  #define PI 3.14159265
  uniform float level[6]; uniform vec3 tint[6]; uniform vec3 eye, beamColor;
  uniform samplerCube env, range; uniform sampler2D grain;
  uniform float envLevel, dots, line, phase, swept, sector, aim, fogAmount, pickOn, clock; uniform mat4 pickBox;
  float sq(float v) { return v * v; }
  // The object somebody is looking at: thin level slices, as a scanner would take them, and one bright slice that climbs.
  vec3 picked(vec3 P, vec3 N, vec3 c) {
    if (pickOn < .004) return c; vec3 q = (pickBox * vec4(P, 1.)).xyz; if (any(greaterThan(abs(q), vec3(.5)))) return c;
    float f = fwidth(P.y) + 1e-4, y = abs(fract(P.y / .16) - .5) * .16, slices = (1. - smoothstep(.006, .006 + f * 1.3, y)) * (1. - abs(N.y)) * clamp(.09 / f, 0., 1.) * .55;
    float top = fract(clock * .34) * 1.5 - .75, sweep = exp(-sq((q.y - top) * 26.)), wake = exp(-max(top - q.y, 0.) * 7.) * step(q.y, top);
    return c * (1. + .35 * pickOn) + beamColor * pickOn * (slices * (.1 + .9 * wake) + sweep * .5);
  }
  vec3 baked(sampler2D a, sampler2D b, vec2 uv, float gain[6]) {
    vec3 p = texture2D(a, uv).rgb, q = texture2D(b, uv).rgb; p *= p; q *= q;
    return tint[0] * p.r * gain[0] * level[0] + tint[1] * p.g * gain[1] * level[1] + tint[2] * p.b * gain[2] * level[2]
         + tint[3] * q.r * gain[3] * level[3] + tint[4] * q.g * gain[4] * level[4] + tint[5] * q.b * gain[5] * level[5];
  }
  // The scan: dots on a grid of beam angles, brightest just behind the beam, plus the flat slice a real 2D LiDAR reads.
  vec3 scan(vec3 P, vec3 N) {
    if (dots + line < .004) return vec3(0.);
    vec3 d = P - eye; float L = length(d); vec3 dir = d / L;
    if (L > textureCube(range, dir).r + .05 + L * .012) return vec3(0.);
    float az = atan(dir.z, dir.x), el = asin(dir.y);
    float gone = mod(phase - az, 2. * PI);                       // how far the beam has turned since it passed here
    float fresh = gone < swept ? 1. : 0.;
    float face = clamp(dot(-dir, N), 0., 1.), px = length(fwidth(dir));
    vec2 cell = vec2(2. * PI / 1080., PI / 460.), g = abs(fract(vec2(az, el) / cell) - .5) * cell * vec2(cos(el), 1.);
    float r = .0015, aa = max(px, .0003);
    float dot_ = (1. - smoothstep(r - aa * .7, r + aa * .7, length(g))) * mix(1.15, .5, smoothstep(.0015, .006, px));
    dot_ *= smoothstep(-.95, -.7, el) * (1. - smoothstep(1.0, 1.25, el));
    float glow = 7. * exp(-gone * 9.) + 2.1 * exp(-gone * .45);
    float edge = exp(-sq(gone / .012)) * 3.;
    float want = sector > 0. ? smoothstep(sector, sector * .55, abs(mod(az - aim + PI, 2. * PI) - PI)) : 1.;
    float slice = (1. - smoothstep(.012, .012 + fwidth(P.y) * 1.5, abs(P.y - eye.y))) * (.55 + 6. * exp(-gone * 5.));
    return beamColor * fresh * want * ((dot_ * glow * (.35 + .65 * face) + edge * .22 * face) * dots * (1. / (1. + L * .012)) + slice * line);
  }
  vec3 haze(vec3 c, float d) { float f = 1. - exp(-d * .011); return mix(c, vec3(.022, .034, .055) * fogAmount, f); }
  // Reflections of the hall, corrected for where the surface stands inside it.
  vec3 room(vec3 P, vec3 R, float rough) {
    vec3 hi = (vec3(15., 15., 15.) - P) / R, lo = (vec3(-15., 0., -36.) - P) / R, m = max(hi, lo);
    return textureLod(env, P + R * min(min(m.x, m.y), m.z) - vec3(0., 3., 0.), rough * 6.5).rgb * envLevel;
  }`;

const VERT = /* glsl */`
  attribute vec4 color; attribute float leaf; uniform float open; varying vec3 P, N; varying vec4 C; varying vec2 U; varying float D;
  void main() { vec4 w = modelMatrix * vec4(position, 1.); D = leaf; w.x += leaf * open * 6.5; P = w.xyz; N = normalize(mat3(modelMatrix) * normal); C = color; U = uv; gl_Position = projectionMatrix * viewMatrix * w; }`;

const SURFACE = /* glsl */`
  varying vec3 P, N; varying vec4 C; varying vec2 U; varying float D; uniform sampler2D lightA, lightB; uniform float gain[6], open;
  ${COMMON}
  void main() {
    if (abs(D) > .5 && abs(P.x) > 6.45) discard;                 // an open door leaf is inside the wall
    vec3 n = normalize(N), v = normalize(cameraPosition - P), a = abs(n);
    bool metal = C.a < .5; float rough = metal ? C.a * 2. : C.a * 2. - 1.;
    vec2 q = a.y > .6 ? P.xz : a.x > a.z ? P.zy : P.xy;
    vec3 g = texture2D(grain, q * .11).rgb, h = texture2D(grain, q * .83 + .37).rgb;
    vec3 base = C.rgb * (.72 + .5 * g.r) * (.86 + .28 * h.g);
    base *= 1. - .35 * smoothstep(1.6, 0., P.y) * g.g * step(a.y, .6);      // walls and legs are dirtier near the floor
    rough = clamp(rough + (g.g - .5) * .3 + (h.b - .5) * .2, .12, 1.);
    vec3 light = baked(lightA, lightB, U, gain);
    float nv = clamp(dot(n, v), 0., 1.); vec3 f0 = metal ? base : vec3(.04);
    vec3 F = f0 + (max(vec3(1. - rough), f0) - f0) * pow(1. - nv, 5.);
    float open = clamp(dot(light, vec3(.5)) * 2.2, .06, 1.);
    vec3 c = base * light * (metal ? .55 : 1.) + room(P, reflect(-v, n), rough) * F * open * 1.5;
    c += scan(P, n); c = picked(P, n, c);
    if (open > .001) { float d = P.z + 36.; vec3 L = vec3(clamp(P.x, -6.2 * open, 6.2 * open), clamp(P.y, 0., 9.), -36.) - P; float q = dot(L, L); c += beamColor * open * base * max(dot(n, normalize(L + 1e-4)), 0.) * 26. / (6. + q) * step(.0, d); }
    gl_FragColor = vec4(haze(c, distance(cameraPosition, P)), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const FLOOR = /* glsl */`
  varying vec3 P, N; varying vec4 C; varying vec2 U; uniform sampler2D lightA, lightB, mirror; uniform float gain[6], ring, mirrorOn; uniform mat4 mirrorMatrix; uniform vec3 body;
  // A single glint in the reflection must not flash across the floor.
  vec3 seen(sampler2D t, vec2 p, float l){ return min(textureLod(t, p, l).rgb, vec3(1.6)); }
  ${COMMON}
  float ln(float d, float w, float aa) { return 1. - smoothstep(w - aa, w + aa, abs(d)); }
  void main() {
    vec3 v = normalize(cameraPosition - P), n = vec3(0., 1., 0.); float r = length(P.xz), aa = fwidth(r) * .7 + 1e-4;
    vec3 g = texture2D(grain, P.xz * .047).rgb, h = texture2D(grain, P.xz * .31 + .2).rgb, k = texture2D(grain, P.xz * 1.3).rgb;
    // polished concrete, worn in patches, with joints and painted lanes
    vec3 base = vec3(.095, .108, .128) * (.62 + .75 * g.r) * (.8 + .4 * h.g) * (.9 + .2 * k.g);
    float rough = clamp(.16 + .42 * smoothstep(.42, .75, g.g * .6 + h.r * .4) + .1 * k.b, .08, .8);
    vec2 j = abs(fract(P.xz / vec2(6., 5.) + .5) - .5) * vec2(6., 5.), fw = fwidth(P.xz);
    float joint = max(1. - smoothstep(.02, .02 + fw.x, j.x), 1. - smoothstep(.02, .02 + fw.y, j.y));
    base *= 1. - .7 * joint; rough = mix(rough, .9, joint);
    float wear = smoothstep(.2, .5, h.r * .6 + k.g * .4), lane = ln(abs(P.x) - 5.7, .07, fw.x) * step(P.z, 13.) * wear;
    base = mix(base, vec3(.72, .44, .02), lane * .8); rough = mix(rough, .5, lane);
    // the turntable: brushed steel, degree marks and a ring of light
    if (r < 3.62) {
      float plate = 1. - smoothstep(3.42 - aa, 3.42 + aa, r), t = atan(P.z, P.x);
      float brushed = texture2D(grain, vec2(r * 1.9, t * .35)).b;
      base = mix(base, vec3(.05, .056, .066) * (.7 + .6 * brushed), plate); rough = mix(rough, .2 + .22 * brushed, plate);
      float da = 2. * PI / 72., f = abs(fract(t / da + .5) - .5) * da * r, big = step(abs(fract(t / (da * 6.) + .5) - .5), .5 / 6. );
      float tick = (1. - smoothstep(.012, .012 + aa * 1.6, f)) * step(3.26 - .16 * big, r) * step(r, 3.34);
      base = mix(base, vec3(.5, .55, .6), tick * .85);
      base *= 1. - .8 * max(ln(r - 2.96, .012, aa), ln(r - 1.1, .008, aa));
    }
    vec3 light = baked(lightA, lightB, U, gain);
    // soft contact shadow of the robot
    vec2 q = P.xz; float cs = cos(body.z), sn = sin(body.z); q = mat2(cs, sn, -sn, cs) * (q - body.xy);
    float gap = length(max(abs(q) - vec2(.78, .62), 0.)); float ao = 1. - .78 * exp(-gap * gap * 3.2);
    light *= ao;
    float nv = clamp(dot(n, v), 0., 1.), F = .035 + .965 * pow(1. - nv, 5.) * (1. - rough * .75);
    F = max(F, r < 3.42 ? .16 : 0.);
    vec3 R = reflect(-v, n); R.xz += (h.rg - .5) * .05 * rough; vec3 spec = room(P, normalize(R), rough);
    if (mirrorOn > .5) {
      vec4 m = mirrorMatrix * vec4(P.x + (k.r - .5) * .05 * rough, 0., P.z + (k.g - .5) * .05 * rough, 1.); vec2 uv = m.xy / m.w; float lod = rough * 5.5, s = rough * .02;
      vec3 a = seen(mirror, uv, lod) * .34;
      a += (seen(mirror, uv + vec2(s, s * 1.8), lod) + seen(mirror, uv + vec2(-s, s * 1.8), lod) + seen(mirror, uv + vec2(s, -s * 1.8), lod) + seen(mirror, uv + vec2(-s, -s * 1.8), lod)) * .165;
      spec = a;
    }
    vec3 c = base * light + spec * F * mix(1., ao, .35);
    float d = abs(r - 3.5), lit = 1. - smoothstep(.028 - aa, .028 + aa, d);
    c += beamColor * ring * (lit * 2.6 + .02 / (.02 + d * d * 2.4) * .12 * (base * 6. + .06));
    c += scan(P, n) * (1. - .4 * lit);
    gl_FragColor = vec4(haze(c, distance(cameraPosition, P)), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

const LAMP = /* glsl */`
  varying vec3 P, N; varying vec4 C; varying vec2 U; ${COMMON}
  void main() { int g = int(C.a * 6.); float l = 0.; for (int i = 0; i < 6; i++) if (i == g) l = level[i];
    gl_FragColor = vec4(haze(C.rgb * (.012 + l * 3.4), distance(cameraPosition, P) * .4), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const SCREEN = /* glsl */`
  varying vec3 P, N; varying vec4 C; varying vec2 U; uniform sampler2D map; uniform float power; ${COMMON}
  void main() { vec3 t = texture2D(map, U).rgb; float s = .93 + .07 * sin(U.y * 1400.); float nv = clamp(dot(normalize(N), normalize(cameraPosition - P)), 0., 1.);
    vec3 c = t * t * 1.9 * power * s + room(P, reflect(normalize(P - cameraPosition), normalize(N)), .15) * (.03 + .3 * pow(1. - nv, 5.)) + scan(P, normalize(N)) * .4;
    gl_FragColor = vec4(haze(c, distance(cameraPosition, P) * .6), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const GLASS = /* glsl */`
  varying vec3 P, N; varying vec4 C; varying vec2 U; ${COMMON}
  void main() { vec3 v = normalize(cameraPosition - P), n = normalize(N); float F = .05 + .6 * pow(1. - abs(dot(n, v)), 4.);
    gl_FragColor = vec4(room(P, reflect(-v, n), .05) * F + vec3(1., .74, .42) * level[3] * .055 * (.6 + .4 * sin(P.x * 1.7 + P.y * 2.2)) + scan(P, n) * .15, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// A small tiling texture: blotches, fine grain and streaks.
export function grainTexture(n = 256) {
  const out = new Uint8Array(n * n * 4), rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const layer = (cx, cy) => { const c = Float32Array.from({ length: cx * cy }, rnd); return (x, y) => {
    const u = (x / n) * cx, v = (y / n) * cy, i = Math.floor(u), j = Math.floor(v), s = (t) => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j), at = (p, q) => c[(q % cy) * cx + (p % cx)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const mix = (sizes) => { const l = sizes.map(([x, y, w]) => [layer(x, y), w]), t = sizes.reduce((s, z) => s + z[2], 0); return (x, y) => l.reduce((s, [f, w]) => s + f(x, y) * w, 0) / t; };
  const r = mix([[4, 4, 5], [9, 9, 4], [21, 21, 2], [50, 50, 1.5]]), g = mix([[7, 7, 3], [32, 32, 3], [90, 90, 4], [200, 200, 4]]), b = mix([[128, 3, 5], [240, 6, 5], [40, 2, 2]]);
  const push = (v, k) => Math.max(0, Math.min(255, ((v - 0.5) * k + 0.5) * 255));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; out[i] = push(r(x, y), 1.9); out[i + 1] = push(g(x, y), 2); out[i + 2] = push(b(x, y), 1.8); out[i + 3] = 255; }
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export async function loadHall(base, version) {
  const url = (f) => `${base}${f}?v=${version}`, pic = new THREE.TextureLoader();
  const picture = (f) => pull(url(f)).then((u) => pic.loadAsync(u)).then((t) => { t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; });
  const [model, light, la, lb, fa, fb] = await Promise.all([pull(url('lab.glb')).then((u) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(u)), pull(url('light.json')).then(fetch).then((r) => r.json()), ...['lab_a.webp', 'lab_b.webp', 'floor_a.webp', 'floor_b.webp'].map(picture)]);
  const mesh = {}; model.scene.updateMatrixWorld(true);
  model.scene.traverse((o) => { if (o.isMesh) mesh[o.name] = o; });
  return { mesh, light, la, lb, fa, fb };
}

export class Hall {
  constructor({ mesh, light, la, lb, fa, fb }, stage, { small = false } = {}) {
    this.stage = stage; this.small = small;
    const u = (this.u = {
      level: { value: [0, 0, 0, 0, 0, 0] }, tint: { value: TINTS.map((c) => new THREE.Color(c)) }, eye: { value: EYE.clone() }, beamColor: { value: YELLOW },
      env: { value: null }, range: { value: null }, grain: { value: grainTexture() }, envLevel: { value: 0 }, dots: { value: 0 }, line: { value: 0 }, phase: { value: 0 }, swept: { value: 0 },
      sector: { value: 0 }, aim: { value: 0 }, fogAmount: { value: 0 }, ring: { value: 0 }, power: { value: 0 }, mirror: { value: null }, mirrorOn: { value: 0 }, mirrorMatrix: { value: new THREE.Matrix4() }, body: { value: new THREE.Vector3() }, map: { value: null }, open: { value: 0 }, pickOn: { value: 0 }, clock: { value: 0 }, pickBox: { value: new THREE.Matrix4() },
    });
    const make = (fragmentShader, more = {}, set = {}) => new THREE.ShaderMaterial({ uniforms: { ...u, ...more }, vertexShader: VERT, fragmentShader, ...set });
    const gains = (name) => ({ value: CIRCUITS.map((_, i) => light[name + i] * GAIN[i]) });
    const looks = {
      lab: make(SURFACE, { lightA: { value: la }, lightB: { value: lb }, gain: gains('lab') }), floor: make(FLOOR, { lightA: { value: fa }, lightB: { value: fb }, gain: gains('floor') }),
      lamps: make(LAMP), screens: make(SCREEN), glass: make(GLASS, {}, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    };
    this.group = new THREE.Group(); this.mesh = {};
    for (const [name, m] of Object.entries(mesh)) { if (!looks[name]) continue; const o = new THREE.Mesh(m.geometry, looks[name]); m.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.frustumCulled = false; this.group.add(o); this.mesh[name] = o; }
    this.door(); this.clear(); stage.scene.add(this.group);
    this.measure(); this.portrait();
    this.air();
    this.mirrorCamera = stage.camera.clone(); this.target = null;
  }

  // The arena door is part of the hall's one mesh. Its two leaves are found by position and given a side, so the shader can slide them.
  door() {
    const g = this.mesh.lab.geometry, m = this.mesh.lab, p = g.attributes.position, ix = g.index, side = new Float32Array(p.count), v = [0, 1, 2].map(() => new THREE.Vector3()); m.updateMatrix();
    for (let i = 0; i < ix.count; i += 3) {
      v.forEach((q, k) => q.fromBufferAttribute(p, ix.getX(i + k)).applyMatrix4(m.matrix)); if (!v.every((q) => Math.abs(q.x) < 6.4 && q.y < 9.2 && q.y > -0.1 && q.z < -34.9 && q.z > -35.92)) continue;
      const x = (v[0].x + v[1].x + v[2].x) / 3, y = (v[0].y + v[1].y + v[2].y) / 3, seam = y > 2.6 && y < 6.6 ? Math.min(1, y - 2.6, 6.6 - y) : 0; if (y < 0.11 && v.every((q) => q.y < 0.12 && q.z > -35.6)) continue; for (let k = 0; k < 3; k++) side[ix.getX(i + k)] = x < seam ? -1 : 1;
    }
    for (const o of Object.values(this.mesh)) o.geometry.setAttribute('leaf', o === m ? new THREE.BufferAttribute(side, 1) : new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count), 1));
    const u = this.u, way = new THREE.Mesh(new THREE.PlaneGeometry(12.7, 9.2).translate(0, 4.6, 0), new THREE.ShaderMaterial({ uniforms: { open: u.open, beamColor: u.beamColor, grain: u.grain, phase: u.phase }, vertexShader: 'varying vec3 P; void main(){ vec4 w = modelMatrix * vec4(position, 1.); P = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying vec3 P; uniform float open; uniform vec3 beamColor; uniform sampler2D grain; void main(){ float s = texture2D(grain, vec2(P.x * .03, P.y * .4)).b * .6 + texture2D(grain, vec2(P.x * .09, P.y * .9)).g * .4; float h = P.y / 9.; gl_FragColor = vec4(mix(vec3(1., .5, .05), beamColor, h) * open * (.7 + 1.5 * s + 2. * exp(-(1. - h) * 9.)), 1.); }' }));
    way.position.z = -35.95; way.frustumCulled = false; this.group.add(way); this.way = way;
  }

  // Takes the still arm off its pedestal: a moving one stands there. The guard rail around it stays.
  clear() {
    const m = this.mesh.lab, g = m.geometry, p = g.attributes.position, ix = g.index, keep = [], v = new THREE.Vector3(), inv = new THREE.Matrix4().makeTranslation(8.7, 0, -14.2).multiply(new THREE.Matrix4().makeRotationY((-12 * Math.PI) / 180)).invert();
    const inside = (i) => { v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).applyMatrix4(inv); return v.y > 1.53 && v.y < 8.6 && Math.hypot(v.x, v.z) < 4 && !(Math.abs(v.x) > 2.5 && Math.abs(v.z) < 2.75 && v.y < 3.02 && Math.abs(Math.abs(v.x) - 2.6) < 0.08); };
    for (let i = 0; i < ix.count; i += 3) { const t = [0, 1, 2].map((k) => ix.getX(i + k)); if (!t.every(inside)) keep.push(...t); } g.setIndex(keep);
  }

  // Distance from the LiDAR to every surface around it, so that the beam cannot pass through things.
  measure() {
    const size = 512, t = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    const cam = new THREE.CubeCamera(0.05, 80, t); cam.position.copy(EYE);
    const far = new THREE.ShaderMaterial({ uniforms: { eye: this.u.eye }, side: THREE.DoubleSide, vertexShader: 'varying vec3 P; void main(){ vec4 w = modelMatrix * vec4(position, 1.); P = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec3 P; uniform vec3 eye; void main(){ gl_FragColor = vec4(distance(P, eye), 0., 0., 1.); }' });
    const scene = new THREE.Scene(); for (const n of ['lab', 'floor', 'screens', 'glass']) { const m = this.mesh[n]; const c = new THREE.Mesh(m.geometry, far); m.matrix.compose(m.position, m.quaternion, m.scale); m.matrix.decompose(c.position, c.quaternion, c.scale); c.frustumCulled = false; scene.add(c); }
    offscreen(() => cam.update(gl(), scene));
    this.u.range.value = t.texture; far.dispose();
    // the flat slice at LiDAR height, read back as 360 distances for the displays
    this.slice = new Float32Array(360); const row = new Uint16Array(size * 4), dir = new THREE.Vector3();
    const rows = {};
    for (const [face, s] of [[0, 1], [1, -1], [4, 1], [5, -1]]) { try { gl().readRenderTargetPixels(t, 0, size / 2, size, 1, row, face); rows[face] = [Float32Array.from(row, (h) => THREE.DataUtils.fromHalfFloat(h)), s]; } catch { return; } }
    const stride = Object.values(rows).some(([v]) => v.subarray(size).some((d) => d > 0)) ? 4 : 1;      // some browsers hand back one number for a pixel, others four
    for (let a = 0; a < 360; a++) {
      const r = (a * Math.PI) / 180; dir.set(Math.cos(r), 0, Math.sin(r));
      const x = Math.abs(dir.x) >= Math.abs(dir.z), face = x ? (dir.x > 0 ? 0 : 1) : dir.z > 0 ? 4 : 5, m = Math.max(Math.abs(dir.x), Math.abs(dir.z));
      const s = face === 0 ? -dir.z : face === 1 ? dir.z : face === 4 ? dir.x : -dir.x;
      this.slice[a] = rows[face][0][Math.min(size - 1, Math.floor(((s / m + 1) / 2) * size)) * stride];
    }
  }

  // A picture of the lit hall in all directions: what shiny things reflect.
  portrait() {
    const t = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.1, 90, t), u = this.u; cam.position.set(0, 3, 0);
    const scene = new THREE.Scene(), dark = new THREE.CubeTexture(); u.env.value = dark;
    const blank = new THREE.WebGLCubeRenderTarget(4); u.env.value = blank.texture;
    u.level.value = [1, 1, 1, 1, 1, 1]; u.power.value = 1; u.fogAmount.value = 1; u.ring.value = 1;
    scene.add(this.group); offscreen(() => cam.update(gl(), scene));
    u.level.value = [0, 0, 0, 0, 0, 0]; u.power.value = u.fogAmount.value = u.ring.value = 0;
    this.stage.scene.add(this.group); u.env.value = t.texture; blank.dispose();
    const pm = new THREE.PMREMGenerator(gl()); offscreen(() => { this.robotEnv = pm.fromCubemap(t.texture).texture; }); pm.dispose();
  }

  // Light in the air: shafts under the lamps, dust, and the sheet of the scanning beam.
  air() {
    const u = this.u, add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
    const shaft = (top, bottom, high, low, x, z, circuit, k) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, high - low, 40, 1, true), new THREE.ShaderMaterial({ ...add, uniforms: { level: u.level, k: { value: k }, tint: { value: new THREE.Color(TINTS[circuit]) } },
        vertexShader: 'varying vec3 n, w; varying float h; void main(){ h = uv.y; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; n = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: `varying vec3 n, w; varying float h; uniform float level[6], k; uniform vec3 tint; void main(){ vec3 v = normalize(cameraPosition - w); float e = abs(dot(normalize(n.xz), normalize(v.xz))); gl_FragColor = vec4(tint * level[${circuit}] * k * pow(e, 2.2) * h * h, 1.); }` }));
      m.position.set(x, (high + low) / 2, z); m.renderOrder = 5; this.group.add(m); return m;
    };
    this.airy = [shaft(3.1, 3.5, 9, 0, 0, 0, 0, 0.05), shaft(0.6, 2.9, 9.6, 0, 8.2, -12.7, 5, 0.1), shaft(0.5, 2.2, 8.5, 0, 7.6, -27, 5, 0.09)];
    const n = this.small ? 160 : 420, pos = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set([(Math.random() - 0.5) * 17, Math.random() * 8, -13 + Math.random() * 22], i * 3); seed[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.clock = { value: 0 }; this.pixels = { value: 900 };
    const dust = new THREE.Points(g, new THREE.ShaderMaterial({ ...add, uniforms: { ...u, clock: this.clock, pixels: this.pixels },
      vertexShader: `attribute float seed; uniform float clock, pixels, level[6], dots, phase, swept; uniform vec3 beamColor; varying vec3 c;
        void main(){ vec3 p = position; p.x += sin(clock * .11 + seed * 40.) * .7; p.y = mod(p.y + clock * .05 * (seed + .3), 8.); p.z += cos(clock * .09 + seed * 70.) * .7;
          float gone = mod(phase - atan(p.z, p.x), 6.2831853), hit = gone < swept ? exp(-gone * 12.) : 0.;
          c = vec3(.75, .86, 1.) * (.1 * level[0] + .05 * level[1]) * (.4 + seed) + beamColor * hit * dots * 1.6;
          vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = clamp((.012 + .02 * seed) * pixels / -v.z, 1., 9.); c *= smoothstep(.6, 2.5, -v.z); }`,
      fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - .5); gl_FragColor = vec4(c * smoothstep(.5, .1, r), 1.); }' }));
    dust.frustumCulled = false; dust.renderOrder = 6; this.group.add(dust); this.airy.push(dust);
    const fan = new THREE.BufferGeometry(), R = 34; fan.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, R, 15, 0, R, 0, 0, R, -4, 0], 3)); fan.setAttribute('side', new THREE.Float32BufferAttribute([0, 1, 0, -1], 1)); fan.setIndex([0, 1, 2, 0, 2, 3]);
    this.beam = new THREE.Mesh(fan, new THREE.ShaderMaterial({ ...add, uniforms: { dots: u.dots, line: u.line, beamColor: u.beamColor, grain: u.grain, clock: this.clock },
      vertexShader: 'attribute float side; varying vec3 p, w; void main(){ p = position; vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }',
      fragmentShader: `varying vec3 p, w; uniform float dots, line, clock; uniform vec3 beamColor; uniform sampler2D grain;
        void main(){ float r = length(p), up = p.y / r; float smoke = texture2D(grain, p.xy * .06 + clock * .01).r; float ray = .5 + .5 * smoothstep(.2, 1., abs(fract(atan(p.y, p.x) * 36.) - .5) * 2.);
          float sheet = (.05 + .1 * smoke) * ray * smoothstep(.45, .1, abs(up)) * dots; float core = exp(-pow(p.y / (.012 + fwidth(p.y) * .8), 2.)) * (.9 * dots + .3 * line);
          gl_FragColor = vec4(beamColor * (sheet + core) * exp(-r * .045) * smoothstep(.3, 1.2, r) * step(0., w.y), 1.); }` }));
    this.beam.position.copy(EYE); this.beam.frustumCulled = false; this.beam.renderOrder = 7; this.group.add(this.beam); this.airy.push(this.beam);
  }

  set(levels, { dots, line, phase, swept, sector = 0, aim = 0, ring, power }) {
    const u = this.u, mean = levels.reduce((s, v) => s + v, 0) / 6;
    levels.forEach((v, i) => { u.level.value[i] = v; });
    Object.entries({ dots, line, phase, swept, sector, aim, ring, power }).forEach(([k, v]) => { u[k].value = v; });
    u.envLevel.value = levels[0] * 0.4 + levels[1] * 0.3 + levels[2] * 0.3; u.fogAmount.value = mean;
    this.beam.rotation.y = -phase; this.beam.visible = dots + line > 0.004;
  }

  // Draws the hall upside down for the floor to reflect.
  reflect(camera, w, h) {
    const W = Math.max(2, Math.round(w * 0.5)), H = Math.max(2, Math.round(h * 0.5)), m = this.mirrorCamera, floor = this.mesh.floor;
    if (!this.target || this.target.width !== W || this.target.height !== H) { this.target?.dispose(); this.target = new THREE.WebGLRenderTarget(W, H, { ...slim(), generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.u.mirror.value = this.target.texture; }
    const t = this.stage.controls.target; m.position.copy(camera.position).setY(-camera.position.y); m.up.set(0, 1, 0); m.lookAt(t.x, -t.y, t.z); m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix); m.projectionMatrix.elements[9] *= -1; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.layers.mask = 1;
    this.u.mirrorMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const shown = this.airy.map((o) => o.visible); this.airy.forEach((o) => { o.visible = false; }); floor.visible = false; this.u.mirrorOn.value = 0; if (this.shade) this.shade.visible = false;
    offscreen(() => { gl().setRenderTarget(this.target); gl().render(this.stage.scene, m); });
    floor.visible = true; this.airy.forEach((o, i) => { o.visible = shown[i]; }); this.u.mirrorOn.value = 1; if (this.shade) this.shade.visible = true;
  }
}
const GAIN = [1.5, 2.1, 2.0, 3.0, 2.9, 3.6];

// Runs drawing that goes into textures without disturbing the shared renderer's settings.
export function offscreen(run) {
  const r = gl(), auto = r.shadowMap.autoUpdate, tone = r.toneMapping, sc = r.getScissorTest(); r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; r.setScissorTest(false);
  run(); r.setRenderTarget(null); r.shadowMap.autoUpdate = auto; r.toneMapping = tone; r.setScissorTest(sc);
}

// Glow, tone, vignette and a little film grain.
export class Film {
  constructor(samples = 4) {
    this.samples = samples; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const pass = (f, u) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: u, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; ${f}` });
    this.down = pass(`uniform sampler2D t; uniform vec2 s; uniform float cut; vec3 g(vec2 o){ vec3 c = min(texture2D(t, v + o * s).rgb, vec3(12.)); float l = max(c.r, max(c.g, c.b)); return cut > 0. ? c * smoothstep(cut, cut * 2.2, l) : c; }
      void main(){ gl_FragColor = vec4((g(vec2(-1., -1.)) + g(vec2(1., -1.)) + g(vec2(-1., 1.)) + g(vec2(1., 1.))) * .25, 1.); }`, { t: { value: null }, s: { value: new THREE.Vector2() }, cut: { value: 0 } });
    this.up = pass('uniform sampler2D t; uniform vec2 s; void main(){ vec3 c = vec3(0.); for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) c += texture2D(t, v + vec2(x, y) * s).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16., 1.); }', { t: { value: null }, s: { value: new THREE.Vector2() } });
    this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.last = pass(`uniform sampler2D t, b; uniform float bloom, time, fade, exposure, flood;
      vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
      void main(){ vec2 c = v - .5; vec3 a = texture2D(t, v).rgb + texture2D(b, v).rgb * bloom; a *= exposure * (1. - dot(c, c) * .75);
        a = aces(a * .72); a = mix(vec3(dot(a, vec3(.2126, .7152, .0722))), a, 1.12); a = mix(a * 12.92, 1.055 * pow(max(a, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, a));
        float n = fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453); a += (n - .5) * .016;
        a = mix(vec3(.043, .059, .09), a, fade);
        if (flood > .001) { float r = fract(sin(floor(v.y * 210.) * 12.99) * 43758.5), q = fract(sin(floor(v.y * 37.) * 78.23) * 24634.6); vec3 f = mix(vec3(1., .66, .08), vec3(1., .9, .55), .35 * r + .5 * q * (.5 + .5 * sin(v.x * 3. + q * 20.))); a = mix(a, f, clamp(flood * (1.15 - .3 * r), 0., 1.)); }
        gl_FragColor = vec4(a, 1.); }`, { flood: { value: 0 }, t: { value: null }, b: { value: null }, bloom: { value: 0.55 }, time: { value: 0 }, fade: { value: 1 }, exposure: { value: 1 } });
  }
  size(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.main?.dispose(); this.chain?.forEach((t) => t.dispose());
    const o = { type: THREE.HalfFloatType }; this.main = new THREE.WebGLRenderTarget(w, h, { ...o, samples: this.samples });
    this.chain = [4, 8, 16, 32].map((k) => new THREE.WebGLRenderTarget(Math.max(2, w / k | 0), Math.max(2, h / k | 0), { ...slim(), depthBuffer: false }));
  }
  pass(mat, to) { this.quad.material = mat; gl().setRenderTarget(to); gl().render(this.scene, this.cam); }
  draw(scene, camera, w, h, show) {
    this.size(w, h); const r = gl(), auto = r.shadowMap.autoUpdate, sc = r.getScissorTest(); r.setScissorTest(false);
    r.setRenderTarget(this.main); r.render(scene, camera); r.shadowMap.autoUpdate = false; const clear = r.autoClear;
    let src = this.main;
    this.chain.forEach((t, i) => { this.down.uniforms.t.value = src.texture; this.down.uniforms.s.value.set(0.5 / src.width, 0.5 / src.height).multiplyScalar(i ? 1 : 2); this.down.uniforms.cut.value = i ? 0 : 0.95; this.pass(this.down, t); src = t; });
    r.autoClear = false;
    for (let i = this.chain.length - 1; i > 0; i--) { const s = this.chain[i]; this.up.uniforms.t.value = s.texture; this.up.uniforms.s.value.set(1 / s.width, 1 / s.height); this.pass(this.up, this.chain[i - 1]); }
    r.autoClear = clear; r.setRenderTarget(null); r.setScissorTest(sc); r.shadowMap.autoUpdate = auto;
    Object.assign(this.last.uniforms.t, { value: this.main.texture }); this.last.uniforms.b.value = this.chain[0].texture; this.last.uniforms.time.value = (performance.now() % 1000) / 7;
    show(this.scene, this.cam, () => { this.quad.material = this.last; });
  }
}
