// Everything on the land that is not a block: the road surface, its lamps, the flood masts at the crossings,
// the gates with each place's name, the lab's windows and the hills on the horizon. Built once in land coordinates.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AVENUES, STREETS, FRONT, MAP, PX, PZ, W, EAST, WEST, gate } from './land.js';
import { still } from '../lib/stage.js';
import { noise } from './kit.js';
import { campus } from './campus.js';

import { SUNSET } from './sky.js';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const bar = (a, b, r) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q); return new THREE.BoxGeometry(r, l, r).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };

function road(blocks) {
  const pos = [], way = [], quad = (x0, x1, z0, z1, f) => { for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) { pos.push(x, 0, z); way.push(...f(x, z)); } };
  for (const a of AVENUES) { for (const s of STREETS) quad(a - W, a + W, s - W, s + W, (x, z) => [x - a, z - s, 1]); for (let i = 1; i < STREETS.length; i++) quad(a - W, a + W, STREETS[i - 1] + W, STREETS[i] - W, (x, z) => [x - a, z - STREETS[i - 1], 0]); }
  for (const s of STREETS) for (let i = 1; i < AVENUES.length; i++) quad(AVENUES[i - 1] + W, AVENUES[i] - W, s - W, s + W, (x, z) => [s - z, x - AVENUES[i - 1], 0]);
  for (const id of Object.keys(MAP)) { const [x, z] = gate(id), far = MAP[id][1] * PZ + (id === 'lab' ? -48 : FRONT[id]), [a, b] = id === 'lab' ? [z + W, far] : [far, z - W]; quad(x - W, x + W, a, b, (u, v) => [u - x, id === 'lab' ? v - a : b - v, 2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('way', new THREE.Float32BufferAttribute(way, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const m = new THREE.MeshStandardMaterial({ metalness: 0, envMapIntensity: 0.7 }); blocks.dress(m, true, 'road');
  const o = new THREE.Mesh(g, m); o.position.y = -0.04; o.receiveShadow = true; o.frustumCulled = false; return o;
}

// Cast kerb stones along every edge of the road, laid end to end. Beside the way into a place they are painted.
function kerbs(group, blocks) {
  const at = [], run = (x, z, along, from, to, mark) => { const n = Math.max(1, Math.round((to - from) / 8)), l = (to - from) / n; for (let i = 0; i < n; i++) { const c = from + (i + 0.5) * l; at.push([along ? x : c, along ? c : z, along, l - 0.07, mark && i % 2 === 0]); } }, K = W + 0.24, ids = Object.keys(MAP);
  for (const a of AVENUES) for (let i = 1; i < STREETS.length; i++) for (const s of [-1, 1]) run(a + s * K, 0, 1, STREETS[i - 1] + W, STREETS[i] - W);
  for (const s of STREETS) for (let i = 1; i < AVENUES.length; i++) for (const v of [-1, 1]) {
    const [x0, x1] = [AVENUES[i - 1] + W, AVENUES[i] - W], id = ids.find((q) => { const [gx, gz] = gate(q); return gz === s && gx > x0 && gx < x1 && (q === 'lab' ? 1 : -1) === v; });
    if (id) { const [gx] = gate(id); run(0, s + v * K, 0, x0, gx - W); run(0, s + v * K, 0, gx + W, x1); } else run(0, s + v * K, 0, x0, x1);
  }
  for (const id of ids) { const [x, z] = gate(id), far = MAP[id][1] * PZ + (id === 'lab' ? -48 : FRONT[id]), [a, b] = id === 'lab' ? [z + W, far] : [far, z - W]; for (const s of [-1, 1]) run(x + s * K, 0, 1, a, b, true); }
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.6 }); blocks.dress(m, true, 'prop'); const o = new THREE.InstancedMesh(box(0.46, 0.62, 1, 0, 0), m, at.length), c = new THREE.Color();
  at.forEach(([x, z, along, l, mark], i) => { M.compose(new THREE.Vector3(x, 0, z), Q.setFromAxisAngle(UP, along ? 0 : Math.PI / 2), new THREE.Vector3(1, 1, l)); o.setMatrixAt(i, M); o.setColorAt(i, c.set(mark ? '#d9a91c' : '#8b929c')); }); o.receiveShadow = true; o.frustumCulled = false; group.add(o);
}

// The fence round the whole ground: steel posts and welded mesh, just outside the ring road.
function fence(group, steel) {
  const [x0, x1, z0, z1] = [WEST - W - 5, EAST + W + 5, STREETS[0] - W - 5, STREETS[3] + W + 5], posts = [], H = 5.4;
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = 128; g.strokeStyle = '#fff'; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16, 128); g.stroke(); } g.lineWidth = 4; for (let i = 0; i < 2; i++) { g.beginPath(); g.moveTo(0, i * 64 + 32); g.lineTo(128, i * 64 + 32); g.stroke(); }
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8; const net = new THREE.MeshBasicMaterial({ color: '#6b7a92', alphaMap: map, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) {
    const l = Math.hypot(bx - ax, bz - az), n = Math.round(l / 8); for (let i = 0; i < n; i++) posts.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
    const p = new THREE.PlaneGeometry(l, H - 0.4), uv = p.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, (uv.getX(k) * l) / 2, (uv.getY(k) * H) / 2); const o = new THREE.Mesh(p, net); o.position.set((ax + bx) / 2, H / 2, (az + bz) / 2); o.rotation.y = ax === bx ? Math.PI / 2 : 0; group.add(o);
  }
  const o = new THREE.InstancedMesh(mergeGeometries([box(0.22, H, 0.22, 0, H / 2), box(0.8, 0.3, 0.8, 0, 0.1)]), steel, posts.length); posts.forEach(([x, z], i) => o.setMatrixAt(i, M.makeTranslation(x, 0, z))); o.frustumCulled = false; o.castShadow = true; group.add(o);
}

function lamps(group, steel) {
  const at = [], put = (x, z, yaw) => at.push([x, z, yaw]);
  for (const a of AVENUES) for (let z = STREETS[0] + 10, m = Math.floor((z - 9) / 20); z < STREETS[3]; z += 20, m++) { const s = ((m % 2) + 2) % 2 < 1 ? 1 : -1; put(a + s * (W + 3.2), z, s > 0 ? Math.PI : 0); }
  for (const s of STREETS) for (let x = WEST + 11, k = Math.floor(x / 22); x < EAST; x += 22, k++) { const v = ((k % 2) + 2) % 2 < 1 ? 1 : -1; put(x, s + v * (W + 3.2), v > 0 ? Math.PI / 2 : -Math.PI / 2); }
  const post = mergeGeometries([box(0.55, 0.5, 0.55, 0, 0.25), box(0.2, 7.4, 0.2, 0, 3.7), bar([0, 7.3, 0], [2.7, 7.6, 0], 0.16), box(1.5, 0.14, 0.5, 2.6, 7.62)]), glow = box(1.3, 0.05, 0.36, 2.6, 7.52);
  const p = new THREE.InstancedMesh(post, steel, at.length), l = new THREE.InstancedMesh(glow, new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.6, 3.9) }), at.length);
  at.forEach(([x, z, yaw], i) => { M.compose(new THREE.Vector3(x, 0, z), Q.setFromAxisAngle(UP, yaw), ONE); p.setMatrixAt(i, M); l.setMatrixAt(i, M); }); p.castShadow = true; p.frustumCulled = l.frustumCulled = false; group.add(p, l);
  // One lamp can flare up for a moment. Its light on the ground is the ball's own.
  const c = new THREE.Color(1, 1, 1), hot = new Map(); at.forEach((_, i) => l.setColorAt(i, c));
  return { at, flare: (i) => hot.set(i, 1), update: (dt) => { if (!hot.size) return false; for (const [i, k] of hot) { const n = k - dt * 0.8; if (n <= 0) hot.delete(i); else hot.set(i, n); const v = Math.max(0, n) ** 2; l.setColorAt(i, c.setRGB(1 + v * 5, 1 + v * 3.4, 1 + v * 0.6)); } l.instanceColor.needsUpdate = true; return true; } };
}

// A lattice mast with a head of six floodlights, one at every crossing: they show the way from far off.
function masts(group, steel) {
  const parts = [], H = 30, r = (y) => 1.5 - (y / H) * 0.85; for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) parts.push(bar([i * r(0), 0, k * r(0)], [i * r(H), H, k * r(H)], 0.2));
  for (let y = 0, n = 0; y < H; y += 3, n++) for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { const [p, q] = n % 2 ? [a, b] : [b, a]; parts.push(bar([p[0] * r(y), y, p[1] * r(y)], [q[0] * r(y + 3), y + 3, q[1] * r(y + 3)], 0.09)); }
  parts.push(box(3.4, 1, 3.4, 0, 0.2), box(4.4, 0.16, 2.6, 0, H), box(4.4, 0.1, 0.1, 0, H + 1.1, 1.3), box(4.4, 0.1, 0.1, 0, H + 1.1, -1.3)); const heads = []; for (const x of [-1.5, 0, 1.5]) for (const y of [0.6, 1.7]) { parts.push(box(1.2, 0.9, 0.4, x, H + y, 0)); heads.push(box(1, 0.7, 0.06, x, H + y, 0.24)); }
  const at = AVENUES.flatMap((a, i) => STREETS.map((s, j) => [a + (i < 2 ? 1 : -1) * (W + 7), s + (j < 2 ? 1 : -1) * (W + 7), i < 2 ? (j < 2 ? -0.75 * Math.PI : -0.25 * Math.PI) : j < 2 ? 0.75 * Math.PI : 0.25 * Math.PI]));
  const m = new THREE.InstancedMesh(mergeGeometries(parts), steel, at.length), l = new THREE.InstancedMesh(mergeGeometries(heads), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.2, 5.6) }), at.length);
  at.forEach(([x, z, yaw], i) => { M.compose(new THREE.Vector3(x, 0, z), Q.setFromAxisAngle(UP, yaw), ONE); m.setMatrixAt(i, M); l.setMatrixAt(i, M); }); m.castShadow = true; m.frustumCulled = l.frustumCulled = false; group.add(m, l);
}

// A portal over the way into every place, with its number and name.
function gates(group, steel, names) {
  const L = 9.2, H = 10.5, parts = [box(1.7, 0.6, 1.7, -L, 0.3), box(1.7, 0.6, 1.7, L, 0.3)]; for (const s of [-1, 1]) for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) parts.push(box(0.2, H, 0.2, s * L + a, H / 2, b));
  for (const s of [-1, 1]) for (let y = 0.6, n = 0; y < H - 2; y += 1.6, n++) for (const z of [-0.5, 0.5]) parts.push(bar([s * L + (n % 2 ? 0.5 : -0.5), y, z], [s * L + (n % 2 ? -0.5 : 0.5), y + 1.6, z], 0.09)); parts.push(box(2 * L + 1.4, 0.24, 1.3, 0, H), box(2 * L + 1.4, 0.24, 1.3, 0, H - 2.9), box(2 * L - 1, 2.6, 0.4, 0, H - 1.45));
  const ids = Object.keys(MAP), frame = new THREE.InstancedMesh(mergeGeometries(parts), steel, ids.length), out = {};
  const c = document.createElement('canvas'), x = c.getContext('2d'), RW = 1024, RH = 128; c.width = RW; c.height = RH * (ids.length + 1); x.textBaseline = 'middle';
  ids.forEach((id, i) => { const y = RH * (i + 0.5); x.fillStyle = '#0a0e15'; x.fillRect(0, RH * i, RW, RH); x.fillStyle = '#ffd43b'; x.fillRect(0, RH * i, 14, RH); x.font = '700 76px -apple-system, "Segoe UI", Inter, Helvetica, sans-serif'; x.fillText(String(i + 1).padStart(2, '0'), 48, y + 5); x.fillStyle = '#e6edf3'; x.font = '650 72px -apple-system, "Segoe UI", Inter, Helvetica, sans-serif'; x.fillText(names[id], 182, y + 5); });
  { const y = RH * ids.length; x.fillStyle = '#0a0e15'; x.fillRect(0, y, RW, RH); x.fillStyle = '#ffd43b'; x.fillRect(0, y, 14, RH); x.fillStyle = '#e6edf3'; x.fillText('Eight places to find', 48, y + RH / 2 + 5); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const lit = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.25, 1.25, 1.25) });
  ids.forEach((id, i) => {
    const [gx, gz] = gate(id), lab = id === 'lab', z = gz + (lab ? W + 6 : -W - 5); frame.setMatrixAt(i, M.makeTranslation(gx, 0, z));
    // One side faces the street and one side faces the place. Leaving the lab, the back says what is out there.
    const s = new THREE.Group(); s.position.set(gx, H - 1.45, z); group.add(s);
    for (const [back, row] of [[0, i], [1, lab ? ids.length : i]]) { const g = new THREE.PlaneGeometry(2 * L - 1.4, 2.2), uv = g.attributes.uv; for (let k = 0; k < 4; k++) uv.setY(k, (ids.length - row + uv.getY(k)) / (ids.length + 1)); const p = new THREE.Mesh(g, lit), turn = lab ? !back : !!back; p.position.z = turn ? -0.22 : 0.22; p.rotation.y = turn ? Math.PI : 0; s.add(p); } out[id] = { sign: s, i, at: [gx, z] };
  });
  frame.castShadow = frame.receiveShadow = true; frame.frustumCulled = false; group.add(frame); return { frame, out };
}

// The lab from outside: rows of lit windows, and the big door it was driven out of.
function windows(group, blocks) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 512; c.height = 64; x.fillStyle = '#05070b'; x.fillRect(0, 0, 512, 64); for (let i = 0; i < 16; i++) { const k = 0.35 + 0.65 * Math.abs(Math.sin(i * 7.3)); x.fillStyle = `rgba(255,${206 + i % 3 * 8},${150 + i % 4 * 14},${k})`; x.fillRect(i * 32 + 3, 8, 26, 48); x.fillStyle = 'rgba(5,7,11,.8)'; x.fillRect(i * 32 + 15, 8, 2, 48); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const m = blocks.glint(new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.5) }));
  const strip = (w, px, y, pz, yaw) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.2), m); o.position.set(px, y, pz); o.rotation.y = yaw; group.add(o); };
  strip(54, -39.26, 11, -20, -Math.PI / 2); strip(54, 39.26, 11, -20, Math.PI / 2); strip(20, -21, 10.5, -48.15, Math.PI); strip(20, 21, 10.5, -48.15, Math.PI);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(12, 8.6).translate(0, 4.3, 0), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; void main(){ float r = abs(fract(v.y * 9.) - .5), e = max(abs(v.x - .5) * 2., v.y); vec3 c = vec3(1., .7, .28) * (.3 + .35 * smoothstep(.5, .2, r)) * (1. - .5 * v.y); gl_FragColor = vec4(c + vec3(1., .72, .1) * smoothstep(.96, .985, e) * 1.6, 1.); }' })); door.position.set(0, 0, -48.2); door.rotation.y = Math.PI; group.add(door);
}

// Hills all round, one ridge behind the other, each paler than the one before it. They follow the visitor's plot, never the visitor.
function hills(scene, sky) {
  const wide = { value: new THREE.Vector4(0, 0, 1, 0) };                     // seen from high up they stand round the land: its middle, how much larger, how far this has gone
  const make = (r, base, high, seed, k, rough) => {
    const pos = [], N = 420, h = (i) => { const a = (i / N) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); return base + high * (noise(x * 2.6 + seed, z * 2.6 + seed) ** 1.3 * 0.75 + noise(x * 8 + seed, z * 8) * 0.2 + noise(x * 27, z * 27 + seed) * 0.05 * rough); };
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, [x0, z0, x1, z1] = [Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r, Math.sin(b) * r]; pos.push(x0, -4, z0, x1, h(i + 1), z1, x1, -4, z1, x0, -4, z0, x0, h(i), z0, x1, h(i + 1), z1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { low: sky.low, dusk: sky.dusk, k: { value: k }, wide }, vertexShader: 'varying vec3 q; uniform vec4 wide; void main(){ q = position; gl_Position = projectionMatrix * viewMatrix * vec4(position * vec3(wide.z, 1. + (wide.z - 1.) * .8, wide.z) + vec3(mix(cameraPosition.xz, wide.xy, wide.w), 0.).xzy, 1.); }', fragmentShader: `varying vec3 q; uniform vec3 low; uniform float k, dusk; ${SUNSET}
      void main(){ vec3 d = normalize(vec3(q.x, 0., q.z)); vec3 haze = low * .9 + sunset(d, .06) * dusk * .32; gl_FragColor = vec4(mix(haze, low * .42, k * smoothstep(-6., 26., q.y)), 1.); }` })); m.frustumCulled = false; m.renderOrder = -9; return m;
  };
  const g = new THREE.Group(); g.add(make(296, 20, 62, 3, 0.55, 1), make(282, 11, 40, 9, 0.8, 1.6), make(268, 4, 20, 21, 1, 2)); g.children.forEach((o, i) => { o.renderOrder = -9 + i * 0.1; o.material.depthWrite = false; }); g.userData.wide = wide.value; scene.add(g); return g;
}

export function roadwork(scene, blocks, names, sky, small) {
  const group = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#66707e', roughness: 0.55, metalness: 0.45 }); blocks.dress(steel, true, 'prop'); scene.add(group);
  const far_ = new THREE.MeshStandardMaterial({ color: '#0f141c', roughness: 0.95 });
  // Flat ground beyond the blocks. It leaves out the part where the blocks are, because some of them reach lower.
  far_.onBeforeCompile = (s) => { s.uniforms.area = blocks.u.area; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = (modelMatrix * vec4(position, 1.)).xz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 at; uniform vec2 area;').replace('void main() {', 'void main() { if (abs(at.x - area.x) < 87. && abs(at.y - area.y) < 79.) discard;'); };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), far_); ground.position.y = -0.55; scene.add(ground);
  group.add(road(blocks)); kerbs(group, blocks); fence(group, steel); const lights = lamps(group, steel); masts(group, steel); const { frame, out } = gates(group, steel, names); windows(group, blocks); const far = hills(scene, sky), extra = campus(group, blocks, { small });
  return {
    group, far, lamps: lights, plain: ground, ...extra,
    // The land's zero point moved.
    settle(gx, gz) { group.position.set(-gx, 0, -gz); blocks.u.zero.value.set(gx, gz); },
    // Inside a place its own gate would only be in the way of the view, so it sinks into the ground, and rises again later.
    open(id) { for (const [q, o] of Object.entries(out)) o.goal = q === id ? 1 : 0; if (still) this.gates(9); },
    gates(dt) {
      let busy = false; for (const o of Object.values(out)) { o.k ??= 0; o.goal ??= 0; if (o.k === o.goal) continue; busy = true; o.k += Math.sign(o.goal - o.k) * Math.min(Math.abs(o.goal - o.k), dt / 0.9); const y = -12.5 * o.k * o.k * (3 - 2 * o.k); o.sign.position.y = 10.5 - 1.45 + y; o.sign.visible = o.k < 1; frame.setMatrixAt(o.i, M.makeTranslation(o.at[0], y, o.at[1])); frame.instanceMatrix.needsUpdate = true; }
      return busy;
    },
  };
}
