// The scale model on the control room's floor: every place on its own plinth, with the thing it is known by.
// All of it is one mesh with coloured corners, so the whole table costs a single draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise } from './kit.js';

const STONE = '#6d7178', FLOOR = '#3a4048', DARK = '#23282f', PALE = '#c9ced6', GOLD = '#e0a81c', TOP = 1.5;
const INVADER = ['00100000100', '00010001000', '00111111100', '01101110110', '11111111111', '10111111101', '10100000101', '00011011000'];

export function model(plots, lab) {
  const parts = [], c = new THREE.Color(), e = new THREE.Euler();
  const add = (g, colour, x, y, z, rx = 0, ry = 0, rz = 0) => {
    if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(e.set(rx, ry, rz)).setPosition(x, y, z));
    if (!g.attributes.color) { c.set(colour); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); } parts.push(g);
  };
  const box = (w, h, d, colour, x, y, z, ry = 0) => add(new THREE.BoxGeometry(w, h, d), colour, x, y + h / 2, z, 0, ry), pole = (r, h, colour, x, y, z, r2 = r) => add(new THREE.CylinderGeometry(r2, r, h, 28), colour, x, y + h / 2, z);
  // the streets, with their edge lines
  for (const s of [-1, 1]) { box(4.4, 0.16, 74, DARK, s * 13.5, 0, 0); box(84, 0.16, 4.2, DARK, 0, 0.01, s * 13); for (const k of [-1, 1]) { box(0.16, 0.05, 74, '#a4a9b0', s * 13.5 + k * 1.9, 0.15, 0); } for (let z = -34; z < 36; z += 5) box(0.2, 0.05, 2, GOLD, s * 13.5, 0.16, z); }
  const plinth = (x, z, floor = FLOOR) => { box(21, 0.7, 21, STONE, x, 0, z); box(20, TOP - 0.7, 20, floor, x, 0.7, z); };
  const make = {
    terrarover: (x, z) => {
      const g = new THREE.PlaneGeometry(20, 20, 44, 44).rotateX(-Math.PI / 2), p = g.attributes.position, a = new Float32Array(p.count * 3), lo = new THREE.Color('#7c3515'), hi = new THREE.Color('#d9783c');
      for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getZ(i), edge = Math.min(1, (10 - Math.max(Math.abs(u), Math.abs(v))) / 2.5), n = noise(u * 0.24 + 3, v * 0.24 + 8), h = (n * n * 5.4 + noise(u * 0.9, v * 0.9) * 0.35) * edge; p.setY(i, h); c.copy(lo).lerp(hi, Math.min(1, 0.25 + n * 0.9)); a.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.computeVertexNormals(); plinth(x, z, '#8a4322'); add(g, null, x, TOP, z);
    },
    arena: (x, z) => {
      plinth(x, z); for (const s of [-1, 1]) { box(20, 1.1, 0.7, STONE, x, TOP, z + s * 9.65); box(0.7, 1.1, 18.6, STONE, x + s * 9.65, TOP, z); }
      for (const [a, b, r] of [[-3, -3.6, 0.3], [2.6, 1.2, -0.2], [-4.4, 4.4, 0.1]]) { box(2.9, 0.5, 2.9, GOLD, x + a, TOP, z + b, r); box(2.8, 2.3, 2.8, PALE, x + a, TOP + 0.5, z + b, r); }
      const way = new THREE.CatmullRomCurve3([[-7.5, 7], [-1.4, 5.6], [-0.4, -0.6], [2.6, -5], [7, -7]].map(([a, b]) => new THREE.Vector3(a, 0, b))); add(new THREE.TubeGeometry(way, 50, 0.24, 6), GOLD, x, TOP + 0.12, z);
    },
    'rover-arm': (x, z) => {
      plinth(x, z); add(new THREE.RingGeometry(7.4, 7.8, 64).rotateX(-Math.PI / 2), GOLD, x, TOP + 0.03, z); pole(2, 1.3, DARK, x, TOP, z); pole(1.2, 1.4, PALE, x, TOP + 1.3, z);
      const link = (x0, y0, x1, y1, w) => { const l = Math.hypot(x1 - x0, y1 - y0); add(new THREE.BoxGeometry(l, w, w), GOLD, x + (x0 + x1) / 2, TOP + (y0 + y1) / 2, z, 0, 0, Math.atan2(y1 - y0, x1 - x0)); add(new THREE.CylinderGeometry(w * 0.75, w * 0.75, w * 1.5, 24).rotateX(Math.PI / 2), DARK, x + x1, TOP + y1, z); };
      link(0, 2.4, -3.4, 7, 1.2); link(-3.4, 7, 2.6, 8, 1); link(2.6, 8, 5.2, 5.4, 0.8); box(2, 2, 2, PALE, x + 5.4, TOP, z);
    },
    'object-seeking-robot': (x, z) => { plinth(x, z); pole(1.2, 3, '#b8402e', x - 5, TOP, z - 3.4, 1); add(new THREE.SphereGeometry(1.1, 24, 14), '#b8402e', x - 5, TOP + 3, z - 3.4); box(2.8, 3, 2.8, '#4a7299', x + 4.6, TOP, z - 4.8, 0.4); add(new THREE.SphereGeometry(1.7, 28, 18), '#6f9a63', x + 5, TOP + 1.7, z + 4); box(3.4, 0.7, 2.4, GOLD, x - 3.4, TOP + 0.5, z + 5, 0.7); pole(0.5, 1, DARK, x - 3.4, TOP + 1.2, z + 5); },
    'space-invaders': (x, z) => { plinth(x, z, '#25264a'); INVADER.forEach((row, j) => [...row].forEach((on, i) => { if (on === '1') box(1.36, 1.5, 1.36, GOLD, x + (i - 5) * 1.5, TOP, z + (j - 3.5) * 1.5 - 1); })); box(5, 1, 1.2, PALE, x, TOP, z + 8); },
    'eureka-lite': (x, z) => { plinth(x, z, '#26403b'); for (let i = -4; i <= 4; i++) box(18.4, 0.06, 0.12, '#5d8077', x, TOP, z + i * 2); [2, 5, 9, 4, 12, 7, 10, 3].forEach((d, i) => { const q = z - 7 + i * 2; pole(0.14, 1, DARK, x - 8.6 + d, TOP, q); add(new THREE.CapsuleGeometry(0.5, 1, 6, 16), d === 12 ? GOLD : PALE, x - 8.6 + d, TOP + 1.9, q); }); },
    'real-robot': (x, z) => { plinth(x, z); for (const [a, b, r] of [[-5.6, -2.5, 0.35], [0, -4.6, 0], [5.6, -2.5, -0.35]]) { const m = (w, h, d, colour, f) => add(new THREE.BoxGeometry(w, h, d).translate(0, 0, f), colour, x + a, TOP + 3.3, z + b, -0.45, r, 0); m(5.4, 3.7, 0.4, DARK, 0); m(4.8, 3.1, 0.1, '#8fb0d6', 0.24); box(0.5, 2.4, 0.5, STONE, x + a, TOP, z + b - 0.6); } pole(2.6, 0.5, STONE, x, TOP, z + 4.8); box(3, 0.6, 1.7, DARK, x, TOP + 0.9, z + 4.8, 0.5); },
  };
  for (const [id, , x, z] of plots) make[id](x, z);
  // the lab: a hall with ribs, roof lights and a yellow door towards the test road
  const [x, z] = lab; box(16, 0.7, 17, STONE, x, 0, z); box(12.5, 4.2, 13, '#565e6a', x, 0.7, z); box(9.5, 1.1, 13.02, '#6c7583', x, 4.9, z); for (let i = -2; i <= 2; i++) box(12.9, 4.5, 0.4, '#434a55', x, 0.7, z + i * 2.9); for (const s of [-1, 1]) box(1.3, 0.14, 10.6, '#dfe9f5', x + s * 2.4, 6, z); box(5.4, 3, 0.5, GOLD, x, 0.7, z - 6.6);
  pole(8, 1.2, STONE, 0, 0, -26, 7.4);
  const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 })); m.castShadow = m.receiveShadow = true; for (const g of parts) g.dispose(); return m;
}
