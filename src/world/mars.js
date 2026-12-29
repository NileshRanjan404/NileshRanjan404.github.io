// TerraROVER's world. The visitor picks a place, and the rover finds a way there across ground that it maps as it goes.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { CELL } from './blocks.js';
import { std, mesh, beacon, rgb, shade, blend, step, noise, Trail } from './field.js';

const RUST = rgb('#9a4a26'), SAND = rgb('#b8703f'), ROCK = rgb('#4e2616'), UNKNOWN = rgb('#2b2326'), TURN = Math.PI * 2;
const CRATERS = [[-17, -13, 9.5, 3.4], [16, 5, 7, 2.6], [25, -25, 12, 4.2], [-31, 10, 8, 2.8], [-2, -33, 8.5, 3], [4, 22, 5, 1.6]];
export function height(x, z) {
  let h = (noise(x * 0.035 + 4, z * 0.035) - 0.5) * 7.5 + (noise(x * 0.09, z * 0.09 + 9) - 0.5) * 2.4;
  for (const [cx, cz, r, d] of CRATERS) { const q = Math.hypot(x - cx, z - cz) / r; if (q < 1.7) h += q < 1 ? d * 0.55 - d * (1 - q * q) * 1.05 : d * 0.55 * Math.exp(-((q - 1) ** 2) * 9); }
  h *= step(5, 17, Math.hypot(Math.max(0, Math.abs(x) - 5), Math.max(0, 30 - z)));                 // level where the road comes in
  const far = Math.max(0, Math.hypot(x * 0.9, z + 8) - 44); return h + noise(x * 0.05 + 30, z * 0.05) * Math.min(26, far * 0.7);
}
export const land = (x, z, b) => { const h = height(x, z), rock = b.r > 0.955 && b.w < 5 && b.d < 5 && Math.hypot(x + 6, z - 14) > 7 ? 1.9 + b.q * 2.2 : 0; return [h + rock, shade(blend(RUST, SAND, step(-3, 4, h) * 0.9), 0.95), 0, 1, h]; };

// The rover's own steering math, from vel_parser_node.py. Distances in centimetres, turn from -100 (left) to 100 (right).
const D1 = 23, D2 = 25.5, D3 = 28.5, D4 = 26, MAX = 255, MIN = 55, deg = (a) => (a * 180) / Math.PI;
export function wheelSpeeds(v, r) {
  if (!v) return [0, 0, 0, 0, 0, 0]; if (Math.abs(r) <= 5) return [v, v, v, v, v, v];
  const R = MAX - ((MAX - MIN) * Math.abs(r)) / 100, far = (R + D1) ** 2, near = (R - D1) ** 2, rx = R < 111 ? Math.sqrt(D3 ** 2 + far) : R + D4;
  const out = [Math.sqrt(D3 ** 2 + far), R + D4, Math.sqrt(D2 ** 2 + far)].map((q) => (v * q) / rx), inn = [Math.sqrt(D3 ** 2 + near), R - D4, Math.sqrt(D2 ** 2 + near)].map((q) => (v * q) / rx);
  return r < 0 ? [...inn, ...out] : [...out, ...inn];                       // left front, middle, back, then right
}
export function cornerAngles(r) {                                           // front left, front right, back left, back right
  const R = r === 0 ? MAX : MAX - Math.abs(r) * 2; if (R === MAX) return [0, 0, 0, 0];
  const a7 = deg(Math.atan(D3 / (R + D1))), a8 = deg(Math.atan(D3 / (R - D1))), a9 = deg(Math.atan(D2 / (R + D1))), a10 = deg(Math.atan(D2 / (R - D1)));
  return r < 0 ? [-a8, -a7, a10, a9] : [a7, a8, -a9, -a10];
}

function buildRover() {
  const g = new THREE.Group(), body = new THREE.Group(), gold = std('#c79a3c', 0.35, 0.8), dark = std('#1b1d22', 0.6, 0.3), white = std('#d9d6cf', 0.6), steel = std('#8d949e', 0.3, 0.9), rubber = std('#2a2523', 0.9); g.add(body);
  mesh(new THREE.BoxGeometry(4.2, 0.9, 2.7), white, [0.1, 1.9, 0], body); mesh(new THREE.BoxGeometry(3.9, 0.35, 2.9), dark, [0.1, 1.35, 0], body); mesh(new THREE.BoxGeometry(1.5, 0.12, 2.3), gold, [-1.0, 2.42, 0], body); mesh(new THREE.BoxGeometry(1.0, 0.5, 1.5), dark, [1.2, 2.55, 0], body);
  mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.9, 12), steel, [1.7, 3.2, 0.5], body); const head = new THREE.Group(); head.position.set(1.75, 4.25, 0.5); body.add(head); mesh(new THREE.BoxGeometry(0.55, 0.5, 1.5), white, [0, 0, 0], head); for (const z of [-0.45, 0.45]) { const l = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 20), dark, [0.3, 0, z], head); l.rotation.z = Math.PI / 2; }
  mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 8), steel, [-1.6, 3.2, -0.9], body); const rod = (a, b, r = 0.13) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), d = q.clone().sub(p), m = mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), steel, p.clone().add(q).multiplyScalar(0.5).toArray(), body); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); };
  for (const s of [-1, 1]) { rod([0.4, 1.7, s * 1.6], [2.85, 1.35, s * 1.75]); rod([0.4, 1.7, s * 1.6], [-1.2, 1.3, s * 1.75]); rod([-1.2, 1.3, s * 1.75], [0, 1.0, s * 1.85]); rod([-1.2, 1.3, s * 1.75], [-2.55, 1.35, s * 1.75]); }
  const wheels = [], tyre = new THREE.CylinderGeometry(0.72, 0.72, 0.62, 28).rotateX(Math.PI / 2), hub = new THREE.CylinderGeometry(0.42, 0.42, 0.66, 18).rotateX(Math.PI / 2), tread = new THREE.BoxGeometry(0.09, 0.1, 0.64);
  for (const s of [-1, 1]) for (const [x, z] of [[2.85, 2.3], [0, 2.6], [-2.55, 2.3]]) { const o = new THREE.Group(), spin = new THREE.Group(); o.position.set(x, 0.72, s * z); mesh(tyre, rubber, [0, 0, 0], spin); mesh(hub, steel, [0, 0, 0], spin); for (let i = 0; i < 14; i++) { const t = mesh(tread, rubber, [Math.cos((i / 14) * TURN) * 0.73, Math.sin((i / 14) * TURN) * 0.73, 0], spin); t.rotation.z = (i / 14) * TURN; t.castShadow = false; } o.add(spin); g.add(o); wheels.push({ o, spin, x, z: s * z, y: 0.72 }); }   // left side (z < 0) first
  return { g, body, head, wheels };
}

export function mars(F) {
  const group = new THREE.Group(), R = buildRover(), goal = beacon('#ffc21a', 1.3, 16), route = new Trail(group, 260, 0.16), tracks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3, 0.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#1d0d07', transparent: true, opacity: 0.5, depthWrite: false }), 1400), B = F.blocks; group.add(R.g, goal); goal.visible = false;
  const W = { id: 'terrarover', group, land: (x, z, b) => { const [h, , , , g] = land(x, z, b); return [h, UNKNOWN, 0, 1, g]; }, scape: land, title: 'TerraROVER', view: { from: [-20, 25, 45], target: [0, 0, -5], wide: 1.75 }, heat: false, sky: { top: '#120a0c', low: '#5b2a17', fog: 0.007, key: '#ffd2a0', power: 2.9, from: [-34, 20, -4], hemi: 0.75, wall: 0.2, height: 9 } };
  tracks.count = 0; tracks.layers.set(1); tracks.frustumCulled = false; group.add(tracks); let laid = 0, last = 0; const TM = new THREE.Matrix4();
  // Rocks stand where the ground data says so. Each keeps the colour of unknown ground until the rover has seen it.
  const lump = new THREE.IcosahedronGeometry(1, 2); { const p = lump.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.72 + 0.5 * noise(v.x * 1.9 + 9, v.y * 1.9 + v.z * 2.3 + 9); v.multiplyScalar(k); if (v.y < -0.35) v.y = -0.35; p.setXYZ(i, v.x, v.y, v.z); } lump.computeVertexNormals(); }
  const stony = B.list.map((b, i) => i).filter((i) => { const b = B.list[i], r = land(b.x, b.z, b); return r[0] - r[4] > 1; }), rocks = new THREE.InstancedMesh(lump, std('#ffffff', 0.95), stony.length), RC = new THREE.Color(), RM = new THREE.Matrix4(), RQ = new THREE.Quaternion(), UPY = new THREE.Vector3(0, 1, 0); rocks.castShadow = rocks.receiveShadow = true; rocks.frustumCulled = false; group.add(rocks);
  stony.forEach((i, k) => { const b = B.list[i], [h, , , , g] = land(b.x, b.z, b), s = 1 + b.q * 0.9; RM.compose(new THREE.Vector3(b.x, g, b.z), RQ.setFromAxisAngle(UPY, b.q * 40), new THREE.Vector3(s, (h - g) * 0.85, s * (0.75 + b.r % 0.01 * 40))); rocks.setMatrixAt(k, RM); rocks.setColorAt(k, RC.setRGB(...UNKNOWN)); });
  const tintRocks = () => { stony.forEach((i, k) => { const o = i * 4; rocks.setColorAt(k, RC.setRGB(B.tint[o] * 0.75, B.tint[o + 1] * 0.75, B.tint[o + 2] * 0.75)); }); rocks.instanceColor.needsUpdate = true; };
  let S, seen, path, queue, wait = 0, lift = 0;
  const N = 48, X0 = -48, Z0 = -58, look = (i, j) => [X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL];
  const colour = (i) => { const b = B.list[i], [h, c] = land(b.x, b.z, b); if (!W.heat) return c; const k = step(-6, 9, h); return blend(blend(rgb('#17325f'), rgb('#2f8f83'), step(0, 0.45, k)), rgb('#ffd43b'), step(0.4, 1, k)); };
  const top = (x, z) => { const i = B.find(x, z); return i < 0 ? 0 : B.h1[i]; }, lie = (x, z) => B.soil.at(x, z) ?? top(x, z);
  // wide, riding along behind, or straight down like the map in RViz
  W.eye = (look) => { W.look = look; const s = F.stage; s.chase = null; if (look === 'wide') F.home(); else { const narrow = s.host.clientWidth < 700, at = () => new THREE.Vector3(S.x, top(S.x, S.z) + 2, S.z); s.touched = true; if (look === 'above') s.look(new THREE.Vector3(narrow ? 0 : 14, narrow ? 150 : 104, narrow ? 12 : -8), new THREE.Vector3(narrow ? 0 : 14, 0, narrow ? 11.5 : -8.5), 1.2); else { const t = at(); s.look(new THREE.Vector3(t.x - Math.cos(S.yaw - 0.5) * 19, t.y + 9, t.z + Math.sin(S.yaw - 0.5) * 19), t, 1.1); s.chase = at; } } W.changed?.(); };
  W.reset = () => { laid = last = tracks.count = 0; S = { x: -6, z: 14, yaw: 0.9, v: 0, turn: 0, far: 0, stuck: 0, back: 0 }; seen = new Uint8Array(B.n); path = null; queue = []; route.clear(); goal.visible = false; W.goal = null; W.state = 'Waiting for a goal'; W.share = 0; lift = 0; if (F.world === W) for (let i = 0; i < B.n; i++) { const b = B.list[i], [, c, g = 0] = F.landAt(b.x, b.z, b); B.paint(i, ...c, g); } tintRocks(); };
  W.start = () => { W.look = 'wide'; W.reset(); }; W.stop = () => { F.stage.chase = null; route.clear(); goal.visible = false; }; R.g.position.set(-6, height(-6, 14), 14); R.g.rotation.y = 0.9;
  // ---- mapping: the depth camera reaches 14 units, 45 degrees to each side, and only while nothing higher is in between
  const map = () => {
    const eye = top(S.x, S.z) + 4.2;
    for (let i = 0; i < B.n; i++) {
      if (seen[i]) continue; const b = B.list[i], dx = b.x - S.x, dz = b.z - S.z, d = Math.hypot(dx, dz); if (d > 17) continue;
      const a = Math.abs(Math.atan2(Math.sin(Math.atan2(-dz, dx) - S.yaw), Math.cos(Math.atan2(-dz, dx) - S.yaw))); if (d > 5 && a > 0.85) continue;
      let clear = true; for (let t = 0.3; t < 0.9; t += 0.15) if (top(S.x + dx * t, S.z + dz * t) > eye + (B.h1[i] - eye) * t + 0.5) { clear = false; break; } if (clear) { seen[i] = 1; queue.push([i, 0]); }
    }
  };
  // ---- planning: cheapest way over the cells, where steps cost more and steps over 0.95 are walls. Unknown ground counts as flat.
  const grid = (all) => { const c = new Float32Array(N * N), h = new Float32Array(N * N), k = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const n = B.find(...look(i, j)); k[j * N + i] = n >= 0 && (all || seen[n]) ? 1 : 0; h[j * N + i] = n < 0 ? 99 : B.h1[n]; }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; const n = j * N + i; if (!i || !j || i === N - 1 || j === N - 1) { c[n] = Infinity; continue; } if (k[n]) for (const d of [1, -1, N, -N]) if (k[n + d]) s = Math.max(s, Math.abs(h[n] - h[n + d])); c[n] = s > 0.95 ? Infinity : 1 + s * 4 + (k[n] ? 0 : 0.5); }
    const fat = c.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const n = j * N + i; if (c[n] === Infinity) continue; let near = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (c[n + a * N + b] === Infinity) near++; fat[n] += near * 2.6; }
    // the rover already stands here, so it may always creep off its own patch, however rough that is
    const oi = Math.floor((S.x - X0) / CELL), oj = Math.floor((S.z - Z0) / CELL); for (let b = -2; b < 3; b++) for (let a = -2; a < 3; a++) { const i = oi + a, j = oj + b, n = j * N + i; if (i > 0 && j > 0 && i < N - 1 && j < N - 1 && fat[n] === Infinity) fat[n] = 14; } return fat; };
  const plan = (all) => {
    const c = grid(all), id = (x, z) => [Math.floor((x - X0) / CELL), Math.floor((z - Z0) / CELL)], [si, sj] = id(S.x, S.z), [gi, gj] = id(W.goal.x, W.goal.z), s = sj * N + si, g = gj * N + gi; if (c[g] === Infinity || c[g] === undefined) return null;
    const best = new Float32Array(N * N).fill(Infinity), from = new Int32Array(N * N).fill(-1), open = [[0, s]]; best[s] = 0; const far = (n) => Math.hypot((n % N) - gi, ((n / N) | 0) - gj);
    while (open.length) { let m = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i; const [, n] = open.splice(m, 1)[0]; if (n === g) break; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const q = n + dz * N + dx; if (q < 0 || q >= N * N || c[q] === Infinity || (dx && dz && (c[n + dx] === Infinity || c[n + dz * N] === Infinity))) continue; const w = best[n] + Math.hypot(dx, dz) * c[q]; if (w < best[q] - 1e-4) { best[q] = w; from[q] = n; open.push([w + far(q), q]); } } }
    if (best[g] === Infinity) return null; let p = [], n = g; while (n >= 0) { p.push(look(n % N, (n / N) | 0)); n = from[n]; } p.reverse(); p[0] = [S.x, S.z]; p[p.length - 1] = [W.goal.x, W.goal.z];
    for (let k = 0; k < 2; k++) { const q = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const [a, b] = [p[i], p[i + 1]]; q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } q.push(p.at(-1)); p = q; } return p;
  };
  const replan = () => { path = plan(); W.state = path ? 'Driving' : 'No safe way there'; const pts = []; if (path) for (const [x, z] of path) pts.push({ x, y: lie(x, z) + 0.35, z }); route.set(pts); W.changed?.(); };
  W.send = (x, z) => { x = Math.max(-42, Math.min(42, x)); z = Math.max(-50, Math.min(30, z)); W.goal = { x, z }; goal.position.set(x, top(x, z), z); goal.visible = true; S.stuck = 0; replan(); F.stage.dirty = true; };
  W.cue = (p, ray) => { const g = F.hitGround(ray.ray); return g ? ['go', 'Send the rover here', g, 2] : ['look']; };
  W.tap = (p, ray) => { const g = F.hitGround(ray.ray); if (g) W.send(g.x, g.z); };
  W.surprise = () => { for (let i = 0; i < 60; i++) { const x = (Math.random() - 0.5) * 70, z = -44 + Math.random() * 66; if (Math.hypot(x - S.x, z - S.z) < 22) continue; W.goal = { x, z }; if (plan(true)) { W.send(x, z); return; } } };
  W.colours = () => { W.heat = !W.heat; for (let i = 0; i < B.n; i++) if (seen[i]) B.paint(i, ...colour(i)); tintRocks(); F.stage.dirty = true; W.changed?.(); };

  const drive = (dt) => {
    let v = 0, k = 0;
    if (S.back > 0) { S.back -= dt; v = -2; k = S.turn > 0 ? -0.1 : 0.1; if (S.back <= 0) replan(); }
    else if (path && W.goal) {
      const d = Math.hypot(W.goal.x - S.x, W.goal.z - S.z); if (d < 1.7) { path = null; route.clear(); W.state = 'Goal reached'; W.changed?.(); return drive(dt); }
      let near = 0, nd = 1e9; path.forEach(([x, z], i) => { const q = Math.hypot(x - S.x, z - S.z); if (q < nd) { nd = q; near = i; } }); let aim = path.at(-1); for (let i = near; i < path.length; i++) if (Math.hypot(path[i][0] - S.x, path[i][1] - S.z) > 4.4) { aim = path[i]; break; }
      const dx = aim[0] - S.x, dy = -(aim[1] - S.z), c = Math.cos(S.yaw), s = Math.sin(S.yaw), lx = c * dx + s * dy, ly = c * dy - s * dx; k = (2 * ly) / Math.max(lx * lx + ly * ly, 1); if (lx < 0) k = Math.sign(ly || 1) * 0.182; v = Math.min(4, 1.2 + d * 0.8);
    }
    k = Math.max(-1 / 5.5, Math.min(1 / 5.5, k)); S.k = (S.k ?? 0) + (k - (S.k ?? 0)) * Math.min(1, dt * 5); S.v += Math.max(-6 * dt, Math.min(6 * dt, v - S.v)); const ox = S.x, oz = S.z, up = top(S.x + Math.cos(S.yaw) * 3 * Math.sign(S.v || 1), S.z - Math.sin(S.yaw) * 3 * Math.sign(S.v || 1)) - top(S.x, S.z), slow = Math.max(0.3, 1 - Math.abs(up) * 0.45);
    S.x += Math.cos(S.yaw) * S.v * slow * dt; S.z -= Math.sin(S.yaw) * S.v * slow * dt; S.yaw += S.v * slow * S.k * dt; S.far += Math.hypot(S.x - ox, S.z - oz);
    const radius = Math.abs(S.k) < 0.005 ? 255 : Math.min(255, 10 / Math.abs(S.k)); S.turn = radius >= 255 ? 0 : (-Math.sign(S.k) * (255 - radius)) / 2; W.speeds = wheelSpeeds((S.v / 4) * 100, S.turn); W.angles = cornerAngles(S.turn);
  };
  // From the road, the rocks appear with the ground they stand on.
  rocks.visible = false; W.idle = () => { const a = B.u.area.value, p = group.position; rocks.visible = Math.abs(a.x - p.x) < 60 && Math.abs(a.y - p.z) < 70; };
  W.update = (dt) => { rocks.visible = true;
    if (!S) W.reset(); const ready = !F.move && !B.busy; if (ready) for (let n = 0; n < 2; n++) drive(dt / 2);
    wait += dt; if (ready && wait > 0.2) { wait = 0; const before = queue.length; map(); if (path && queue.length > before) { const c = grid(); const bad = path.some(([x, z]) => c[Math.floor((z - Z0) / CELL) * N + Math.floor((x - X0) / CELL)] === Infinity); if (bad || S.again > 6) { S.again = 0; replan(); } else S.again = (S.again ?? 0) + 1; }
      if (path) { S.stuck = Math.hypot(S.x - (S.px ?? 99), S.z - (S.pz ?? 99)) < 0.12 ? S.stuck + 1 : 0; S.px = S.x; S.pz = S.z; if (S.stuck > 12) { S.stuck = 0; S.back = 1.2; } } W.share = seen.reduce((a, v) => a + v, 0); }
    for (const q of queue) { q[1] += dt * 2.2; const k = Math.min(1, q[1]), c = blend(shade(UNKNOWN, 0.9), colour(q[0]), step(0, 1, k)), f = Math.sin(k * Math.PI) * 0.7; B.paint(q[0], c[0] + f, c[1] + f * 0.62, c[2] + f * 0.12); } if (queue.length) tintRocks(); queue = queue.filter((q) => q[1] < 1);
    if (S.far - last > 0.5) { last = S.far; const c = Math.cos(S.yaw), s = Math.sin(S.yaw); for (const z of [-2.45, 2.45]) { const x = S.x + s * z - c * 2.4, y = S.z + c * z + s * 2.4; TM.makeRotationY(S.yaw + Math.PI / 2).setPosition(x, lie(x, y) + 0.07, y); tracks.setMatrixAt(laid++ % 1400, TM); } tracks.count = Math.min(1400, laid); tracks.instanceMatrix.needsUpdate = true; }
    // every wheel rests on its own block, and the body follows the wheels
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw); let f = 0, b = 0, l = 0, r = 0; const base = R.wheels.map((w) => { const x = S.x + c * w.x + s * w.z, z = S.z - s * w.x + c * w.z; w.h = (w.h ?? B.height(x, z)) + (B.height(x, z) - (w.h ?? 0)) * (ready && !still ? 1 - Math.exp(-dt * 11) : 1); if (w.x > 1) f += w.h / 2; if (w.x < -1) b += w.h / 2; if (w.z < 0) l += w.h / 3; else r += w.h / 3; return w.h; });
    const mean = base.reduce((a, v) => a + v, 0) / 6, pitch = Math.atan2(f - b, 5.4), roll = Math.atan2(l - r, 4.8); R.g.position.set(S.x, mean, S.z); R.g.rotation.y = S.yaw; R.body.rotation.set(roll, 0, pitch); R.head.rotation.y = Math.sin(performance.now() / 1700) * 0.5;
    R.wheels.forEach((w, i) => { w.o.position.y = w.h - mean + 0.72; w.spin.rotation.z -= (((W.speeds?.[i] ?? 0) / 100) * 4 * dt) / 0.72; const a = W.angles; w.o.rotation.y = !a || i % 3 === 1 ? 0 : (-a[i === 0 ? 0 : i === 3 ? 1 : i === 2 ? 2 : 3] * Math.PI) / 180; });
    goal.userData.u.k.value = 1; return Math.abs(S.v) > 0.01 || queue.length > 0 || !!path || !still;
  };
  W.ui = () => ({
    kind: 'Browser simulation of a simulated rover', href: '#terrarover', code: 'https://github.com/NileshRanjan404/terrarover-ros2', hint: 'Click the ground, and the rover finds a way there.', text: 'Click anywhere on the ground. The rover plans a way there, maps the terrain as it drives, and plans again when it meets something it did not know about.',
    rows: [{ buttons: [['Pick a goal for me', W.surprise, 'main'], [W.heat ? 'Real colours' : 'Colour by height', W.colours], ['Start over', () => W.reset()]] }, { switch: 'Camera', value: W.look ?? 'wide', options: [['wide', 'Wide'], ['follow', 'Follow'], ['above', 'From above']], on: (v) => W.eye(v) }, { say: () => W.state }],
    read: () => { const a = W.angles ?? [0, 0, 0, 0], v = W.speeds ?? [0, 0, 0, 0, 0, 0], one = (q) => `${Math.abs(q).toFixed(0)}`; return [['Left wheels', `${v.slice(0, 3).map(one).join(' ')} %`], ['Right wheels', `${v.slice(3).map(one).join(' ')} %`], ['Front steering', `${a[0].toFixed(0)}°, ${a[1].toFixed(0)}°`], ['Ground mapped', `${W.share} patches`]]; },
    note: 'The wheel speeds and steering angles come from my rover’s own steering code. The planner here is a small stand-in for Nav2. No physical rover was built.',
  });
  return F.add(W);
}
