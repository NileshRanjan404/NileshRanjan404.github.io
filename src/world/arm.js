// The arm's world: drag a target and the arm goes there with the inverse kinematics I derived by hand (custom_ik.py).
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { std, mesh, rgb, shade, blend, step, Trail, bank } from './field.js';
import { S, buildArm, solveIk, reachOf, L1, L2 } from '../models/arm.js';

const FLOOR = rgb('#2b313c'), WARM = rgb('#ffbe2e');
export const land = (x, z, b) => { const r = Math.hypot(x, z); if (r < 5.2) return [0, shade(FLOOR, 1.1), 0]; if (Math.max(Math.abs(x), Math.abs(z)) < 32) return [-0.04, shade(FLOOR, 0.94 + b.q * 0.12), 0]; return bank(Math.max(Math.abs(x), Math.abs(z)) - 32, x, z, z > 20 ? 0.3 : 0.8); };


export function armWorld(F) {
  const group = new THREE.Group(), arm = buildArm(), B = F.blocks, trail = new Trail(group, 420, 0.13); group.add(arm.g);
  const ball = mesh(new THREE.IcosahedronGeometry(0.62, 4), std('#ffc21a', 0.35, 0, { emissive: '#ff9d00', emissiveIntensity: 0.9 }), [0, 0, 0], group), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: '#ffc21a', transparent: true, opacity: 0.6 })); foot.layers.set(1); group.add(foot); const mark = ring0(group);
  const W = { id: 'rover-arm', group, land, title: 'Rover navigation and arm control', view: { from: [-9, 26, 51], target: [0, 6, 0], wide: 1.5, min: 16 }, sky: { top: '#07080c', low: '#17140f', key: '#ffe2b8', power: 2.6, from: [-22, 34, 26], hemi: 0.5, wall: 0.08, height: 11 }, target: [0.25, 0.1, 0.15], q: [0, 0.3, 1.1, 0], ok: true, hand: null };
  // What the hand can reach at this height, painted on the slabs: a warm field between two lines.
  const zone = new THREE.Group(); for (const [c, o] of [['#ffbe2e', 0.07], ['#ffd43b', 0.95], ['#ffd43b', 0.95]]) { const m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, transparent: true, opacity: o, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), q = new THREE.Mesh(new THREE.BufferGeometry(), m); q.position.y = 0.02; q.receiveShadow = true; zone.add(q); } zone.visible = false; group.add(zone);
  let shown = null, draw = null, since = 1;
  const reach = () => {                                                     // the floor shows where the hand could go at this height
    const z = W.target[2], key = z.toFixed(3); if (key === shown || B.busy || F.world !== W) return; shown = key;
    let a = 0, b = 0; for (let r = 5.2; r < 33; r += 0.05) if (solveIk(r / S, 0, z)) { a ||= r; b = r; } zone.visible = !!a; if (!a) return;
    zone.children.forEach((m, i) => { m.geometry.dispose(); m.geometry = new THREE.RingGeometry(...[[a, b], [a, a + 0.22], [b - 0.22, b]][i], 96).rotateX(-Math.PI / 2); });
  };
  W.aim = (x, y, z) => { if (W.hand) { W.hand = null; W.changed?.(); } W.target = [x, y, Math.max(0.02, Math.min(0.46, z))]; W.ok = !!solveIk(...W.target); shown = shown; F.stage.dirty = true; };
  W.start = () => { shown = null; }; W.stop = () => { draw = null; trail.clear(); };
  W.grab = (ray) => (ray.ray.distanceToPoint(ball.position) < 1.5 ? { at: ball.position.clone(), y: ball.position.y } : null); W.drag = (h, p) => { draw = null; W.aim(p.x / S, -p.z / S, W.target[2]); };
  const plane = (ray) => { const o = ray.ray, t = (W.target[2] * S - o.origin.y) / o.direction.y; return t > 0 ? o.at(t, new THREE.Vector3()) : null; };
  W.cue = (p, ray) => { const q = plane(ray); if (!q || Math.hypot(q.x, q.z) > 34) return ['look']; return solveIk(q.x / S, -q.z / S, W.target[2]) ? ['go', 'Reach for this', q, 1.3] : ['no', 'Out of reach', q, 1.3]; }; W.grip = () => 'Drag the target';
  W.tap = (p, ray) => { draw = null; const o = ray.ray, t = (W.target[2] * S - o.origin.y) / o.direction.y, q = o.at(t, new THREE.Vector3()); if (Math.hypot(q.x, q.z) < 34) { W.aim(q.x / S, -q.z / S, W.target[2]); W.changed?.(); } };
  W.key = (k, on, e) => { if (!on || e.target !== F.stage.canvas) return false; const d = { ArrowLeft: [-0.02, 0, 0], ArrowRight: [0.02, 0, 0], ArrowUp: [0, 0.02, 0], ArrowDown: [0, -0.02, 0], '+': [0, 0, 0.02], '=': [0, 0, 0.02], '-': [0, 0, -0.02] }[k]; if (!d) return false; draw = null; W.aim(...W.target.map((v, i) => v + d[i])); W.changed?.(); return true; };
  W.trace = (kind) => { trail.clear(); draw = { kind, t: 0 }; };
  // Turning one joint by hand: the arm follows, and the hand ends up wherever the four angles put it.
  W.joint = (i, deg) => { draw = null; const first = !W.hand; W.hand = W.hand ?? [...W.q]; W.hand[i] = (deg * Math.PI) / 180; if (first) queueMicrotask(() => document.activeElement?.type !== 'range' && W.changed?.()); F.stage.dirty = true; };
  // The triangle the formula solves: upper arm, forearm, and the straight line from shoulder to wrist.
  const face = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })), edge = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: new THREE.Color('#ffd43b').multiplyScalar(1.4) })); for (const o of [face, edge]) { o.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3)); o.layers.set(1); o.frustumCulled = false; o.visible = false; group.add(o); }
  const card = document.createElement('canvas'); card.width = 640; card.height = 330; card.setAttribute('role', 'img'); card.setAttribute('aria-label', 'The triangle between shoulder, elbow and wrist, with the law of cosines'); W.maths = false; let drawn = '';
  const triangle = () => {
    face.visible = edge.visible = W.maths; if (!W.maths) return; const p = reachOf(W.q).slice(0, 3).map(([x, y, z]) => [x * S, z * S, -y * S]), out = Math.hypot(...[0, 1, 2].map((i) => (p[2][i] - p[0][i]) / S)), bend = Math.PI - Math.abs(W.q[2]);
    // drawn a little in front of the arm, so that the arm does not hide it
    const n = new THREE.Vector3(Math.sin(W.q[0]), 0, Math.cos(W.q[0])), side = n.dot(new THREE.Vector3().subVectors(F.stage.camera.position, arm.g.position)) > 0 ? 1.5 : -1.5, v = p.map((q) => [q[0] + n.x * side, q[1], q[2] + n.z * side]); face.geometry.attributes.position.array.set(v.flat()); face.geometry.setDrawRange(0, 3); edge.geometry.attributes.position.array.set([...v[0], ...v[1], ...v[1], ...v[2], ...v[2], ...v[0]]); face.geometry.attributes.position.needsUpdate = edge.geometry.attributes.position.needsUpdate = true;
    const key = out.toFixed(3) + bend.toFixed(2); if (key === drawn) return; drawn = key; const g = card.getContext('2d'), k = 720, A = [90, 200], c = Math.max(-1, Math.min(1, (L1 * L1 + out * out - L2 * L2) / (2 * L1 * Math.max(out, 0.01)))), a = Math.acos(c), B = [A[0] + Math.cos(a) * L1 * k, A[1] - Math.sin(a) * L1 * k], C = [A[0] + out * k, A[1]];
    g.clearRect(0, 0, 640, 330); g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#e6edf3'; g.beginPath(); g.moveTo(...A); g.lineTo(...B); g.lineTo(...C); g.stroke(); g.setLineDash([10, 9]); g.strokeStyle = '#ffd43b'; g.beginPath(); g.moveTo(...A); g.lineTo(...C); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#ffd43b'; for (const q of [A, B, C]) { g.beginPath(); g.arc(...q, 9, 0, 7); g.fill(); } g.font = '600 25px -apple-system, "Segoe UI", sans-serif'; g.fillStyle = '#e6edf3'; g.textAlign = 'right'; g.fillText('20', (A[0] + B[0]) / 2 - 14, (A[1] + B[1]) / 2 - 6); g.textAlign = 'left'; g.fillText('25', (B[0] + C[0]) / 2 + 14, (B[1] + C[1]) / 2 - 6); g.fillStyle = '#ffd43b'; g.textAlign = 'center'; g.fillText(`d = ${(out * 100).toFixed(1)} cm`, (A[0] + C[0]) / 2, A[1] + 36);
    g.fillStyle = '#e6edf3'; g.font = '500 27px ui-monospace, Menlo, monospace'; g.fillText(`d² = 20² + 25² − 2·20·25·cos(${((bend * 180) / Math.PI).toFixed(0)}°)`, 320, 300);
  };
  // My initial, one stroke, on an upright sheet of air in front of the arm.
  const N = [[-1, -1], [-1, 1], [1, -1], [1, 1]], letter = (k) => { const s = k * 3, i = Math.min(2, Math.floor(s)), f = s - i; return [N[i][0] + (N[i + 1][0] - N[i][0]) * f, N[i][1] + (N[i + 1][1] - N[i][1]) * f]; };
  W.update = (dt) => {
    if (draw) { draw.t += dt / 6; const k = Math.min(1, draw.t); if (draw.kind === 'circle') { const a = k * Math.PI * 2 - Math.PI / 2; W.aim(0.34, Math.cos(a) * 0.12, 0.24 + Math.sin(a) * 0.12); } else { const [u, v] = letter(k); W.aim(0.36, -u * 0.12, 0.24 + v * 0.12); } if (k >= 1) draw = null; }
    if (W.hand) { const [x, y, z] = reachOf(W.hand)[3]; W.target = [x, y, z]; } const goal = W.hand ?? solveIk(...W.target); W.ok = !!goal; let moving = 0;
    if (goal) { const speed = draw ? 9 : 3.2; W.q = W.q.map((v, i) => { const d = i ? goal[i] - v : Math.atan2(Math.sin(goal[i] - v), Math.cos(goal[i] - v)), s = still ? d : Math.sign(d) * Math.min(Math.abs(d), Math.max(0.02, Math.min(speed, Math.abs(d) * 7)) * dt); moving += Math.abs(s); return v + s; }); }
    arm.pose(W.q); arm.g.updateWorldMatrix(true, true); const tip = arm.tip.getWorldPosition(new THREE.Vector3()), T = new THREE.Vector3(W.target[0] * S, W.target[2] * S, -W.target[1] * S); ball.position.copy(T); W.gap = tip.distanceTo(T) / S;
    if (draw && draw.t > 0.03) { since += dt; if (W.gap < 0.02) trail.push(tip.x, tip.y, tip.z); }
    const near = step(0.1, 0.01, W.gap); arm.jaws.forEach((j, i) => { j.position.z = (i ? 1 : -1) * (0.95 - near * 0.2); }); ball.material.color.set(W.ok ? '#ffc21a' : '#ee5a47'); ball.material.emissive.set(W.ok ? '#ff9d00' : '#c21f10'); foot.position.copy(T); foot.scale.y = Math.max(0.01, T.y); mark.position.set(T.x, 0.05, T.z); mark.children[0].material.color.set(W.ok ? '#ffd43b' : '#ee5a47'); reach(); triangle(); foot.visible = mark.visible = T.y > 0.1;
    return moving > 1e-4 || !!draw;
  };
  W.ui = () => ({
    kind: 'Browser simulation of a simulated arm', href: '#rover-arm', code: 'https://github.com/NileshRanjan404/SLAM-and-Manipulation', hint: 'Drag the yellow target. The lit floor is what the hand can reach.', text: 'Drag the yellow target. The arm works out its four joint angles with my own formula. The lit floor shows where the hand can reach at that height.',
    rows: [{ switch: 'What to move', value: W.hand ? 'joints' : 'target', options: [['target', 'Move the target'], ['joints', 'Turn the joints']], on: (v) => { if (v === 'joints') { draw = null; W.hand = [...W.q]; } else { W.hand = null; W.target = [0.25, 0.1, 0.15]; } W.changed(); } },
      ...(W.hand ? [['Base', -180, 180], ['Shoulder', -120, 120], ['Elbow', -150, 150], ['Wrist', -150, 150]].map(([n, min, max], i) => ({ range: n, min, max, value: Math.round((W.hand[i] * 180) / Math.PI), unit: '°', on: (v) => W.joint(i, v) })) : [{ range: 'Target height', min: 2, max: 46, value: Math.round(W.target[2] * 100), unit: ' cm', live: () => Math.round(W.target[2] * 100), on: (v) => { draw = null; W.aim(W.target[0], W.target[1], v / 100); } }, { buttons: [['Write my initial', () => W.trace('n'), 'main'], ['Draw a circle', () => W.trace('circle')], ['My test target', () => { draw = null; trail.clear(); W.aim(0.25, 0.1, 0.15); }]] }]),
      { buttons: [[W.maths ? 'Hide the maths' : 'Show the maths', () => { W.maths = !W.maths; drawn = ''; W.changed(); }]] }, W.maths ? { figure: card, caption: 'Upper arm, forearm and the distance they must span. Three known sides give the elbow angle' } : null,
      { say: () => (W.hand ? (W.target[2] < 0 ? 'These angles would push the hand through the floor. Nothing in my solver checks for that.' : 'You set the angles, and the hand ends up wherever they put it. Working backwards from a target is the hard part.') : W.ok ? W.gap < 0.004 ? 'On target. The wrist keeps the hand level.' : 'Moving to the target.' : 'Out of reach: the two links cannot make a triangle to this point, so the arm refuses to move.') }],
    read: () => W.q.map((v, i) => [['Base', 'Shoulder', 'Elbow', 'Wrist'][i], `${((v * 180) / Math.PI).toFixed(1)}°`]), note: 'The link lengths are the simulated arm’s: 20, 25 and 17.5 cm. It is drawn enlarged. Like my solver, it ignores joint limits and obstacles.',
  });
  F.add(W); W.update(0.01); return W;
}
function ring0(parent) { const m = new THREE.Mesh(new THREE.RingGeometry(0.8, 0.98, 48), new THREE.MeshBasicMaterial({ color: '#ffd43b', transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; const g = new THREE.Group(); g.add(m); g.traverse((o) => o.layers.set(1)); parent.add(g); return g; }
