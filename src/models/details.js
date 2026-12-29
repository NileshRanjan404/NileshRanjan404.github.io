// The finer look of the robot's parts, worked out from photos of the real one: tread, boards, screws and the webcam's face.
// Nothing here adds a part that the real robot does not have.
import * as THREE from 'three';

// A rubber tyre with the V-shaped tread of the real wheels. The outer size and width are those of the CAD wheel.
export function tyre(R = 0.338, half = 0.163, inner = 0.311, n = 26) {
  const pos = [], base = R - 0.02, at = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z], quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  const side = [[inner - 0.004, -half], [base - 0.014, -half], [base, -half + 0.016], [base, half - 0.016], [base - 0.014, half], [inner - 0.004, half]], N = 72;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2; for (let k = 1; k < side.length; k++) { const [r0, z0] = side[k - 1], [r1, z1] = side[k]; quad(at(r0, a, z0), at(r0, b, z0), at(r1, b, z1), at(r1, a, z1)); } }
  // each lug is one bar from the middle to the shoulder, leaning back
  const step = (Math.PI * 2) / n, w = step * 0.36, lean = step * 1.05, S = 4;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) for (let k = 0; k < S; k++) {
    const f = [k / S, (k + 1) / S].map((u) => ({ z: s * (0.003 + u * (half - 0.004)), a: i * step + (s > 0 ? 0 : step * 0.5) - u * lean, r: R - 0.012 * u ** 4 })), [p, q] = f, P = (e, da, r) => at(r, e.a + da, e.z), F = (a, b, c, d) => (s > 0 ? quad(a, b, c, d) : quad(d, c, b, a));
    F(P(p, -w, p.r), P(p, w, p.r), P(q, w, q.r), P(q, -w, q.r)); F(P(p, w, p.r), P(p, w * 1.25, base - 0.003), P(q, w * 1.25, base - 0.003), P(q, w, q.r)); F(P(p, -w * 1.25, base - 0.003), P(p, -w, p.r), P(q, -w, q.r), P(q, -w * 1.25, base - 0.003));
    if (!k) F(P(p, w, p.r), P(p, -w, p.r), P(p, -w, base - 0.003), P(p, w, base - 0.003)); if (k === S - 1) F(P(q, -w, q.r), P(q, w, q.r), P(q, w, base - 0.012), P(q, -w, base - 0.012));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const random = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
// Copper traces, pads and small parts on a coloured board. The layout is only a likeness: it is not the real circuit.
export const board = (colour, trace, { seed = 5, chips = 5, pads = 1 } = {}) => canvas(512, 512, (g, W, H) => {
  const r = random(seed); g.fillStyle = colour; g.fillRect(0, 0, W, H); g.strokeStyle = trace; g.lineCap = 'round';
  for (let i = 0; i < 64; i++) { let x = r() * W, y = r() * H; g.lineWidth = r() < 0.2 ? 5 : 2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { const l = 20 + r() * 90, a = Math.floor(r() * 8) * (Math.PI / 4); x += Math.cos(a) * l; y += Math.sin(a) * l; g.lineTo(x, y); } g.stroke(); }
  g.fillStyle = '#d9c27a'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(r() * W, r() * H, 2.6, 0, 7); g.fill(); }
  if (pads) for (const y of [16, H - 16]) for (let x = 24; x < W - 12; x += 17) { g.fillStyle = '#e0c56e'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.fillStyle = '#10151c'; g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
  for (let i = 0; i < 70; i++) { const x = r() * W, y = r() * H, v = r() < 0.5; g.fillStyle = r() < 0.6 ? '#c9b79a' : '#1a1c20'; g.fillRect(x, y, v ? 7 : 14, v ? 14 : 7); g.fillStyle = '#d6dae0'; if (v) { g.fillRect(x, y, 7, 3); g.fillRect(x, y + 11, 7, 3); } else { g.fillRect(x, y, 3, 7); g.fillRect(x + 11, y, 3, 7); } }
  for (let i = 0; i < chips; i++) { const s = 34 + r() * 46, x = 50 + r() * (W - 150), y = 60 + r() * (H - 180); g.fillStyle = '#c4c9d0'; for (let k = 5; k < s - 4; k += 7) { g.fillRect(x + k, y - 5, 3, s + 10); g.fillRect(x - 5, y + k, s + 10, 3); } g.fillStyle = '#14161a'; g.fillRect(x, y, s, s); g.fillStyle = '#4b5058'; g.beginPath(); g.arc(x + 9, y + 9, 3, 0, 7); g.fill(); }
  g.strokeStyle = 'rgba(235,240,245,.75)'; g.lineWidth = 2; for (let i = 0; i < 7; i++) g.strokeRect(20 + r() * 400, 40 + r() * 400, 30 + r() * 50, 20 + r() * 40);
});
// Plain perforated board: a hole every 2.54 mm, each with its copper ring.
export const perf = () => canvas(512, 640, (g, W, H) => { g.fillStyle = '#a8672f'; g.fillRect(0, 0, W, H); const r = random(9); for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '60,28,8' : '230,170,110'},.07)`; g.fillRect(r() * W, 0, 1 + r() * 3, H); } for (let y = 6.4; y < H; y += 12.8) for (let x = 6.4; x < W; x += 12.8) { g.fillStyle = '#cf9350'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = '#2c1608'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } });
// The Pi's active cooler: a perforated silver plate with its small fan.
export const cooler = () => canvas(256, 256, (g) => { g.fillStyle = '#b9bec5'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#4e545c'; for (let y = 14; y < 256; y += 20) for (let x = 14 + ((y / 20) % 2) * 0; x < 256; x += 20) { g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); } g.fillStyle = '#17191d'; g.beginPath(); g.arc(150, 150, 74, 0, 7); g.fill(); g.strokeStyle = '#3c4149'; g.lineWidth = 9; for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; g.beginPath(); g.moveTo(150 + Math.cos(a) * 26, 150 + Math.sin(a) * 26); g.quadraticCurveTo(150 + Math.cos(a + 0.4) * 50, 150 + Math.sin(a + 0.4) * 50, 150 + Math.cos(a + 0.55) * 68, 150 + Math.sin(a + 0.55) * 68); g.stroke(); } g.fillStyle = '#2a2e35'; g.beginPath(); g.arc(150, 150, 24, 0, 7); g.fill(); });
// A pill shape: the grey face of the webcam.
export function pill(w, h, d) { const s = new THREE.Shape(), r = h / 2, x = w / 2 - r; s.absarc(x, 0, r, -Math.PI / 2, Math.PI / 2); s.absarc(-x, 0, r, Math.PI / 2, Math.PI * 1.5); return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 16 }).deleteAttribute('uv'); }
