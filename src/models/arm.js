// My simulated robot arm and the inverse kinematics I derived for it by hand (custom_ik.py). Lengths are in metres.
import * as THREE from 'three';

const std = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const mesh = (g, m, p, parent) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; parent.add(o); return o; };
export const S = 40;                                         // scene units per metre: four times larger than the other robots
export const H0 = 0.075, L1 = 0.2, L2 = 0.25, L3 = 0.175;
export function solveIk(x, y, z) {
  const t1 = Math.atan2(y, x), rw = Math.hypot(x, y) - L3, zw = z - H0, D = Math.hypot(rw, zw); if (D > L1 + L2 || D < Math.abs(L1 - L2)) return null;
  const c = Math.max(-1, Math.min(1, (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2))), g = -Math.acos(c), b = Math.atan2(zw, rw) - Math.atan2(L2 * Math.sin(g), L1 + L2 * Math.cos(g));
  return [t1, Math.PI / 2 - b, -g, b + g];
}
// Where the hand is for four joint angles, and the corners of the triangle the formula solves.
export function reachOf([t1, t2, t3, t4]) {
  let a = 0, r = 0, z = H0; const at = () => [Math.cos(t1) * r, Math.sin(t1) * r, z], out = [at()];
  for (const [t, l] of [[t2, L1], [t3, L2], [t4, L3]]) { a += t; r += Math.sin(a) * l; z += Math.cos(a) * l; out.push(at()); } return out;
}

export function buildArm() {
  const g = new THREE.Group(), shell = std('#d8dadd', 0.42, 0.1), dark = std('#1d2128', 0.45, 0.5), steel = std('#9aa3ae', 0.25, 0.95), amber = std('#e9a512', 0.45, 0.1);
  mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.8, 40), dark, [0, 0.4, 0], g); const pan = new THREE.Group(); g.add(pan); mesh(new THREE.CylinderGeometry(1.9, 2.1, 1.5, 40), shell, [0, 1.5, 0], pan); mesh(new THREE.CylinderGeometry(1.93, 1.93, 0.16, 40), amber, [0, 1.15, 0], pan);
  const joint = (parent, y, r, w) => { const o = new THREE.Group(); o.position.y = y; parent.add(o); const c = mesh(new THREE.CylinderGeometry(r, r, w, 36), dark, [0, 0, 0], o); c.rotation.x = Math.PI / 2; const d = mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.14, 28), steel, [0, 0, 0], o); d.rotation.x = Math.PI / 2; const e = mesh(new THREE.TorusGeometry(r * 0.8, 0.07, 8, 36), amber, [0, 0, w / 2 + 0.02], o); void e; return o; };
  const link = (parent, len, r0, r1) => { const p = [[0, 0], [r0 * 0.75, 0], [r0, len * 0.12], [r0 * 0.86, len * 0.4], [r1, len * 0.88], [r1 * 0.75, len], [0, len]].map(([x, y]) => new THREE.Vector2(x, y)); const m = mesh(new THREE.LatheGeometry(p, 28), shell, [0, 0, 0], parent); m.scale.z = 0.86; mesh(new THREE.CylinderGeometry(r1 * 1.04, r1 * 1.08, len * 0.05, 28), amber, [0, len * 0.72, 0], parent).scale.z = 0.86; };
  const a = joint(pan, H0 * S, 1.45, 2.7); link(a, L1 * S, 1.15, 0.85); const b = joint(a, L1 * S, 1.15, 2.2); link(b, L2 * S, 0.92, 0.6); const c = joint(b, L2 * S, 0.85, 1.7); link(c, L3 * S * 0.72, 0.6, 0.45);
  const hand = new THREE.Group(); hand.position.y = L3 * S * 0.72; c.add(hand); mesh(new THREE.BoxGeometry(0.7, 0.35, 1.9), dark, [0, 0.1, 0], hand); const jaws = [-1, 1].map((s) => mesh(new THREE.BoxGeometry(0.4, 1.7, 0.22), steel, [0, 1.0, s * 0.62], hand)); const tip = new THREE.Object3D(); tip.position.y = L3 * S; c.add(tip);
  return { g, tip, jaws, pose([t1, t2, t3, t4]) { pan.rotation.y = t1; a.rotation.z = -t2; b.rotation.z = -t3; c.rotation.z = -t4; } };
}
