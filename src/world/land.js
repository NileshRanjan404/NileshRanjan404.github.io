// Where everything stands. Nine places on one piece of land, three by three, with streets between them.
// Positions here are measured across the whole land, one unit being ten centimetres. North is towards smaller z.
import { rgb, shade, noise, step, bank } from './kit.js';

export const PX = 176, PZ = 160, NORTH = -111, SOUTH = 49;          // one plot, and how far it reaches from its middle
export const MAP = {
  'rover-arm': [-1, -2], control: [0, -2], 'object-seeking-robot': [1, -2],
  terrarover: [-1, -1], arena: [0, -1], 'space-invaders': [1, -1],
  'eureka-lite': [-1, 0], lab: [0, 0], 'real-robot': [1, 0],
};
const at = Object.fromEntries(Object.entries(MAP).map(([id, [i, j]]) => [`${i},${j}`, id]));
export const FRONT = { arena: 21, terrarover: 30, 'space-invaders': 22, 'rover-arm': 31, 'object-seeking-robot': 30, 'eureka-lite': 27, control: 37, 'real-robot': 30 };
const ROAD = rgb('#2b3442'), HULL = rgb('#343f50'), VERGE = rgb('#565b62'), YARD = rgb('#4b515a'), blendTo = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const W = 6;
export const AVENUES = [-1.5, -0.5, 0.5, 1.5].map((k) => k * PX), STREETS = [-3, -2, -1, 0].map((k) => k * PZ + SOUTH);
export const WEST = AVENUES[0], EAST = AVENUES[3], TOP = STREETS[0], BOTTOM = STREETS[3];

export const plot = (x, z) => [Math.floor((x + PX / 2) / PX), Math.floor((z - NORTH) / PZ)];
export const placeAt = (x, z) => at[plot(x, z).join()];
// Where the robot stops in front of a place, and the point of the street before it.
export const pad = (id) => { const [i, j] = MAP[id]; return [i * PX, j * PZ + (id === 'lab' ? -58 : id === 'arena' ? 12 : 39)]; };
export const gate = (id) => { const [i, j] = MAP[id]; return [i * PX, j * PZ + (id === 'lab' ? NORTH : SOUTH)]; };

// Work yards beside the ways in: a concrete slab w by d, and what lies on it (type, place on the slab, turn in degrees, colour).
export const YARDS = [];
{
  const yard = (id, lx, lz, w, d, things) => { const [i, j] = MAP[id]; YARDS.push({ x: i * PX + lx, z: j * PZ + lz, w: w / 2, d: d / 2, things }); };
  yard('lab', -33, -88, 40, 20, [['stack', -10, -4, 0, 'yellow'], ['container', -9, 4, 0, 'blue'], ['drum', 5, -5, 20], ['pallets', 11, -4, 8], ['tower', 15.5, 5, 60], ['crates', 4, 4, 12]]);
  yard('lab', 34, -88, 42, 20, [['cabin', -9, -5, 0], ['generator', 2, -6, 0], ['container', 12, -4, 90, 'char'], ['barrier', -13, 6, 90], ['drum', 4, 4, 70], ['pipes', 11, 6, 0]]);
  yard('arena', 48, 33, 36, 14, [['container', -9, -2, 0, 'yellow'], ['crates', 2, -2, 0], ['tower', 13, 2, -30], ['pallets', 7, 3, 20]]);
  yard('arena', -48, 33, 36, 14, [['cabin', 7, -2, 0], ['drum', -4, -2, 80], ['barrier', -12, 3, 0]]);
  yard('terrarover', 50, 33, 34, 14, [['pipes', -7, -1, 0], ['generator', 6, -2, 0], ['tower', 13, 3, -40]]);
  yard('space-invaders', -50, 33, 34, 14, [['cabin', -6, -2, 0], ['pallets', 5, -2, 0], ['drum', 11, 2, 30]]);
  yard('rover-arm', 50, 33, 34, 14, [['stack', -7, -2, 0, 'blue'], ['crates', 5, 0, 24], ['tower', 13, 3, -40]]);
  yard('control', -56, 33, 30, 14, [['cabin', 2, -2, 0], ['generator', -9, 2, 0]]);
  yard('object-seeking-robot', -50, 33, 34, 14, [['container', 6, -2, 0, 'char'], ['container', -8, 0, 90, 'yellow'], ['drum', -1.5, 3, 10]]);
  yard('eureka-lite', 54, 33, 32, 14, [['pallets', -8, -2, 0], ['pallets', -3, -1, 14], ['cabin', 7, -2, 0]]);
  yard('real-robot', -52, 33, 34, 14, [['container', -5, -2, 0, 'blue'], ['generator', 8, -1, 0], ['barrier', 5, 5, 0]]);
}
export function nearest(x, z) {                                             // distance to the closest street, and the position along it
  let d = 1e9, along = 0;
  if (z > TOP - W && z < BOTTOM + W) for (const a of AVENUES) if (Math.abs(x - a) < d) { d = Math.abs(x - a); along = z; }
  if (x > WEST - W && x < EAST + W) for (const s of STREETS) if (Math.abs(z - s) < d) { d = Math.abs(z - s); along = x; }
  return [d, along];
}
// The lab from outside: a hall with its door to the north, on level ground.
const hall = (x, z, b) => {
  if (Math.abs(x) < 34 && z > -48 && z < 8) { const roof = Math.max(Math.abs(x) - 26, -z - 40, z) > 0 ? 15 : 19; return [roof, shade(HULL, 0.95 + b.q * 0.06), 0]; }
  return bank(Math.hypot(x, z + 20) - 58, x, z, 0.8);
};
// Height, colour and glow of the block at a point of the land. `lands` holds each place's own ground.
export function ground(lands, closed = null) {
  return (x, z, b) => {
    const [i, j] = plot(x, z), id = at[`${i},${j}`], lx = x - i * PX, lz = z - j * PZ, [d] = nearest(x, z);
    if (d < W) return [-0.1, ROAD, -1];                              // the road itself is laid on top (roadwork.js)
    const spur = id && Math.abs(lx) < 6 && (id === 'lab' ? lz < -48 : lz > FRONT[id]); if (d < W + 5 && !spur) return [0.12, VERGE, 0, 1];
    let [h, c, g = 0, soil = 0, seen] = id === 'lab' ? hall(lx, lz, b) : id ? lands[id](lx, lz, b) : bank(d - W - 6, x, z, 1.15);
    if (d < W + 14) { const k = step(W + 1, W + 14, d); if (soil || h > 0) { h = 0.12 * (1 - k) + h * k; if (seen != null) seen = 0.12 * (1 - k) + seen * k; } }
    // a yard: its slab, and the bank cut back round it
    for (const y of YARDS) { const o = Math.max(Math.abs(x - y.x) - y.w, Math.abs(z - y.z) - y.d); if (o > 12) continue; if (o <= 0) return [0.16, YARD, 0]; const k = step(0, 12, o); h = 0.12 * (1 - k) + h * k; if (seen != null) seen = 0.12 * (1 - k) + seen * k; if (!soil && o > 0) continue; c = blendTo(c, VERGE, 1 - k); }
    // the way in
    if (id && (id === 'lab' ? lz < -48 : lz > FRONT[id] && !(id === closed && lz < 29))) { const a = Math.abs(lx); if (a < 6) return [-0.1, ROAD, -1]; if (a < 10) return [0.12, VERGE, 0, 1]; if (a < 20 && (soil || h > 0)) { const k = step(9, 20, a); h = 0.12 * (1 - k) + h * k; if (seen != null) seen = 0.12 * (1 - k) + seen * k; } }
    return [h, c, g, soil, seen];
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
