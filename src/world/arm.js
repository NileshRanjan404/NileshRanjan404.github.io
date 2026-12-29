// The arm's world: drag a target and the arm goes there with the inverse kinematics I derived by hand (custom_ik.py).
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { std, mesh, rgb, shade, blend, step, Trail, noise } from './field.js';

const S = 40, FLOOR = rgb('#2b313c'), DARK = rgb('#161a22'), WARM = rgb('#ffbe2e');     // drawn four times larger than the other robots
export const H0 = 0.075, L1 = 0.2, L2 = 0.25, L3 = 0.175;
export function solveIk(x, y, z) {
  const t1 = Math.atan2(y, x), rw = Math.hypot(x, y) - L3, zw = z - H0, D = Math.hypot(rw, zw); if (D > L1 + L2 || D < Math.abs(L1 - L2)) return null;
  const c = Math.max(-1, Math.min(1, (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2))), g = -Math.acos(c), b = Math.atan2(zw, rw) - Math.atan2(L2 * Math.sin(g), L1 + L2 * Math.cos(g));
  return [t1, Math.PI / 2 - b, -g, b + g];
}
export const land = (x, z, b) => { const r = Math.hypot(x, z); if (r < 5.2) return [0, shade(FLOOR, 1.1), 0]; if (r < 31) return [-0.02 - b.r * 0.06, shade(FLOOR, 0.75 + b.q * 0.45), 0]; const ringN = Math.floor((r - 31) / 7); return [Math.min(17, (ringN + 1) * 2.3 + b.r * 1.2) * (z > 20 ? 0.35 : 1) + noise(x * 0.1, z * 0.1) * 1.5, shade(DARK, 0.8 + b.q * 0.8), b.q > 0.93 && b.w + b.d === 4 ? 0.7 : 0]; };

export function buildArm() {
  const g = new THREE.Group(), shell = std('#d8dadd', 0.42, 0.1), dark = std('#1d2128', 0.45, 0.5), steel = std('#9aa3ae', 0.25, 0.95), amber = std('#e9a512', 0.45, 0.1);
  mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.8, 40), dark, [0, 0.4, 0], g); const pan = new THREE.Group(); g.add(pan); mesh(new THREE.CylinderGeometry(1.9, 2.1, 1.5, 40), shell, [0, 1.5, 0], pan); mesh(new THREE.CylinderGeometry(1.93, 1.93, 0.16, 40), amber, [0, 1.15, 0], pan);
  const joint = (parent, y, r, w) => { const o = new THREE.Group(); o.position.y = y; parent.add(o); const c = mesh(new THREE.CylinderGeometry(r, r, w, 36), dark, [0, 0, 0], o); c.rotation.x = Math.PI / 2; const d = mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.14, 28), steel, [0, 0, 0], o); d.rotation.x = Math.PI / 2; const e = mesh(new THREE.TorusGeometry(r * 0.8, 0.07, 8, 36), amber, [0, 0, w / 2 + 0.02], o); void e; return o; };
  const link = (parent, len, r0, r1) => { const p = [[0, 0], [r0 * 0.75, 0], [r0, len * 0.12], [r0 * 0.86, len * 0.4], [r1, len * 0.88], [r1 * 0.75, len], [0, len]].map(([x, y]) => new THREE.Vector2(x, y)); const m = mesh(new THREE.LatheGeometry(p, 28), shell, [0, 0, 0], parent); m.scale.z = 0.86; mesh(new THREE.CylinderGeometry(r1 * 1.04, r1 * 1.08, len * 0.05, 28), amber, [0, len * 0.72, 0], parent).scale.z = 0.86; };
  const a = joint(pan, H0 * S, 1.45, 2.7); link(a, L1 * S, 1.15, 0.85); const b = joint(a, L1 * S, 1.15, 2.2); link(b, L2 * S, 0.92, 0.6); const c = joint(b, L2 * S, 0.85, 1.7); link(c, L3 * S * 0.72, 0.6, 0.45);
  const hand = new THREE.Group(); hand.position.y = L3 * S * 0.72; c.add(hand); mesh(new THREE.BoxGeometry(0.7, 0.35, 1.9), dark, [0, 0.1, 0], hand); const jaws = [-1, 1].map((s) => mesh(new THREE.BoxGeometry(0.4, 1.7, 0.22), steel, [0, 1.0, s * 0.62], hand)); const tip = new THREE.Object3D(); tip.position.y = L3 * S; c.add(tip);
  return { g, tip, jaws, pose([t1, t2, t3, t4]) { pan.rotation.y = t1; a.rotation.z = -t2; b.rotation.z = -t3; c.rotation.z = -t4; } };
}

export function armWorld(F) {
  const group = new THREE.Group(), arm = buildArm(), B = F.blocks, trail = new Trail(group, 420, 0.13); group.add(arm.g);
  const ball = mesh(new THREE.IcosahedronGeometry(0.62, 4), std('#ffc21a', 0.35, 0, { emissive: '#ff9d00', emissiveIntensity: 0.9 }), [0, 0, 0], group), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#ffc21a', transparent: true, opacity: 0.6 })); foot.layers.set(1); group.add(foot); const mark = ring0(group);
  const W = { id: 'rover-arm', group, land, title: 'Rover navigation and arm control', view: { from: [-9, 26, 51], target: [0, 6, 0], wide: 1.5, min: 16 }, sky: { top: '#07080c', low: '#17140f', key: '#ffe2b8', power: 2.6, from: [-22, 34, 26], hemi: 0.5, wall: 0.36, height: 11 }, target: [0.25, 0.1, 0.15], q: [0, 0.3, 1.1, 0], ok: true };
  let shown = null, draw = null, since = 1;
  const reach = () => {                                                     // floor blocks light up where the hand could go at this height
    const z = W.target[2], key = z.toFixed(3); if (key === shown || B.busy || F.world !== W) return; shown = key;
    B.list.forEach((b, i) => { const r = Math.hypot(b.x, b.z); if (r > 31 || r < 5.2) return; const [, c] = land(b.x, b.z, b), can = !!solveIk(r / S, 0, z); B.paint(i, ...(can ? blend(c, WARM, 0.2) : shade(c, 0.8))); });
  };
  W.aim = (x, y, z) => { W.target = [x, y, Math.max(0.02, Math.min(0.46, z))]; W.ok = !!solveIk(...W.target); shown = shown; F.stage.dirty = true; };
  W.start = () => { shown = null; }; W.stop = () => { draw = null; trail.clear(); };
  W.grab = (ray) => (ray.ray.distanceToPoint(ball.position) < 1.5 ? { at: ball.position.clone(), y: ball.position.y } : null); W.drag = (h, p) => { draw = null; W.aim(p.x / S, -p.z / S, W.target[2]); };
  W.tap = (p, ray) => { draw = null; const o = ray.ray, t = (W.target[2] * S - o.origin.y) / o.direction.y, q = o.at(t, new THREE.Vector3()); if (Math.hypot(q.x, q.z) < 34) { W.aim(q.x / S, -q.z / S, W.target[2]); W.changed?.(); } };
  W.key = (k, on, e) => { if (!on || e.target !== F.stage.canvas) return false; const d = { ArrowLeft: [-0.02, 0, 0], ArrowRight: [0.02, 0, 0], ArrowUp: [0, 0.02, 0], ArrowDown: [0, -0.02, 0], '+': [0, 0, 0.02], '=': [0, 0, 0.02], '-': [0, 0, -0.02] }[k]; if (!d) return false; draw = null; W.aim(...W.target.map((v, i) => v + d[i])); W.changed?.(); return true; };
  W.trace = (kind) => { trail.clear(); draw = { kind, t: 0 }; };
  // My initial, one stroke, on an upright sheet of air in front of the arm.
  const N = [[-1, -1], [-1, 1], [1, -1], [1, 1]], letter = (k) => { const s = k * 3, i = Math.min(2, Math.floor(s)), f = s - i; return [N[i][0] + (N[i + 1][0] - N[i][0]) * f, N[i][1] + (N[i + 1][1] - N[i][1]) * f]; };
  W.update = (dt) => {
    if (draw) { draw.t += dt / 6; const k = Math.min(1, draw.t); if (draw.kind === 'circle') { const a = k * Math.PI * 2 - Math.PI / 2; W.aim(0.34, Math.cos(a) * 0.12, 0.24 + Math.sin(a) * 0.12); } else { const [u, v] = letter(k); W.aim(0.36, -u * 0.12, 0.24 + v * 0.12); } if (k >= 1) draw = null; }
    const goal = solveIk(...W.target); W.ok = !!goal; let moving = 0;
    if (goal) { const speed = draw ? 9 : 3.2; W.q = W.q.map((v, i) => { const d = i ? goal[i] - v : Math.atan2(Math.sin(goal[i] - v), Math.cos(goal[i] - v)), s = still ? d : Math.sign(d) * Math.min(Math.abs(d), Math.max(0.02, Math.min(speed, Math.abs(d) * 7)) * dt); moving += Math.abs(s); return v + s; }); }
    arm.pose(W.q); arm.g.updateWorldMatrix(true, true); const tip = arm.tip.getWorldPosition(new THREE.Vector3()), T = new THREE.Vector3(W.target[0] * S, W.target[2] * S, -W.target[1] * S); ball.position.copy(T); W.gap = tip.distanceTo(T) / S;
    if (draw && draw.t > 0.03) { since += dt; if (W.gap < 0.02) trail.push(tip.x, tip.y, tip.z); }
    const near = step(0.1, 0.01, W.gap); arm.jaws.forEach((j, i) => { j.position.z = (i ? 1 : -1) * (0.95 - near * 0.2); }); ball.material.color.set(W.ok ? '#ffc21a' : '#ee5a47'); ball.material.emissive.set(W.ok ? '#ff9d00' : '#c21f10'); foot.position.copy(T); foot.scale.y = Math.max(0.01, T.y); mark.position.set(T.x, 0.05, T.z); mark.children[0].material.color.set(W.ok ? '#ffd43b' : '#ee5a47'); reach();
    return moving > 1e-4 || !!draw;
  };
  W.ui = () => ({
    kind: 'Browser simulation of a simulated arm', href: '#rover-arm', code: 'https://github.com/NileshRanjan404/SLAM-and-Manipulation', hint: 'Drag the yellow target. The lit floor is what the hand can reach.', text: 'Drag the yellow target. The arm works out its four joint angles with my own formula. The lit floor shows where the hand can reach at that height.',
    rows: [{ range: 'Target height', min: 2, max: 46, value: Math.round(W.target[2] * 100), unit: ' cm', live: () => Math.round(W.target[2] * 100), on: (v) => { draw = null; W.aim(W.target[0], W.target[1], v / 100); } }, { buttons: [['Write my initial', () => W.trace('n'), 'main'], ['Draw a circle', () => W.trace('circle')], ['My test target', () => { draw = null; trail.clear(); W.aim(0.25, 0.1, 0.15); }]] },
      { say: () => (W.ok ? W.gap < 0.004 ? 'On target. The wrist keeps the hand level.' : 'Moving to the target.' : 'Out of reach: the two links cannot make a triangle to this point, so the arm refuses to move.') }],
    read: () => W.q.map((v, i) => [['Base', 'Shoulder', 'Elbow', 'Wrist'][i], `${((v * 180) / Math.PI).toFixed(1)}°`]), note: 'The link lengths are the simulated arm’s: 20, 25 and 17.5 cm. It is drawn enlarged. Like my solver, it ignores joint limits and obstacles.',
  });
  F.add(W); W.update(0.01); return W;
}
function ring0(parent) { const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.98, 48), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); g.traverse((o) => o.layers.set(1)); parent.add(g); return g; }
