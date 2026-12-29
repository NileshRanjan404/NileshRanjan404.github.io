// Where everything stands. Nine places on one piece of land, three by three, with streets between them.
// Positions here are measured across the whole land, one unit being ten centimetres. North is towards smaller z.
import { rgb, shade, noise, step } from './kit.js';

export const PX = 176, PZ = 160, NORTH = -111, SOUTH = 49;          // one plot, and how far it reaches from its middle
export const MAP = {
  'rover-arm': [-1, -2], control: [0, -2], 'object-seeking-robot': [1, -2],
  terrarover: [-1, -1], arena: [0, -1], 'space-invaders': [1, -1],
  'eureka-lite': [-1, 0], lab: [0, 0], 'real-robot': [1, 0],
};
const at = Object.fromEntries(Object.entries(MAP).map(([id, [i, j]]) => [`${i},${j}`, id]));
export const FRONT = { arena: 21, terrarover: 30, 'space-invaders': 22, 'rover-arm': 31, 'object-seeking-robot': 30, 'eureka-lite': 27, control: 37, 'real-robot': 30 };
const ROAD = rgb('#2b3442'), ROCK = rgb('#1a212d'), HULL = rgb('#343f50'), KERB = rgb('#56606f'), VERGE = rgb('#1f2733');
export const W = 6;
export const AVENUES = [-1.5, -0.5, 0.5, 1.5].map((k) => k * PX), STREETS = [-3, -2, -1, 0].map((k) => k * PZ + SOUTH);
export const WEST = AVENUES[0], EAST = AVENUES[3], TOP = STREETS[0], BOTTOM = STREETS[3];

export const plot = (x, z) => [Math.floor((x + PX / 2) / PX), Math.floor((z - NORTH) / PZ)];
export const placeAt = (x, z) => at[plot(x, z).join()];
// Where the robot stops in front of a place, and the point of the street before it.
export const pad = (id) => { const [i, j] = MAP[id]; return [i * PX, j * PZ + (id === 'lab' ? -58 : id === 'arena' ? 12 : 39)]; };
export const gate = (id) => { const [i, j] = MAP[id]; return [i * PX, j * PZ + (id === 'lab' ? NORTH : SOUTH)]; };

function nearest(x, z) {                                             // distance to the closest street, and the position along it
  let d = 1e9, along = 0;
  if (z > TOP - W && z < BOTTOM + W) for (const a of AVENUES) if (Math.abs(x - a) < d) { d = Math.abs(x - a); along = z; }
  if (x > WEST - W && x < EAST + W) for (const s of STREETS) if (Math.abs(z - s) < d) { d = Math.abs(z - s); along = x; }
  return [d, along];
}
// Cut banks: whole steps instead of loose heights, so the ground reads as built rather than grown.
const terrace = (h, b) => Math.round(h / 2.2) * 2.2 + (h > 1.1 ? b.r * 0.18 : 0);
// The lab from outside: a hall with its door to the north.
const hall = (x, z, b) => {
  if (Math.abs(x) < 34 && z > -48 && z < 8) { const roof = Math.max(Math.abs(x) - 26, -z - 40, z) > 0 ? 15 : 19; return [roof, shade(HULL, 0.9 + b.q * 0.15), 0]; }
  return [-0.05 - b.r * 0.05 + terrace(step(48, 90, Math.hypot(x, z + 20)) * noise(x * 0.06, z * 0.06) * 9, b), shade(VERGE, 0.9 + b.q * 0.3), 0];
};
// Height, colour and glow of the block at a point of the land. `lands` holds each place's own ground.
export function ground(lands, closed = null) {
  return (x, z, b) => {
    const [i, j] = plot(x, z), id = at[`${i},${j}`], lx = x - i * PX, lz = z - j * PZ, [d] = nearest(x, z);
    if (d < W) return [-0.1, ROAD, -1];                              // the road itself is laid on top (roadwork.js)
    const spur = id && Math.abs(lx) < 6 && (id === 'lab' ? lz < -48 : lz > FRONT[id]); if (d < W + 2 && !spur) return [0.3, KERB, 0]; if (d < W + 5 && !spur) return [0.12, shade(VERGE, 0.85 + b.q * 0.25), 0];
    let [h, c, g = 0] = id === 'lab' ? hall(lx, lz, b) : id ? lands[id](lx, lz, b) : [terrace(1.5 + (2 + noise(x * 0.035, z * 0.035) * 24 + noise(x * 0.11, z * 0.11) * 5) * step(W + 4, 62, d), b), shade(ROCK, 0.85 + b.q * 0.35), 0];
    if (d < W + 14) h = h > 0 ? h * step(W - 1, W + 14, d) : h;
    // the way in
    if (id && (id === 'lab' ? lz < -48 : lz > FRONT[id] && !(id === closed && lz < 29))) { const a = Math.abs(lx); if (a < 6) return [-0.1, ROAD, -1]; if (a < 8) return [0.3, KERB, 0]; if (a < 16 && h > 0) h *= step(5, 16, a); }
    return [h, c, g];
  };
}

// The way from any point to a place, along the streets, as a smooth line of points 1 unit apart.
export function route([x, z], id) {
  const [gx, gz] = gate(id), end = pad(id), p = [[x, z]], from = placeAt(x, z), last = () => p[p.length - 1], to = (a, b) => { const [q, r] = last(); if (Math.hypot(a - q, b - r) > 0.5) p.push([a, b]); };
  if (Math.hypot(end[0] - x, end[1] - z) > 60 || from !== id) {
    const av = AVENUES.reduce((a, v) => (Math.abs(v - x) < Math.abs(a - x) ? v : a)), st = STREETS.reduce((a, v) => (Math.abs(v - z) < Math.abs(a - z) ? v : a));
    let onAvenue = false;
    if (Math.abs(x - av) < 10 && z > TOP && z < BOTTOM) { to(av, z); onAvenue = true; } else if (Math.abs(z - st) < 10) to(x, st); else if (from) { const [a, b] = gate(from); to(a, from === 'lab' ? Math.min(z, b + 60) : Math.max(z, b - 24)); to(a, b); } else to(x, st);
    if (!onAvenue && Math.abs(last()[1] - gz) > 1) { const [a] = last(), best = AVENUES.reduce((q, v) => (Math.abs(a - v) + Math.abs(gx - v) < Math.abs(a - q) + Math.abs(gx - q) - 0.1 ? v : q)); to(best, last()[1]); to(best, gz); } else if (onAvenue) to(av, gz);
    to(gx, gz);
  }
  to(...end); if (p.length < 2) return [p[0], [p[0][0], p[0][1] - 0.1]];
  let q = [p[0]];                                                    // round the corners
  for (let i = 1; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]], cut = (m) => { const l = Math.hypot(m[0] - b[0], m[1] - b[1]), k = Math.min(0.45, 13 / l); return [b[0] + (m[0] - b[0]) * k, b[1] + (m[1] - b[1]) * k]; }, s = cut(a), e = cut(c); for (let t = 0; t <= 8; t++) { const k = t / 8, u = 1 - k; q.push([u * u * s[0] + 2 * u * k * b[0] + k * k * e[0], u * u * s[1] + 2 * u * k * b[1] + k * k * e[1]]); } }
  q.push(p[p.length - 1]); const out = [q[0]]; let left = 1;
  for (let i = 1; i < q.length; i++) { const [a, b] = [q[i - 1], q[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let s = left; while (s <= l) { out.push([a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l]); s += 1; } left = s - l; }
  return out;
}

// What the robot has mapped so far: 4-unit cells, unknown, free or solid. Kept for the visit.
const C = 4, X0 = WEST - 40, Z0 = TOP - 40, NX = Math.ceil((EAST - WEST + 80) / C), NZ = Math.ceil((BOTTOM - TOP + 80) / C);
export class Chart {
  constructor() { this.a = new Uint8Array(NX * NZ); this.nx = NX; this.nz = NZ; this.places = new Set(); try { const s = JSON.parse(sessionStorage.getItem('chart') || 'null'); if (s?.a.length === this.a.length) { for (let i = 0; i < s.a.length; i++) this.a[i] = +s.a[i]; this.places = new Set(s.places); } } catch { /* starts empty */ } this.count(); this.canvas = document.createElement('canvas'); this.canvas.width = NX; this.canvas.height = NZ; this.dirty = true; }
  save() { try { sessionStorage.setItem('chart', JSON.stringify({ a: this.a.join(''), places: [...this.places] })); } catch { /* private mode */ } }
  count() { this.known = this.a.reduce((n, v) => n + (v ? 1 : 0), 0); }
  cell(x, z) { const i = Math.floor((x - X0) / C), j = Math.floor((z - Z0) / C); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; }
  seen(x, z) { const i = this.cell(x, z); return i >= 0 && this.a[i] > 0; }
  mark(x, z, v) { const i = this.cell(x, z); if (i < 0 || this.a[i] === v || (v === 1 && this.a[i] === 2)) return; if (!this.a[i]) this.known++; this.a[i] = v; this.dirty = true; }
  get share() { return Math.min(1, this.known / (NX * NZ * 0.62)); }
  spot(x, z) { return [(x - X0) / C, (z - Z0) / C]; }
  picture() {
    if (!this.dirty) return this.canvas; this.dirty = false; const g = this.canvas.getContext('2d'), d = g.createImageData(NX, NZ);
    for (let i = 0; i < this.a.length; i++) d.data.set(this.a[i] === 1 ? [86, 103, 132, 255] : this.a[i] === 2 ? [255, 212, 59, 255] : [18, 24, 35, 255], i * 4); g.putImageData(d, 0, 0); return this.canvas;
  }
}
