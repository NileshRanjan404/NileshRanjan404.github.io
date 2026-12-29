// The research campus: halls and masts beyond the fence, work yards beside the roads, dry grass on the verges and the
// traffic cones. Everything here is scenery for the simulation. Yards are solid: the robot's LiDAR sees them and it cannot
// drive through them. The cones are lower than the laser, as in real life, so the robot never sees one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AVENUES, STREETS, EAST, WEST, TOP, BOTTOM, W, YARDS, MAP, PX, PZ, ground, nearest } from './land.js';
import { noise, step } from './kit.js';

const UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
const random = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const INK = { steel: '#5c6776', dark: '#242b36', char: '#39424f', pale: '#8c95a1', yellow: '#c99a16', blue: '#2f4668', rust: '#6d4a35', wood: '#7d6243', concrete: '#6d727a', roof: '#2c3441' };

// Collects simple solids of one colour each into a single mesh, and lit surfaces into a second one.
class Kit {
  constructor() { this.parts = []; this.lit = []; this.m = new THREE.Matrix4(); }
  at(x, y, z, turn = 0) { this.m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(1, 1, 1)); return this; }
  put(g, colour, list = this.parts, k = 1) {
    if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); C.set(colour).multiplyScalar(k); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([C.r, C.g, C.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); list.push(g.applyMatrix4(this.m)); return this;
  }
  box(w, h, d, x, y, z, c) { return this.put(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c); }
  glow(w, h, d, x, y, z, c, k = 2) { return this.put(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), c, this.lit, k); }
  tube(r, h, x, y, z, c, n = 20, r2 = r) { return this.put(new THREE.CylinderGeometry(r2, r, h, n).translate(x, y + h / 2, z), c); }
  beam(a, b, r, c) { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), l = p.distanceTo(q); return this.put(new THREE.BoxGeometry(r, l, r).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), c); }
  mesh(group, steel, light) { if (this.parts.length) { const o = new THREE.Mesh(mergeGeometries(this.parts), steel); o.castShadow = o.receiveShadow = true; group.add(o); } if (this.lit.length) group.add(new THREE.Mesh(mergeGeometries(this.lit), light)); }
}

// ---- buildings. Each one is drawn with its front towards +z.
const B = {
  hangar(k, w, d, h) {
    const n = 18, pos = [], at = (i) => { const a = (i / n) * Math.PI; return [-Math.cos(a) * w / 2, h * 0.35 + Math.sin(a) * h * 0.65]; };
    for (let i = 0; i < n; i++) { const [x0, y0] = at(i), [x1, y1] = at(i + 1); pos.push(x0, y0, d / 2, x1, y1, d / 2, x1, y1, -d / 2, x0, y0, d / 2, x1, y1, -d / 2, x0, y0, -d / 2); for (const z of [d / 2, -d / 2]) { const t = [0, h * 0.35, z, x1, y1, z, x0, y0, z]; pos.push(...(z > 0 ? t : [t[0], t[1], z, t[6], t[7], z, t[3], t[4], z])); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); k.put(g, INK.char); k.box(w, h * 0.35, d, 0, 0, 0, INK.steel);
    for (let i = 0; i <= 8; i++) { const z = -d / 2 + (i / 8) * d; for (let q = 0; q < n; q += 1) { const a = at(q), b = at(q + 1); k.beam([a[0] * 1.01, a[1] * 1.01, z], [b[0] * 1.01, b[1] * 1.01, z], 0.35, INK.dark); } }
    const dw = w * 0.56, dh = h * 0.6; k.box(dw + 1.4, dh + 0.8, 0.5, 0, 0, d / 2, INK.yellow); for (let i = 0; i < 6; i++) k.box(dw / 6 - 0.16, dh, 0.5, -dw / 2 + (i + 0.5) * dw / 6, 0, d / 2 + 0.2, i === 2 || i === 3 ? INK.dark : INK.steel);
    k.glow(dw / 3 - 0.4, dh - 0.4, 0.1, 0, 0.1, d / 2 + 0.48, '#ffb866', 0.9); for (const s of [-1, 1]) k.glow(1.6, 0.3, 0.5, s * w * 0.38, h * 0.36, d / 2 + 0.4, '#fff0d8', 3);
  },
  shed(k, w, d, h) {
    const n = Math.max(3, Math.round(w / 11)), b = w / n; k.box(w, h, d, 0, 0, 0, INK.char); k.box(w + 0.6, 0.9, d + 0.6, 0, 0, 0, INK.concrete);
    for (let i = 0; i < n; i++) { const x = -w / 2 + i * b, s = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(b, 0), new THREE.Vector2(b * 0.12, 4)]); k.put(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(x, h, -d / 2), INK.roof); k.glow(0.16, 2.6, d * 0.9, x + b * 0.03, h + 0.6, 0, '#ffd9a0', 1.1); }
    for (let i = 0; i < n * 2; i++) { const x = -w / 2 + (i + 0.5) * (b / 2); k.box(0.4, h, 0.5, x + b / 4, 0, d / 2 + 0.1, INK.dark); if (i % 5 !== 2) k.glow(b / 2 - 1.6, 1.3, 0.1, x, h - 2.6, d / 2 + 0.06, i % 3 ? '#ffd9a0' : '#cfe2ff', i % 4 ? 1.1 : 0.45); else { k.box(b / 2 - 1, h - 2, 0.3, x, 0, d / 2 + 0.1, INK.yellow); } }
  },
  office(k, w, d, h) {
    k.box(w, h, d, 0, 0, 0, INK.dark); k.box(w * 0.5, 3, d * 0.5, w * 0.1, h, 0, INK.steel); const floors = Math.floor(h / 3.4), r = random(Math.round(w * 13 + h)); for (let f = 0; f < floors; f++) { k.box(w + 0.7, 0.5, d + 0.7, 0, f * 3.4 + 3.1, 0, INK.steel); const n = Math.floor(w / 2.4); for (let i = 0; i < n; i++) { const v = r(); if (v < 0.62) k.glow(1.8, 2, 0.1, -w / 2 + (i + 0.5) * (w / n), f * 3.4 + 0.9, d / 2 + 0.03, v < 0.4 ? '#ffd49a' : '#cfe0ff', 0.5 + v * 1.5); } }
    k.beam([w * 0.25, h + 3, 0], [w * 0.25, h + 11, 0], 0.25, INK.pale); k.glow(0.5, 0.5, 0.5, w * 0.25, h + 11, 0, '#ff3a22', 4);
  },
  tanks(k, n, r, h) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * (r * 2.5); k.tube(r, h, x, 0, 0, INK.pale, 28); k.put(new THREE.SphereGeometry(r, 28, 8, 0, 7, 0, Math.PI / 2).scale(1, 0.35, 1).translate(x, h, 0), INK.steel); for (const y of [0.3, 0.65]) k.tube(r * 1.03, 0.4, x, h * y, 0, INK.steel, 28); k.box(0.6, h, 0.3, x + r * 0.3, 0, r, INK.dark); if (i) k.beam([x - r * 2.5, h * 0.2, r * 0.4], [x, h * 0.2, r * 0.4], 0.5, INK.yellow); } },
  dish(k, r) { k.box(6, 4, 6, 0, 0, 0, INK.concrete); k.tube(1.6, 7, 0, 4, 0, INK.steel, 16, 1.1); const g = new THREE.SphereGeometry(r * 1.25, 32, 10, 0, Math.PI * 2, 0, 0.92).scale(1, -1, 1); g.index && (g.index.array.reverse()); g.computeVertexNormals(); const a = g.clone(); a.index.array.reverse(); a.computeVertexNormals(); for (const q of [g, a]) k.put(q.translate(0, r * 1.25, 0).rotateX(0.75).translate(0, 11, 0), INK.pale); k.beam([0, 11.5, 0], [0, 11 + r * 0.75, r * 0.7], 0.25, INK.dark); k.glow(0.5, 0.5, 0.5, 0, 11 + r * 0.75, r * 0.7, '#ff3a22', 4); },
  crane(k, w, h) { for (const s of [-1, 1]) for (const z of [-4, 4]) { k.beam([s * w / 2, 0, z], [s * w / 2, h, z * 0.4], 0.8, INK.yellow); k.box(2, 1, 2.4, s * w / 2, 0, z, INK.dark); } for (const z of [-1.4, 1.4]) { k.box(w + 14, 1.1, 0.5, 3, h, z, INK.yellow); k.box(w + 14, 0.4, 0.4, 3, h + 3, z, INK.yellow); for (let x = -w / 2 - 3; x < w / 2 + 8; x += 3) { k.beam([x, h + 1, z], [x + 1.5, h + 3, z], 0.2, INK.yellow); k.beam([x + 1.5, h + 3, z], [x + 3, h + 1, z], 0.2, INK.yellow); } } k.box(4, 2, 4, w * 0.18, h - 2, 0, INK.dark); k.beam([w * 0.18, h - 2, 0], [w * 0.18, h * 0.42, 0], 0.16, INK.pale); k.box(1.4, 1.2, 1.4, w * 0.18, h * 0.42 - 1, 0, INK.yellow); k.glow(0.6, 0.6, 0.6, -w / 2 - 4, h + 3.4, 0, '#ff3a22', 4); },
  tower(k, h) { const r = (y) => 3 - (y / h) * 2.1; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam([i * r(0), 0, j * r(0)], [i * r(h), h, j * r(h)], 0.45, INK.steel); for (let y = 0, n = 0; y < h - 4; y += 5, n++) for (const [a, b] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]]) { const [p, q] = n % 2 ? [a, b] : [b, a]; k.beam([p[0] * r(y), y, p[1] * r(y)], [q[0] * r(y + 5), y + 5, q[1] * r(y + 5)], 0.2, n % 4 < 2 ? INK.rust : INK.pale); } for (const y of [h * 0.72, h * 0.86]) k.tube(2.4, 0.4, 0, y, 0, INK.dark, 12); for (const y of [h * 0.5, h]) k.glow(0.7, 0.7, 0.7, 0, y, 0, '#ff3a22', 4); },
};
// What stands where: [type, x, z, quarter turns, sizes]. North is the view straight out of the lab.
const N0 = TOP - W - 5, S0 = BOTTOM + W + 5, W0 = WEST - W - 5, E0 = EAST + W + 5;
const SITES = [
  ['hangar', -52, N0 - 44, 0, 66, 40, 30], ['office', 40, N0 - 34, 0, 34, 16, 31], ['tower', 6, N0 - 70, 0, 74], ['shed', 118, N0 - 34, 0, 78, 30, 12], ['crane', -140, N0 - 30, 0, 46, 32], ['tanks', -206, N0 - 28, 0, 3, 8, 17], ['dish', 214, N0 - 36, 0, 13],
  ['shed', W0 - 32, -90, 1, 86, 30, 13], ['hangar', W0 - 40, -214, 1, 60, 40, 27], ['tower', W0 - 74, -150, 1, 66], ['office', W0 - 28, -322, 1, 40, 16, 24], ['dish', W0 - 34, -392, 1, 12], ['tanks', W0 - 26, 6, 1, 3, 7, 14],
  ['hangar', E0 + 42, -60, 3, 70, 42, 30], ['office', E0 + 30, -156, 3, 44, 18, 28], ['crane', E0 + 34, -236, 3, 50, 34], ['shed', E0 + 32, -334, 3, 90, 32, 12], ['tower', E0 + 80, -276, 3, 78], ['tanks', E0 + 26, -410, 3, 3, 7, 15],
  ['shed', -120, S0 + 30, 2, 80, 30, 12], ['office', 0, S0 + 30, 2, 46, 18, 21], ['hangar', 108, S0 + 40, 2, 62, 40, 28], ['tower', -30, S0 + 76, 2, 70], ['tanks', 210, S0 + 26, 2, 3, 7, 15], ['dish', -214, S0 + 34, 2, 12],
];

// Height of a building beyond the fence, or 0: a rough outline, which is all a camera needs to stay out of it.
const HULLS = SITES.map(([type, x, z, turn, ...q]) => { const [w, d, h] = { hangar: q, shed: [q[0], q[1], q[2] + 4], office: [q[0], q[1], q[2] + 4], tanks: [q[0] * q[1] * 2.5, q[1] * 2.2, q[2] + 3], dish: [q[0] * 2, q[0] * 2, q[0] * 2 + 8], crane: [q[0] + 16, 10, q[1] + 4], tower: [6, 6, q[0]] }[type]; return turn % 2 ? [x, z, d / 2 + 2, w / 2 + 2, h] : [x, z, w / 2 + 2, d / 2 + 2, h]; });
export function siteAt(x, z) { let h = 0; for (const o of HULLS) if (Math.abs(x - o[0]) < o[2] && Math.abs(z - o[1]) < o[3]) h = Math.max(h, o[4]); return h; }

// ---- yards: what lies in each one. Every solid also goes on a list that the robot's laser and bumper use.
export const solids = [];
function container(k, x, z, turn, c, y = 0) {
  k.at(x, y, z, turn); k.box(12, 4.7, 4.8, 0, 0.25, 0, c); for (const s of [-1, 1]) for (let i = 0; i < 17; i++) k.box(0.34, 4.1, 0.16, -5.44 + i * 0.68, 0.55, s * 2.44, c); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(0.4, 5, 0.4, i * 5.85, 0.1, j * 2.3, INK.dark); for (const v of [0.1, 4.75]) for (const s of [-1, 1]) k.box(12, 0.3, 0.3, 0, v, s * 2.36, INK.dark);
  for (const v of [-1.5, -0.6, 0.6, 1.5]) k.box(0.12, 4.2, 0.12, 6.08, 0.5, v, INK.pale); k.box(0.1, 4.3, 0.1, 6.04, 0.4, 0, INK.dark);
}
const THING = {
  container: (k, x, z, t, c) => { container(k, x, z, t, INK[c]); return [12, 4.8, 5]; },
  stack: (k, x, z, t, c) => { container(k, x, z, t, INK[c]); container(k, x + 0.4, z, t, INK.char, 5); return [12, 4.8, 10]; },
  cabin: (k, x, z, t) => { k.at(x, 0, z, t); k.box(11, 5, 5, 0, 0.5, 0, INK.pale); k.box(11.5, 0.35, 5.6, 0, 5.5, 0, INK.dark); for (const s of [-4.6, 0, 4.6]) k.box(0.7, 0.5, 4.6, s, 0, 0, INK.concrete); k.box(1.9, 3.9, 0.12, -3.5, 0.6, 2.52, INK.dark); k.box(2.2, 0.3, 1.4, -3.5, 0.25, 3.1, INK.steel); for (const v of [0.2, 3.3]) { k.box(2.5, 1.9, 0.12, v, 2.4, 2.5, INK.dark); k.glow(2.2, 1.6, 0.1, v, 2.55, 2.56, '#ffd49a', 1.7); k.box(0.1, 1.7, 0.1, v, 2.5, 2.62, INK.dark); } k.glow(0.7, 0.18, 0.3, -3.5, 4.85, 2.7, '#fff0d8', 3.4); k.box(1.6, 1.2, 0.9, 5.2, 5.85, -1, INK.steel); return [11, 5, 6]; },
  drum: (k, x, z, t) => { k.at(x, 0, z, t); const g = (r, w, o, c) => k.put(new THREE.CylinderGeometry(r, r, w, 26).rotateX(Math.PI / 2).translate(0, 2, o), c); g(2, 0.28, 1.05, INK.wood); g(2, 0.28, -1.05, INK.wood); g(1.35, 2, 0, INK.dark); g(0.35, 2.7, 0, INK.steel); return [4, 2.6, 4]; },
  pallets: (k, x, z, t) => { k.at(x, 0, z, t); const r = random(Math.round(Math.abs(x) * 7 + Math.abs(z)) + 1); for (let i = 0; i < 5; i++) { const o = (r() - 0.5) * 0.3; for (const s of [-1.3, 0, 1.3]) k.box(3.4, 0.3, 0.28, o, i * 0.52, s, INK.wood); for (let q = 0; q < 6; q++) k.box(0.42, 0.1, 3, o - 1.45 + q * 0.58, i * 0.52 + 0.32, 0, INK.wood); } return [3.6, 3.2, 2.6]; },
  crates: (k, x, z, t) => { k.at(x, 0, z, t); for (const [a, y, b, s] of [[-1.4, 0, 0, 2.6], [1.5, 0, 0.3, 2.4], [-0.2, 2.6, 0, 2.2]]) { k.box(s, s, s, a, y, b, INK.wood); for (const v of [-1, 1]) for (const [e, f] of [[v, 1], [v, -1]]) k.box(0.22, s + 0.04, 0.22, a + e * s / 2, y, b + f * s / 2, INK.rust); k.box(s + 0.1, 0.22, s + 0.1, a, y + s * 0.45, b, INK.rust); } return [5.6, 3, 4.6]; },
  generator: (k, x, z, t) => { k.at(x, 0, z, t); k.box(6, 3.2, 3, 0, 0.5, 0, INK.yellow); k.box(6.3, 0.4, 3.3, 0, 0.1, 0, INK.dark); k.box(6.1, 0.2, 3.1, 0, 3.7, 0, INK.dark); for (let i = 0; i < 8; i++) k.box(0.16, 1.8, 0.1, -2.4 + i * 0.36, 1.3, 1.53, INK.dark); k.tube(0.22, 1.6, 2.2, 3.7, 0.6, INK.steel, 12); k.box(1.2, 1, 0.1, 1.7, 1.9, 1.52, INK.dark); k.glow(0.3, 0.14, 0.1, 1.5, 2.5, 1.6, '#55ff88', 3); return [6.3, 3.3, 4]; },
  tower: (k, x, z, t) => { k.at(x, 0, z, t); k.box(3, 1.4, 2, 0, 0.6, 0, INK.yellow); k.box(0.3, 8.6, 0.3, 0, 2, 0, INK.pale); for (const s of [-1, 1]) { k.put(new THREE.CylinderGeometry(0.6, 0.6, 0.35, 16).rotateX(Math.PI / 2).translate(s * 0.9, 0.6, 1.1), INK.dark); k.beam([s * 2.4, 0.1, 0], [s * 0.8, 1, 0], 0.2, INK.steel); } k.box(3.6, 0.2, 0.2, 0, 10.4, 0, INK.dark); for (const s of [-1.3, -0.45, 0.45, 1.3]) { k.box(0.75, 0.75, 0.4, s, 10, 0.2, INK.dark); k.glow(0.62, 0.62, 0.05, s, 10.06, 0.42, '#eaf2ff', 5); } return [3, 2, 3]; },
  barrier: (k, x, z, t) => { k.at(x, 0, z, t); const s = new THREE.Shape([[-0.9, 0], [0.9, 0], [0.9, 0.35], [0.4, 0.9], [0.28, 2.2], [-0.28, 2.2], [-0.4, 0.9], [-0.9, 0.35]].map((p) => new THREE.Vector2(...p))); for (const o of [-3.05, 0.05]) { k.put(new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false }).rotateY(Math.PI / 2).translate(o, 0, 0), INK.concrete); k.box(1, 0.5, 0.64, o + 1.5, 1.3, 0, INK.yellow); } return [6.2, 1.8, 2.2]; },
  pipes: (k, x, z, t) => { k.at(x, 0, z, t); for (const [y, n] of [[0.75, 4], [1.95, 3], [3.15, 2]]) for (let i = 0; i < n; i++) k.put(new THREE.CylinderGeometry(0.66, 0.66, 11, 16, 1, true).rotateZ(Math.PI / 2).translate(0, y, (i - (n - 1) / 2) * 1.36), INK.steel); for (const s of [-3.6, 3.6]) k.box(0.4, 0.2, 6, s, 0, 0, INK.wood); for (const s of [-3.6, 3.6]) for (const v of [-2.9, 2.9]) k.box(0.3, 3, 0.3, s, 0, v, INK.yellow); return [11, 6, 3.8]; },
};

// The lab's own street side: ribs, a canopy with lights over the door, pipes, and the plant on its roof.
function labFront(k) {
  const z = -48; k.at(0, 0, 0);
  for (const s of [-1, 1]) { for (let x = 11; x <= 33; x += 5.5) k.box(0.7, 15.2, 0.8, s * x, 0, z - 0.3, INK.char); k.box(1, 9.6, 1.2, s * 6.7, 0, z - 0.5, INK.yellow); k.box(24, 1.1, 0.6, s * 22, 0, z - 0.25, INK.concrete); k.box(24, 0.35, 0.5, s * 22, 8.3, z - 0.3, INK.steel); k.tube(0.28, 14.6, s * 32.2, 0, z - 0.9, INK.steel, 12); k.tube(0.28, 14.6, s * 31.4, 0, z - 0.9, INK.steel, 12); for (const x of [13.7, 24.7]) { k.box(1.6, 0.35, 1.5, s * x, 7.2, z - 0.9, INK.dark); k.glow(1.3, 0.1, 0.9, s * x, 7.1, z - 0.95, '#ffe2b8', 3); } }
  // the long sides: a plinth, steel panels between ribs, a gutter and downpipes. Solid for the robot as well.
  for (const s of [-1, 1]) {
    const x = s * 36.6; k.box(5, 15, 56, x, 0, -20, INK.char); k.box(5.5, 1.5, 56.4, x, 0, -20, INK.concrete); k.box(5.6, 0.7, 56.6, x, 14.7, -20, INK.steel); k.box(0.24, 0.3, 56, s * 39.2, 8.2, -20, INK.steel);
    for (let i = 0; i <= 10; i++) k.box(0.5, 13.2, 0.55, s * 39.2, 1.5, -48 + i * 5.6, INK.steel); for (let i = 0; i < 40; i++) k.box(0.1, 13.2, 0.16, s * 39.13, 1.5, -47.3 + i * 1.4, INK.dark); for (const q of [-45, -20, 5]) k.tube(0.26, 14.4, s * 39.6, 0, q + 1.4, INK.steel, 12);
    for (const q of [-36.8, -3.2]) { k.box(0.5, 6.4, 5, s * 39.2, 1, q, INK.dark); k.box(0.7, 0.4, 5.6, s * 39.3, 7.3, q, INK.yellow); k.box(2.2, 0.8, 5.4, s * 40.2, 0, q, INK.concrete); k.glow(0.7, 0.16, 1.6, s * 39.7, 7, q, '#ffe2b8', 3); }
    solids.push({ x, z: -20, c: 1, s: 0, w: 2.6, d: 28.2, h: 15, r: 28.4 });
  }
  k.box(17, 0.5, 5, 0, 9.7, z - 2.4, INK.dark); k.box(17.2, 0.3, 0.3, 0, 10.1, z - 4.9, INK.yellow); for (const x of [-5, 0, 5]) k.glow(2.6, 0.1, 0.5, x, 9.6, z - 3, '#fff0d8', 3); for (const s of [-1, 1]) k.beam([s * 7.6, 10.2, z - 4.6], [s * 7.6, 14, z], 0.22, INK.steel);
  k.box(68.6, 0.7, 0.8, 0, 14.9, z - 0.1, INK.steel); for (const [x, q] of [[-20, 0], [-8, 1], [9, 0], [20, 1]]) { if (q) { k.tube(1.7, 2.2, x, 19, -34, INK.steel, 24); k.tube(1.3, 0.3, x, 21.2, -34, INK.dark, 24); } else { k.box(6, 2.8, 4, x, 19, -33, INK.pale); for (let i = 0; i < 6; i++) k.box(0.3, 2, 0.2, x - 2.2 + i * 0.86, 19.4, -35.1, INK.dark); } }
  k.beam([-24, 19, -30], [-24, 33, -30], 0.3, INK.pale); k.glow(0.5, 0.5, 0.5, -24, 33, -30, '#ff3a22', 4);
}

// ---- cones
const spin = new THREE.Quaternion(), axis = new THREE.Vector3();
class Cones {
  constructor(group, steel) {
    const k = new Kit(); k.at(0, 0, 0); k.box(0.86, 0.09, 0.86, 0, 0, 0, '#16181c'); const seg = (y0, y1, c) => { const r = (y) => 0.31 - y * 0.235; k.put(new THREE.CylinderGeometry(r(y1), r(y0), y1 - y0, 20, 1, y1 < 1.1).translate(0, 0.09 + (y0 + y1) / 2, 0), c); }; seg(0, 0.32, '#d9480f'); seg(0.32, 0.55, '#d9dde2'); seg(0.55, 0.72, '#d9480f'); seg(0.72, 0.86, '#d9dde2'); seg(0.86, 1.1, '#d9480f');
    const at = (this.list = []), put = (x, z) => at.push({ x, z, x0: x, z0: z, y: 0, vx: 0, vz: 0, lean: 0, fall: 0, dir: 0, turn: x * 3 + z, down: false });
    for (const [x, z] of coneSpots()) put(x, z);
    this.mesh = new THREE.InstancedMesh(mergeGeometries(k.parts), steel, at.length); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; group.add(this.mesh); at.forEach((c, i) => this.write(c, i)); this.hits = 0; this.ball = null;
  }
  // A round thing of radius r rolling at (vx, vz) sends every cone it meets flying. Returns how many it knocked over.
  knock(x, z, r, vx, vz) {
    this.ball = [x, z]; let n = 0; const v = Math.hypot(vx, vz); if (v < 1.5) return 0; for (let i = 0; i < this.list.length; i++) { const c = this.list[i], dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz); if (d > r) continue; const k = Math.min(26, v * 0.75) / (d || 1); c.vx = dx * k * 0.55 + vx * 0.4; c.vz = dz * k * 0.55 + vz * 0.4; c.x += (dx / (d || 1)) * (r - d) * 0.6; c.z += (dz / (d || 1)) * (r - d) * 0.6; if (!c.down) { n++; this.hits++; c.down = true; c.dir = Math.atan2(c.vx, c.vz); c.fall = 6 + v * 0.1; } this.write(c, i); } return n;
  }
  write(c, i) { axis.set(Math.cos(c.dir), 0, -Math.sin(c.dir)); const s = Math.sin(c.lean); M.compose(new THREE.Vector3(c.x, c.y + s * 0.3, c.z), Q.setFromAxisAngle(axis, c.lean).multiply(spin.setFromAxisAngle(UP, c.turn)), new THREE.Vector3(1, 1, 1)); this.mesh.setMatrixAt(i, M); this.mesh.instanceMatrix.needsUpdate = true; }
  // The robot's outline pushes a cone away; it topples, slides and stays down until nobody is near.
  update(dt, x, z, yaw, v) {
    let hit = 0; const c0 = Math.cos(yaw), s0 = Math.sin(yaw);
    this.list.forEach((c, i) => {
      const dx = c.x - x, dz = c.z - z, b = this.ball, d = Math.min(dx * dx + dz * dz, b ? (c.x - b[0]) ** 2 + (c.z - b[1]) ** 2 : 1e9); if (d > 6400) { if (c.down) { Object.assign(c, { x: c.x0, z: c.z0, y: 0, lean: 0, fall: 0, vx: 0, vz: 0, down: false }); this.write(c, i); } return; }
      const f = dx * c0 - dz * s0, l = -(dx * s0 + dz * c0); let go = false;                       // ahead of the rear axle, and to the left
      if (f > -0.75 && f < 2.35 && Math.abs(l) < 1.55 && Math.abs(v) > 0.05) { const front = v > 0 ? 2.35 - f : f + 0.75, side = 1.55 - Math.abs(l), k = Math.abs(v) * 1.15 + 1.5, out = side < front ? Math.sign(l) || 1 : (Math.sign(l) || 1) * 0.45, on = side < front ? Math.sign(v) * 0.6 : Math.sign(v); if (!c.down) { hit++; this.hits++; } c.vx = (c0 * on - s0 * out) * k; c.vz = (-s0 * on - c0 * out) * k; if (!c.down) { c.down = true; c.dir = Math.atan2(-c.vx, -c.vz) + Math.PI; c.dir = Math.atan2(-(-c.vx), c.vz); c.fall = 5 + k * 0.6; } const m = Math.min(front, side) * 0.5; c.x += (c.vx / k) * m; c.z += (c.vz / k) * m; go = true; }
      const s = Math.hypot(c.vx, c.vz); if (s > 0.03 || (c.down && c.lean < 1.42)) {
        c.x += c.vx * dt; c.z += c.vz * dt; const drag = Math.exp(-dt * 2.6); c.vx *= drag; c.vz *= drag; if (c.down && c.lean < 1.42) { c.fall += Math.sin(c.lean + 0.1) * 22 * dt; c.lean = Math.min(1.42, c.lean + c.fall * dt); if (c.lean >= 1.42) c.fall = 0; } else c.turn += s * dt * 1.4; go = true;
      }
      if (go) this.write(c, i);
    });
    return hit;
  }
}
// Rows that narrow a lane, pairs at the ways in, and a slalom on the long middle avenue. The line the robot rides along stays free.
function coneSpots() {
  const p = []; for (const id of Object.keys(MAP)) { const [i, j] = MAP[id]; if (id === 'lab') { for (let n = 0; n < 5; n++) for (const s of [-1, 1]) p.push([s * (3.4 + (n % 2) * 0.5), -58 - n * 9]); continue; } const x = i * PX, z = j * PZ + 49; for (const s of [-1, 1]) { p.push([x + s * 4.4, z - 11], [x + s * 8, z + 4], [x + s * 10.5, z + 3.2]); } }
  for (const a of [AVENUES[1], AVENUES[2]]) for (let n = 0; n < 12; n++) p.push([a + (n % 2 ? 3 : -3), -128 - n * 11]); for (const s of [STREETS[1], STREETS[2]]) for (let n = 0; n < 8; n++) p.push([-60 + n * 5 - (n > 3 ? -90 : 0), s + 3.2 - Math.abs(n % 4 - 1.5) * 0.4]);
  return p;
}

// ---- dry grass on the verges and the feet of the banks. It only stands where the land around the robot has woken up.
function grass(group, blocks, lands, small) {
  const pos = [], nor = [], r = random(77); for (let i = 0; i < 15; i++) { const a = r() * 6.283, l = 0.35 + r() * 0.55, w = 0.018 + r() * 0.012, o = r() * 0.5, lean = 0.08 + r() * 0.4, ca = Math.cos(a), sa = Math.sin(a), x = ca * o, z = sa * o; pos.push(x - sa * w, 0, z + ca * w, x + sa * w, 0, z - ca * w, x + ca * lean, l, z + sa * lean); for (let q = 0; q < 3; q++) nor.push(ca * 0.3, 0.95, sa * 0.3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const at = [], f = ground(lands), want = small ? 7000 : 20000; for (let t = 0; t < want * 14 && at.length < want; t++) { const x = WEST - 9 + r() * (EAST - WEST + 18), z = TOP - 9 + r() * (BOTTOM - TOP + 18), [d] = nearest(x, z); if (d < W + 0.9 || d > W + 30) continue; const thick = noise(x * 0.09, z * 0.09) * 0.7 + noise(x * 0.35 + 9, z * 0.35) * 0.3; if (thick < 0.45 + step(W + 4, W + 26, d) * 0.3) continue; const q = f(x, z, { q: 0.5, r: 0.5 }); if (!q[3]) continue; at.push([x, (q[4] ?? q[0]) - 0.06, z, thick]); }
  const m = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.4 }); blocks.dress(m, true, 'prop'); const dress = m.onBeforeCompile;
  m.onBeforeCompile = (s) => { dress(s); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 body, torch; uniform float clock;').replace('vec3 transformed = position;', 'vec2 root_ = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xz; vec3 transformed = position * smoothstep(64., 34., min(distance(root_, body.xy), torch.w > .5 ? distance(root_, torch.xz) : 1e4)); transformed.xz += vec2(sin(clock * 1.3 + root_.x * .21 + root_.y * .13), cos(clock * 1.1 + root_.x * .17)) * .07 * position.y; { vec2 b_ = root_ - torch.xz; float l_ = length(b_), k_ = torch.w * smoothstep(5.5, .6, l_) * position.y; transformed.xz += b_ / max(l_, .2) * k_ * 1.1; transformed.y -= k_ * .45; }'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); }; m.customProgramCacheKey = () => 'grass';
  // in tiles, so that only the few around the robot are drawn
  const tiles = new Map(); for (const q of at) { const key = `${Math.floor(q[0] / 44)},${Math.floor(q[2] / 40)}`; if (!tiles.has(key)) tiles.set(key, []); tiles.get(key).push(q); } const out = [];
  for (const [key, list] of tiles) { const o = new THREE.InstancedMesh(g, m, list.length); list.forEach(([x, y, z, k], i) => { const s = 0.55 + k * 0.7 * r() + r() * 0.25; M.compose(new THREE.Vector3(x, y, z), Q.setFromAxisAngle(UP, r() * 6.3), new THREE.Vector3(s, s * (0.8 + r() * 0.5), s)); o.setMatrixAt(i, M); o.setColorAt(i, C.set(r() < 0.5 ? '#7a7350' : r() < 0.6 ? '#8d7f55' : '#565c42')); }); o.receiveShadow = true; group.add(o); const [i, j] = key.split(',').map(Number); out.push({ o, x: (i + 0.5) * 44, z: (j + 0.5) * 40 }); }
  return (x, z, b) => { for (const t of out) t.o.visible = Math.hypot(t.x - x, t.z - z) < 90 || (!!b?.on && Math.hypot(t.x - b.p.x, t.z - b.p.z) < 90); };
}

export function campus(group, blocks, { small }) {
  const steel = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.15, vertexColors: true, envMapIntensity: 0.8 }), light = blocks.glint(new THREE.MeshBasicMaterial({ vertexColors: true })); blocks.dress(steel, true, 'prop');
  // one mesh for each side of the campus, so that only what is in view gets drawn
  for (const side of [0, 1, 2, 3]) { const k = new Kit(); for (const [type, x, z, turn, ...size] of SITES) if (turn === side) { k.at(x, -0.6, z, (turn * Math.PI) / 2); B[type](k, ...size); } k.mesh(group, steel, light); }
  const yards = new Map(); for (const y of YARDS) { const key = Math.round(y.x / PX) + ',' + Math.round(y.z / PZ); if (!yards.has(key)) yards.set(key, new Kit()); const k = yards.get(key); for (const [type, dx, dz, turn, ...more] of y.things) { const x = y.x + dx, z = y.z + dz, t = (turn * Math.PI) / 180, [w, d, h] = THING[type](k, x, z, t, ...more); solids.push({ x, z, c: Math.cos(t), s: Math.sin(t), w: w / 2, d: d / 2, h, r: Math.hypot(w, d) / 2 }); } } for (const k of yards.values()) k.mesh(group, steel, light);
  { const k = new Kit(); labFront(k); k.mesh(group, steel, light); }
  const cones = new Cones(group, steel); return { cones, plant: (lands) => grass(group, blocks, lands, small) };
}
// Height of whatever solid thing stands at a point of the land, or 0.
// The same for many points round one spot: only what stands within reach is looked at. None at all: null.
export function solidsNear(x, z, reach) { const near = solids.filter((o) => Math.abs(x - o.x) < o.r + reach && Math.abs(z - o.z) < o.r + reach); return near.length ? (px, pz) => { for (let i = 0; i < near.length; i++) { const o = near[i], dx = px - o.x, dz = pz - o.z; if (Math.abs(dx) > o.r || Math.abs(dz) > o.r) continue; if (Math.abs(dx * o.c - dz * o.s) < o.w && Math.abs(dx * o.s + dz * o.c) < o.d) return o.h; } return 0; } : null; }
export function solidAt(x, z) { for (const o of solids) { const dx = x - o.x, dz = z - o.z; if (Math.abs(dx) > o.r || Math.abs(dz) > o.r) continue; if (Math.abs(dx * o.c - dz * o.s) < o.w && Math.abs(dx * o.s + dz * o.c) < o.d) return o.h; } return 0; }
