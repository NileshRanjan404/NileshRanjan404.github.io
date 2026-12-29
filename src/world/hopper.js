// Eureka-lite's world: twelve one-legged robots learn to hop from the reward the visitor writes.
// Each hopper is a real spring-leg simulation with four settings, and a small evolutionary search improves them.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { std, mesh, rgb, shade, bank, plate } from './field.js';

const N = 12, S = 5, X0 = -34, RUN = 6, HZ = 240, FLOOR = rgb('#1d2c2a'), DARK = rgb('#111a1b'), lane = (i) => -20 + i * 4 + 1;
export const land = (x, z, b) => {
  if (x > X0 - 6 && x < 40 && z > -23 && z < 27) { const odd = Math.floor((z + 25) / 4) % 2; return [-0.04, shade(FLOOR, (odd ? 1.08 : 0.82) + b.q * 0.06), 0]; } if (z <= -23 && z > -37 && x > X0 - 6 && x < 40) return [-0.1, shade(DARK, 1.2), 0];
  const out = Math.max(X0 - 6 - x, x - 40, -37 - z, z - 27); return bank(out, x, z, z > 20 ? 0.3 : 0.9);
};
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

// theta: wanted speed (m/s), how hard it corrects its foot placement, push-off (m), stance time guess (s)
export class Hopper {
  constructor(theta) { this.q = theta; this.x = 0; this.y = 1.3; this.vx = 0; this.vy = 0; this.t = 0; this.leg = 1; this.a = 0; this.foot = null; this.push = 0; this.down = false; this.reward = 0; this.work = 0; }
  step(dt, w) {
    if (this.down) return; const [want, kv, push, Ts] = this.q; this.t += dt; let ax = 0, ay = -9.81, power = 0;
    if (this.foot === null) { const s = Math.max(-0.75, Math.min(0.75, (this.vx * Ts) / 2 + kv * (this.vx - want))), a = Math.asin(s); this.a += (a - this.a) * Math.min(1, dt * 22); this.leg = 1; if (this.vy < 0 && this.y <= Math.cos(this.a)) { this.foot = this.x + Math.sin(this.a); this.push = 0; } }
    if (this.foot !== null) { const dx = this.x - this.foot, l = Math.hypot(dx, this.y), dl = (dx * this.vx + this.y * this.vy) / l; if (dl > 0) this.push = Math.min(push, this.push + dt * 2.4); const f = Math.max(0, 230 * (1 + this.push - l) - 2.2 * dl); ax += (f * dx) / l; ay += (f * this.y) / l; power = dl > 0 ? f * push * 0.9 : 0; this.leg = l; this.a = Math.atan2(-dx, this.y); if (l >= 1 + this.push && dl > 0) this.foot = null; }
    this.vx += ax * dt; this.vy += ay * dt; this.x += this.vx * dt; this.y += this.vy * dt; if (this.y < 0.45 || Math.abs(this.a) > 1.15) { this.down = true; this.y = 0.4; }
    this.reward += (w[0] * this.vx + w[1] * (this.y > 0.6 ? 1 : 0) - w[2] * power * 0.1) * dt;
  }
}
export class Search {
  constructor() { this.mean = [0, 0.05, 0.03, 0.15]; this.dev = [1.3, 0.16, 0.05, 0.09]; this.gen = 0; this.best = null; this.history = []; this.spawn(); }
  draw() { const q = this.mean.map((m, i) => m + this.dev[i] * gauss()); q[2] = Math.max(0, Math.min(0.2, q[2])); return q; }
  spawn() { this.pack = Array.from({ length: N }, (_, i) => new Hopper(i === 0 && this.best ? this.best : this.draw())); this.t = 0; }
  step(dt, w) { for (let n = Math.max(1, Math.round(dt * HZ)), i = 0; i < n; i++) { this.pack.forEach((h) => h.step(1 / HZ, w)); this.t += 1 / HZ; if (this.t >= RUN) { this.learn(); return true; } } return false; }
  learn() { const r = [...this.pack].sort((a, b) => b.reward - a.reward), top = r.slice(0, 4); this.best = r[0].q; this.history.push(r[0].x); this.last = r[0]; this.gen++; const floor = [0.16, 0.02, 0.006, 0.01]; this.mean = this.mean.map((m, i) => m * 0.25 + 0.75 * (top.reduce((s, h) => s + h.q[i], 0) / 4)); this.dev = this.dev.map((d, i) => Math.max(floor[i], d * 0.3 + 0.7 * Math.sqrt(top.reduce((s, h) => s + (h.q[i] - this.mean[i]) ** 2, 0) / 4))); this.spawn(); }
  skip(n, w) { for (let g = 0; g < n; g++) while (!this.step(1 / 30, w)); }
}

export function hopper(F) {
  const group = new THREE.Group(), B = F.blocks, body = std('#cfd6de', 0.4, 0.2), lead = std('#ffc21a', 0.35, 0.1, { emissive: '#ff9d00', emissiveIntensity: 0.35 }), fallen = std('#6b7680', 0.8), rod = std('#8d97a4', 0.3, 0.9), bots = Array.from({ length: N }, (_, i) => { const g = new THREE.Group(), leg = new THREE.Group(); const b = mesh(new THREE.CapsuleGeometry(0.62, 1.5, 6, 18), body, [0, 0.9, 0], g); mesh(new THREE.CylinderGeometry(0.16, 0.16, 1, 12).translate(0, -0.5, 0), rod, [0, 0, 0], leg); const foot = mesh(new THREE.SphereGeometry(0.34, 16, 10), std('#20262e', 0.8), [0, -1, 0], leg); g.add(leg); group.add(g); return { g, leg, b, foot, z: lane(i) }; });
  // The training track: twelve numbered lanes, a start line and a mark for every metre.
  const L0 = X0 - 6, LW = 46 - X0, LD = 48, K = 26, c = document.createElement('canvas'); c.width = 80 * K; c.height = LD * K; const g = c.getContext('2d'), X = (x) => (x - L0) * K, noise = () => { for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.035)'; const r = 1 + Math.random() * 5; g.fillRect(Math.random() * c.width, Math.random() * c.height, r * 3, r); } }; void LW;
  for (let i = 0; i < N; i++) { g.fillStyle = i % 2 ? '#2c4744' : '#263e3c'; g.fillRect(0, i * 4 * K, c.width, 4 * K); } g.fillStyle = '#1b2427'; g.fillRect(0, 0, X(X0) - 1.2 * K, c.height); noise();
  g.fillStyle = '#cfd9da'; for (let i = 0; i <= N; i++) g.fillRect(0, Math.min(c.height - 4, i * 4 * K - 2), c.width, 4); for (let i = 0; i < N * 4; i++) for (let k = 0; k < 2; k++) { g.fillStyle = (i + k) % 2 ? '#e6edf3' : '#161b22'; g.fillRect(X(X0) - (1.2 - k * 0.5) * K, i * K, 0.5 * K, K); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#e6edf3'; g.font = `700 ${2.1 * K}px Inter, "Segoe UI", sans-serif`; for (let i = 0; i < N; i++) g.fillText(String(i + 1), X(X0 - 4), (i * 4 + 2.1) * K);
  for (let m = 1; X0 + m * S < 40; m++) { const big = m % 2 === 0; g.fillStyle = big ? '#ffd43bcc' : '#cfd9da55'; g.fillRect(X(X0 + m * S) - 2, 0, big ? 5 : 3, c.height); if (big) for (const z of [22, 46]) { g.fillStyle = '#263e3c'; g.fillRect(X(X0 + m * S) - 2 * K, (z - 1.3) * K, 4 * K, 2.6 * K); g.fillStyle = '#ffd43b'; g.font = `700 ${1.9 * K}px Inter, "Segoe UI", sans-serif`; g.fillText(`${m} m`, X(X0 + m * S), (z + 0.1) * K); } }
  const paint = new THREE.CanvasTexture(c); paint.colorSpace = THREE.SRGBColorSpace; paint.anisotropy = 8; const track = new THREE.Mesh(new THREE.PlaneGeometry(80, LD).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paint, roughness: 0.78, metalness: 0 })); track.position.set(L0 + 40, 0.06, 3); track.receiveShadow = true; group.add(track);
  const record = mesh(new THREE.BoxGeometry(0.22, 0.5, LD), std('#ffc21a', 0.4, 0, { emissive: '#ff9d00', emissiveIntensity: 0.9 }), [0, 0.3, 3], group); record.visible = false;      // how far the best one got in the last round
  const title = plate([['Best distance in each round', 1, '#c3cfdf']], { w: 30, h: 2.6, px: 48, align: 'left' }); title.position.set(-20, 14, -36); group.add(title);
  const W = { id: 'eureka-lite', group, land, title: 'Eureka-lite', view: { from: [-13, 29, 50], target: [-6, 1, -5], wide: 2.05, tall: [-18, 82, 106], low: [-12, 0, 3] }, w: [1.5, 1, 0], sky: { top: '#060b0c', low: '#10201f', key: '#e6fff4', power: 2.3, from: [-24, 38, 20], hemi: 0.5, wall: 0.06, height: 12 } }; let G = new Search(), slots = null, goal = [];
  W.restart = () => { G = new Search(); goal = []; W.changed?.(); F.stage.dirty = true; }; W.start = () => { W.restart(); slots = null; }; W.weigh = (i, v) => { W.w[i] = v; }; W.skip = () => { G.skip(5, W.w); F.stage.dirty = true; W.changed?.(); };
  W.preset = (w) => { W.w = [...w]; W.restart(); };
  const chart = (dt) => {                                                   // the results stand at the back as blocks
    if (B.busy || F.world !== W) return; slots ??= Array.from({ length: 18 }, (_, k) => B.list.flatMap((b, i) => (b.z > -35 && b.z < -28 && Math.floor((b.x - b.w / 2 + 36) / 4) === k && b.x - b.w / 2 >= -36 ? [i] : []))); const h = G.history.slice(-18);
    slots.forEach((ids, k) => { const v = h[k], key = `${v} ${k === h.length - 1}`, to = v == null ? -0.1 : 0.4 + Math.max(0, v) * 0.62; for (const i of ids) { const now = B.h[i]; if (Math.abs(now - to) > 0.01) B.move(i, now + (to - now) * Math.min(1, dt * 6)); if (goal[k] !== key) B.paint(i, ...(v == null ? shade(DARK, 1.2) : k === h.length - 1 ? rgb('#c9971f') : rgb('#3f6f5f'))); } goal[k] = key; });
  };
  W.update = (dt) => {
    if (!F.move && !still) G.step(dt * 1.5, W.w); chart(dt); record.visible = !!G.last && G.last.x > 0.1 && G.last.x < 14.5; if (G.last) record.position.x = X0 + G.last.x * S; const top = G.pack.reduce((a, h) => (!h.down && h.x > (a?.x ?? -1e9) ? h : a), null);
    bots.forEach((o, i) => { const h = G.pack[i]; o.g.position.set(X0 + h.x * S, h.y * 1.9 + 0.1, o.z); const L = h.leg * 1.9; o.leg.scale.y = L; o.leg.rotation.z = h.a; o.foot.scale.y = 1 / L; o.b.material = h.down ? fallen : h === top ? lead : body; o.g.rotation.z = h.down ? -1.2 : 0; }); return !still;
  };
  W.idle = (dt) => W.update(dt);
  const f = (v) => v.toFixed(1);
  W.cue = (p) => { const i = p ? Math.round((p.z + 19) / 4) : -1, h = i >= 0 && i < N && p.x > X0 - 4 && p.x < 40 ? G.pack[i] : null; return h ? ['read', `${h.down ? 'Fell' : 'Hopping'}: ${Math.abs(h.x).toFixed(1)} m ${h.x < -0.05 ? 'backwards' : 'forward'}, reward ${h.reward.toFixed(1)}`, { x: X0 + h.x * S, y: 0, z: lane(i) }, 1.4] : ['look']; };
  W.ui = () => ({
    kind: 'A toy version that really learns', href: '#eureka-lite', code: 'https://github.com/NileshRanjan404/Eureka-lite-WiDS', hint: 'You write the reward. Twelve robots learn from it.', text: 'You write the reward and twelve one-legged robots learn from it. The four with the most points shape the next round. Reward only staying up, and see what they work out.',
    rows: [{ code: () => `reward = ${f(W.w[0])} * forward_speed\n       + ${f(W.w[1])} * still_up\n       - ${f(W.w[2])} * effort` }, ...['Moving forward', 'Staying up', 'Effort'].map((n, i) => ({ range: n, min: 0, max: 30, value: W.w[i] * 10, unit: '', show: (v) => f(v / 10), on: (v) => W.weigh(i, v / 10) })),
      { buttons: [['Skip 5 rounds', W.skip, 'main'], ['Reward only staying up', () => W.preset([0, 1, 0])], ['Forward and up', () => W.preset([1.5, 1, 0])], ['Start over', W.restart]] }],
    read: () => { const up = G.pack.filter((h) => !h.down).length; return [['Round', String(G.gen + 1)], ['Still up', `${up} of ${N}`], ['Best last round', G.last ? `${G.last.x.toFixed(1)} m` : '–']]; },
    note: 'These hoppers have four settings each and improve by trial and selection. In the course, students train neural networks in MuJoCo with PPO, and an LLM writes the reward.',
  });
  return F.add(W);
}
