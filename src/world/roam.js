// Out on the land. The visitor's robot is my real robot's CAD model with its steering limits, and it can be driven by hand,
// sent to a point (its own 18-curve planner finds the way), or asked to carry the visitor to a place along the streets.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { sound } from '../lib/sound.js';
import { buildRover, compact } from '../models/rover.js';
import { Car } from '../sim/world.js';
import { ROBOT, PLAN } from '../sim/config.js';
import { plan } from '../sim/planner.js';
import { Cloud, Curves } from '../scenes/room.js';
import { SKY, beacon, shade, step } from './field.js';
import { solidsNear, solidAt } from './campus.js';
import { MAP, PX, PZ, pad, placeAt, plot, route } from './land.js';

const TURN = Math.PI * 2, REACH = 60, RANGE = 44, RAYS = 180, NIGHT = { ...SKY, top: '#0a1226', low: '#1f2d45', fog: 0.0052, key: '#ffcfa6', power: 0.9, from: [-22, 23, -36], hemi: 0.95, wall: 0, height: 13 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function roam(F, cad, { names, onArrive, onTell }) {
  const group = new THREE.Group(), rover = compact(buildRover(cad)), B = F.blocks, { u } = B, car = new Car(0, 5.2, Math.PI / 2), ranges = new Float32Array(360).fill(RANGE); F.stage.scene.add(group); group.add(rover.root);
  const cloud = new Cloud(group, RAYS, { wall: [1, 0.76, 0.2], box: [1, 0.36, 0.2], fan: '#ffb91a', glow: 0.1 }), curves = new Curves(group), goal = beacon('#ffc21a', 1.2, 14); group.add(goal); goal.visible = false; cloud.spin.visible = false;
  const lamp = new THREE.PointLight('#e9f0ff', 0, 34, 1.4); group.add(lamp);
  const anchors = Object.fromEntries(Object.keys(MAP).map((id) => { const o = new THREE.Object3D(); group.add(o); return [id, o]; }));
  const R = { id: 'drive', group, car, keys: new Set(), auto: null, ride: null, y: 0, tell: '' }; let beam = 0, rolled = 0, tick = 0, scan = { points: [], hits: [] }, last = null, away = null, drag = 0, saved = 0, stuck = 0, back = null, tries = 0, pushing = 0;
  R.spots = F.spots(Object.keys(MAP).map((id) => ({ id, name: names[id], label: true })), (id) => anchors[id], (id) => { location.hash = `#/${id}`; });
  // Close to a place its own sign says the name, so the dot is only for the ones further off.
  R.spots.top = 66; R.spots.tidy = true; R.spots.skip = (id) => { const p = anchors[id].position, d = Math.hypot(p.x - X(), p.z - Z()); return d < 130 || d > 320 || (id === 'control' && Math.abs(X()) < 30 && d > 190); };
  F.stage.controls.addEventListener('start', () => { drag = 2.5; });

  const X = () => car.x * 10, Z = () => -car.y * 10, top = (x, z) => Math.max(B.h1busy(x, z), solidAt(x + F.gx, z + F.gz)), put = (x, z, yaw) => { car.x = x / 10; car.y = -z / 10; if (yaw != null) car.yaw = yaw; };
  R.here = () => [X() + F.gx, Z() + F.gz]; R.set = (x, z, yaw = Math.PI / 2) => { put(x - F.gx, z - F.gz, yaw); car.v = 0; car.steer = 0; };
  R.shift = (dx, dz) => { car.x += dx / 10; car.y -= dz / 10; if (R.auto) { R.auto.x += dx; R.auto.z += dz; } place(); };
  const place = () => { for (const [id, [i, j]] of Object.entries(MAP)) anchors[id].position.set((i - F.origin[0]) * PX, id === 'lab' ? 24 : 15, (j - F.origin[1]) * PZ + (id === 'lab' ? -30 : 0)); goal.visible = !!R.auto && !R.auto.ball && F.world === R; if (R.auto) goal.position.set(R.auto.x, top(R.auto.x, R.auto.z), R.auto.z); };
  R.tellAll = (t) => { if (t !== R.tell) { R.tell = t; onTell?.(t); } };

  // ---- the ground wakes up around the robot
  const target = (b) => { const g = F.landAt(b.x, b.z, b); return b.lit ? g : [Math.min(g[0], 0.2 + g[0] * 0.22) - 0.25, shade(g[1], 0.3), (g[2] ?? 0) * 0.55, g[3] ? 0.22 : 0]; };
  const wake = (all) => {
    const x = X(), z = Z(), c = Math.cos(car.yaw), s = Math.sin(car.yaw), ahead = R.ride ? 40 : 30;
    if (Math.hypot(x + c * ahead - (R.cx ?? 1e9), z - s * ahead - (R.cz ?? 1e9)) > 6 || all) { R.cx = x + c * ahead; R.cz = z - s * ahead; for (const i of B.centre(R.cx, R.cz)) { const b = B.list[i]; b.lit = F.fly?.on || F.chart.seen(b.x + F.gx, b.z + F.gz); const t = target(b); B.w[i] = t[3] ?? 0; B.relief(b); if (F.fly?.on) { B.move(i, t[0]); B.paint(i, ...t[1], t[2] ?? 0); B.aim(i, t); } else { B.move(i, t[0] - 2.5); B.paint(i, ...shade(t[1], 0.4), 0); B.aim(i, t, b.r * 0.15); } } }
    B.list.forEach((b, i) => { if (b.lit) return; const d = Math.hypot(b.x - x, b.z - z); if (d < REACH) { b.lit = true; B.aim(i, target(b), Math.max(0, d - 26) / 130 + b.r * 0.12); } });
  };
  const all = () => { R.cx = null; const x = X(), z = Z(); B.centre(x + Math.cos(car.yaw) * 30, z - Math.sin(car.yaw) * 30); B.list.forEach((b) => { b.lit = Math.hypot(b.x - x, b.z - z) < REACH || F.chart.seen(b.x + F.gx, b.z + F.gz); }); B.build((x_, z_, b) => target(b), still ? () => 0 : (b) => Math.hypot(b.x - x, b.z - z) / 110, 0.7); if (still) B.finish(); };

  R.flood = () => { B.list.forEach((b, i) => { b.lit = true; B.aim(i, target(b), 0); }); };                // everything lit: seen from above nothing is unknown

  // ---- LiDAR: rays over the ground until something stands higher than the sensor
  const look = () => {
    const [ox, oy] = car.toWorld(ROBOT.laserX, 0), x0 = ox * 10, z0 = -oy * 10, edge = R.y + 1.2, points = [], hits = [], [gx, gz] = [F.gx, F.gz], solid = solidsNear(x0 + gx, z0 + gz, RANGE);
    for (let i = 0; i < RAYS; i++) {
      const a = car.yaw + (i / RAYS) * TURN, dx = Math.cos(a), dz = -Math.sin(a); let d = 2; for (; d < RANGE; d += 1) { const px = x0 + dx * d, pz = z0 + dz * d; if (B.h1busy(px, pz) > edge || (solid && solid(px + gx, pz + gz) > edge)) break; }
      const hit = d < RANGE; if (hit) { points.push(ROBOT.laserX + (d / 10) * Math.cos(a - car.yaw), (d / 10) * Math.sin(a - car.yaw)); hits.push(-1); } for (let q = 2; q < d; q += 4) F.chart.mark(x0 + dx * q + gx, z0 + dz * q + gz, 1); if (hit) F.chart.mark(x0 + dx * (d + 1) + gx, z0 + dz * (d + 1) + gz, 2);
      const n = Math.round((((a / TURN) % 1) + 1) * 360) % 360; ranges[n] = ranges[(n + 1) % 360] = d;
    }
    scan = { points, hits };
  };
  const clash = () => { for (const lx of [ROBOT.front, 0.08, -ROBOT.rear]) for (const ly of [-0.13, 0, 0.13]) { const [x, y] = car.toWorld(lx, ly); if (top(x * 10, -y * 10) > R.y + 0.8) return true; } return false; };
  const move = (dt, v, steer) => { const was = [car.x, car.y, car.yaw], v0 = car.v; car.step(dt, v, steer); if (clash()) { [car.x, car.y, car.yaw] = was; if (Math.abs(v0) > 0.25) R.bump = 1; car.v = -v0 * 0.3; if (Math.abs(car.v) < 0.08) car.v = 0; return false; } rolled += ((v0 + car.v) / 2) * dt * 10; return true; };

  // Following the ball can end nose-first in a corner where neither forward nor back is free. Then it steps to the nearest
  // spot with 60 cm of free road ahead or behind.
  const roomy = () => { const at = [car.x, car.y]; let free = false; for (const dir of [1, -1]) { let ok = !clash(); for (let i = 1; ok && i <= 6; i++) { car.x = at[0] + Math.cos(car.yaw) * dir * i * 0.1; car.y = at[1] + Math.sin(car.yaw) * dir * i * 0.1; ok = !clash(); } [car.x, car.y] = at; free ||= ok; } return free; };
  R.unwedge = () => {
    if (roomy()) return; const [x, y, yaw] = [car.x, car.y, car.yaw];
    for (let r = 0; r <= 4; r += 0.2) for (let i = 0, n = r ? 12 : 1; i < n; i++) for (const turn of [0, 0.5, -0.5, 1, -1, 1.57, -1.57, 3.14]) { car.x = x + Math.cos((i / n) * 6.283) * r; car.y = y + Math.sin((i / n) * 6.283) * r; car.yaw = yaw + turn; if (roomy()) { place(); return; } }
    [car.x, car.y, car.yaw] = [x, y, yaw];
  };

  // ---- three ways to move
  const byHand = (dt) => { const k = R.keys, f = (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0), s = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0); for (let i = 0; i < 3; i++) if (!move((dt * 3.6) / 3, f * (f < 0 ? 0.5 : 1), s * ROBOT.maxSteer * (f < 0 && !R.touch ? 1 : 1))) break; pushing = f && Math.abs(car.v) < 0.05 ? pushing + dt : 0; if (pushing > 1) { pushing = 0; R.unwedge(); } };
  const FAST = 7;
  const byPlan = (dt) => {
    const g = R.auto; let left = dt * FAST;
    while (left > 1e-4 && R.auto) {
      const h = Math.min(left, 0.025); left -= h; tick += h;
      if (tick >= 1 / PLAN.rate || !last) { tick = 0; look(); const to = car.toLocal(g.x / 10, -g.z / 10); if (!g.ball && Math.hypot(...to) < 0.4) { R.auto = null; last = null; R.tellAll('Arrived. Click the ground again, or drive with the arrow keys.'); place(); break; } last = plan(scan.points, to, PLAN.maxSpeed, car.steer); if (last.best < 0) last = plan(scan.points, to, PLAN.minSpeed, car.steer, PLAN.squeezeMargin, PLAN.squeezeBuffer); }
      if (back) { back.t -= h; if (!move(h, -0.45, back.steer) || back.t <= 0) { back = null; last = null; stuck = 0; } continue; }
      const arc = last?.arcs[last.best]; stuck = arc && move(h, arc.speed, arc.steer) && Math.abs(car.v) > 0.02 ? 0 : stuck + h; if (stuck > 0.7 && tries < 9) { tries++; stuck = 0; const to = car.toLocal(g.x / 10, -g.z / 10); back = { t: 1.6 + (tries % 3) * 0.5, steer: -Math.sign(to[1] || 1) * ROBOT.maxSteer }; if (!g.ball) R.tellAll('All 18 curves are blocked, so it backs up. My real robot has reverse switched off.'); } else if (stuck > 3 && g.ball) { stuck = 0; tries = 0; R.unwedge(); } else if (stuck > 3) { stuck = 0; R.auto = null; last = null; R.tellAll('All 18 curves are blocked here, so it stopped. Back it out with the down arrow.'); place(); }
    }
  };
  const SPEED = 92;
  R.travel = (id) => {
    const here = R.here(), line = route(here, id), n = line.length, T = n < 18 ? 0.5 : Math.max(1.3, Math.min(4.2, n / SPEED)); R.auto = null; last = null; R.keys.clear(); R.ride = { id, line, n, t: 0, T, s: 0 }; F.stage.controls.enabled = false; R.tellAll(`On the way to ${id === 'lab' ? 'the lab' : names[id].toLowerCase().startsWith('the ') ? names[id].toLowerCase() : names[id]}.`); place(); F.stage.dirty = true; if (still) R.skip();
  };
  R.skip = () => { const r = R.ride; if (!r) return; r.t = r.T; };
  const byRide = (dt) => {
    const r = R.ride; r.t = Math.min(r.T, r.t + dt); const k = r.t / r.T, e = k * k * k * (k * (6 * k - 15) + 10), s = e * (r.n - 1), i = Math.min(r.n - 2, Math.floor(s)), f = s - i, a = r.line[i], b = r.line[i + 1], q = r.line[Math.min(r.n - 1, i + 6)], gx = F.gx, gz = F.gz;
    const yaw = Math.atan2(-(q[1] - a[1]), q[0] - a[0]), dyaw = wrap(yaw - car.yaw); put(a[0] + (b[0] - a[0]) * f - gx, a[1] + (b[1] - a[1]) * f - gz, k >= 1 ? yaw : car.yaw + dyaw * Math.min(1, dt * 9)); rolled += s - r.s; car.v = Math.min(1, (s - r.s) / Math.max(dt, 1e-3) / 30); r.s = s; car.steer = Math.max(-11, Math.min(11, dyaw * 60));
    if (k >= 1) { const { id } = r; R.ride = null; away = id; car.v = 0; car.steer = 0; F.settle(...MAP[id === 'lab' ? 'lab' : id]); F.stage.controls.enabled = true; onArrive(id, { x: X(), z: Z(), yaw: car.yaw }); return true; } return false;
  };

  // ---- camera: behind the robot, swinging round unless the visitor is looking about
  const chase = (dt, snap) => {
    const c = F.stage.camera, t = F.stage.controls.target, p = new THREE.Vector3(X(), R.y + 3.6, Z()), off = c.position.clone().sub(t), tall = F.stage.camera.aspect < 0.8, far = (R.ride ? 20 : 17) * (tall ? 1.35 : 1), high = R.ride ? 0.2 : 0.22; drag = Math.max(0, drag - dt);
    // Nothing may stand between the camera and the robot: come closer first, then climb.
    const clear = (az, el, len) => { const sx = Math.sin(az), sz = Math.cos(az); let l = len, up = el; for (let d = 6; d < len; d += 2) if (top(p.x + sx * d, p.z + sz * d) + 1.2 > p.y + Math.tan(el) * d) { l = Math.max(12, d - 1); break; } for (let d = 6; d <= l; d += 1.5) up = Math.max(up, Math.min(1.15, Math.atan2(top(p.x + sx * d, p.z + sz * d) + 1.6 - p.y, d))); return [up, l]; };
    if (snap) { const az = Math.atan2(-Math.cos(car.yaw), Math.sin(car.yaw)), [el, l] = clear(az, Math.atan(high), far); R.el = el; R.len = l; t.copy(p); c.position.set(p.x + Math.sin(az) * Math.cos(el) * l, p.y + Math.sin(el) * l, p.z + Math.cos(az) * Math.cos(el) * l); return; }
    let az = Math.atan2(off.x, off.z), len = off.length(), el = Math.asin(Math.max(-1, Math.min(1, off.y / len))); if (!drag) { const want = Math.atan2(-Math.cos(car.yaw), Math.sin(car.yaw)), moving = R.ride ? 4 : Math.min(1, Math.abs(car.v) * 2) * 1.9; az += wrap(want - az) * (1 - Math.exp(-dt * (R.settling > 0 ? 3.5 : moving))); const [up, l] = clear(az, Math.atan(high), far); len += (l - len) * (1 - Math.exp(-dt * (l < len ? 7 : 2))); el += (up - el) * (1 - Math.exp(-dt * (up > el ? 7 : 2))); }
    R.settling = Math.max(0, (R.settling ?? 0) - dt); t.lerp(p, 1 - Math.exp(-dt * (R.ride ? 16 : R.settling > 0 ? 5 : 11))); c.position.set(t.x + Math.sin(az) * Math.cos(el) * len, t.y + Math.sin(el) * len, t.z + Math.cos(az) * Math.cos(el) * len);
  };

  const pose = (dt) => { const [ax, ay] = car.toWorld(0.07, 0), h = still ? 1 : 1 - Math.exp(-dt * 12), q = B.height(ax * 10, -ay * 10), g = Math.abs(q) < 0.13 ? -0.04 : Math.min(4, q); u.body.value.set(X(), Z(), car.yaw, 1); F.grass?.(X() + F.gx, Z() + F.gz, F.fly?.ball); { const b = F.fly?.ball; u.trail.value.set(b?.on ? b.p.x - F.gx : X(), b?.on ? b.p.z - F.gz : Z()); } R.y += (Math.max(-6, g) - R.y) * h; rover.root.position.set(X(), Math.max(0, R.y) === R.y ? R.y : R.y, Z()); rover.root.rotation.y = car.yaw; rover.pose(car.steer, rolled); };
  R.start = (from) => {
    const s = F.stage; if (from) { put(from.x, from.z, from.yaw); } car.v = 0; ghost = null; R.unwedge(); rover.root.visible = true; R.auto = null; last = null; R.keys.clear(); away = placeAt(...R.here()); R.settling = 1.6; drag = 0; s.controls.enabled = true; s.controls.enablePan = s.controls.zoomToCursor = false; s.controls.minDistance = 9; s.controls.maxDistance = 70; s.controls.maxPolarAngle = 1.45; s.touched = true; R.spots.el.hidden = false; cloud.points.visible = true; R.cx = null; B.list.forEach((b) => { b.lit = true; }); u.sight.value = 0; place(); R.tellAll('');
  };
  // Going into a place from the air, the robot is set down at that place. As long as it can still be seen where it was,
  // it is drawn there, so that nothing vanishes in front of the visitor.
  let ghost = null; const cone = new THREE.Frustum(), sees = new THREE.Matrix4(), ball_ = new THREE.Sphere(new THREE.Vector3(), 3.2);
  R.linger = () => { ghost = still ? null : [...R.here(), car.yaw, R.y]; };
  const linger = () => {
    if (!ghost) return false; const c = F.stage.camera; c.updateMatrixWorld(); cone.setFromProjectionMatrix(sees.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); ball_.center.set(ghost[0] - F.gx, ghost[3] + 1, ghost[1] - F.gz);
    if (!F.move || !cone.intersectsSphere(ball_)) { ghost = null; rover.root.visible = F.world.id !== 'arena'; return false; }
    rover.root.visible = true; rover.root.position.copy(ball_.center).setY(ghost[3]); rover.root.rotation.y = ghost[2]; return true;
  };
  R.stop = () => { R.spots.el.hidden = true; cloud.points.visible = curves.mesh.visible = goal.visible = false; u.sight.value = 0; R.ride = null; };
  R.park = (id, from) => { const [px, pz] = pad(id); if (!from) put(px - F.gx, pz - F.gz, Math.PI / 2); rover.root.visible = !!ghost || id !== 'arena'; car.v = 0; car.steer = 0; };
  // Parked, it turns to face the street, ready to leave.
  R.rest = (dt) => { lamp.intensity *= still ? 0 : Math.exp(-dt * 3); if (linger() || !rover.root.visible) return; car.yaw += wrap(-Math.PI / 2 - car.yaw) * (still ? 1 : 1 - Math.exp(-dt * 2.5)); pose(dt); };
  // The first look outside: the robot has just rolled out of the lab.
  R.begin = (x, z, yaw = Math.PI / 2) => { B.raw = F.open_; const [i, j] = plot(x, z); F.settle(i, j); R.set(x, z, yaw); R.start(); R.y = 0; all(); pose(1); chase(0, true); F.world = R; F.want = F.shift = 0; F.stage.resize(); F.show(); };

  let k0 = 0;
  R.update = (dt) => {
    const s = F.stage; if (R.ride) { if (byRide(dt)) return true; } else if (R.keys.size) { if (R.auto) { R.auto = null; last = null; place(); R.tellAll(''); } byHand(dt); } else if (R.auto) byPlan(dt); else if (Math.abs(car.v) > 0.004) byHand(dt);
    const [i, j] = plot(...R.here()); if (i !== F.origin[0] || j !== F.origin[1]) { F.settle(i, j); R.cx = R.cx == null ? null : 1e9; } const [gx, gz] = R.here(), id = placeAt(gx, gz);
    const W = [WEST - 8.5, EAST + 8.5, TOPZ - 8.5, BOTZ + 8.5]; if (gx < W[0] || gx > W[1] || gz < W[2] || gz > W[3]) { R.set(Math.max(W[0], Math.min(W[1], gx)), Math.max(W[2], Math.min(W[3], gz)), car.yaw); }
    wake(); pose(dt); { const n = F.works.cones.update(dt, X() + F.gx, Z() + F.gz, car.yaw, car.v * (R.ride ? 3 : 1) * 10); if (n && !R.ride) { sound.play('part'); R.tellAll('It never saw that cone: the cone is shorter than the height the laser looks at. My real robot has the same blind spot.'); } } F.snow.roll(car, F.gx, F.gz); const high = F.fly?.on; if (high) F.fly.update(dt); else chase(dt); F.show(); R.bump = Math.max(0, (R.bump ?? 0) - dt * 3);
    if (!R.auto && (tick += dt) > 0.09) { tick = 0; look(); }
    if (!still) beam = (beam + dt * 6.5) % TURN; const facing = (((car.yaw + beam) % TURN) + TURN) % TURN, [ox, oy] = car.toWorld(ROBOT.laserX, 0); B.see(ox * 10, R.y + 1.4, -oy * 10, ranges, facing); u.sight.value += ((high ? 0 : R.ride ? 0.12 : 0.4) - u.sight.value) * Math.min(1, dt * 3);
    cloud.set(car, scan, R.y + 1.4); cloud.turn(car, beam, s.h * 0.15); cloud.spin.position.y = R.y + 1.4; if (last && R.auto) { curves.set(car, last); curves.mesh.position.y = R.y + 0.1; } else curves.mesh.visible = false; lamp.position.set(X(), R.y + 7, Z()); lamp.intensity = 60 - 38 * u.snow.value;
    // the sky belongs to the nearest place
    const w = id && F.worlds[id], near = high ? 0 : w ? step(96, 40, Math.hypot(gx - MAP[id][0] * PX, gz - MAP[id][1] * PZ)) : 0; if ((high ? 'high' : id) !== R.zone) { F.fromSky = { ...F.sky }; R.zone = high ? 'high' : id; k0 = 0; } k0 = Math.min(1, k0 + dt / (R.ride ? 0.35 : 0.9)); const aim = near && w ? mixSky(NIGHT, { ...SKY, ...w.sky }, near) : NIGHT; if (!high) F.follow(X(), Z()); F.paintSky(F.fromSky ?? NIGHT, aim, k0); if (k0 >= 1) F.fromSky = aim; u.wallZ.value += (Z() - 96 - u.wallZ.value) * (R.ride ? 1 : Math.min(1, dt * 3));
    // rolling onto a place's pad enters it
    if (!R.ride && !high) for (const q of Object.keys(MAP)) { const [px, pz] = pad(q), d = Math.hypot(gx - px, gz - pz + (q === 'arena' ? -10 : 0)); if (d < 7 && away !== q) { away = q; location.hash = `#/${q}`; } else if (away === q && d > 16) away = null; }
    for (const [q, o] of Object.entries(F.worlds)) if (MAP[q] && o.group.visible && o.idle && Math.hypot(o.group.position.x - X(), o.group.position.z - Z()) < (high ? 1e4 : 150)) o.idle(dt);
    if ((saved += dt) > 4) { saved = 0; F.chart.save(); } return true;
  };
  const mixSky = (a, b, k) => { const c = new THREE.Color(), d = new THREE.Color(), hex = (q) => `#${c.set(a[q]).lerp(d.set(b[q]), k).getHexString()}`, o = { ...b, top: hex('top'), low: hex('low'), key: hex('key'), from: a.from.map((v, i) => v + (b.from[i] - v) * k) }; b = { ...b, wall: 0 }; for (const q of ['fog', 'power', 'hemi', 'wall', 'height']) o[q] = a[q] + (b[q] - a[q]) * k; return o; };
  const WEST = -1.5 * PX, EAST = 1.5 * PX, TOPZ = -3 * PZ + 49, BOTZ = 49;

  // ---- hands
  const KEYS = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
  R.press = (k, on) => { if (on) R.keys.add(k); else R.keys.delete(k); F.stage.dirty = true; };
  R.key = (key, on) => { if (F.fly?.on) return F.fly.key(key, on); if (R.ride) { if (on && (key === 'Escape' || key === 'Enter' || key === ' ')) { R.skip(); return true; } return false; } const k = KEYS[key]; if (!k) return false; R.press(k, on); return true; };
  R.tap = (p, ray) => { if (R.ride) { R.skip(); return; } const g = F.hitGround(ray.ray); if (!g) return; const k = Math.min(1, 120 / Math.hypot(g.x - X(), g.z - Z())); R.send(X() + (g.x - X()) * k, Z() + (g.z - Z()) * k); };   // a far click sends it that way
  R.cue = (p, ray) => { if (R.ride) return ['use', 'Skip the ride']; const g = F.hitGround(ray.ray); return g ? ['go', R.auto ? '' : 'Drive here', g, 2] : ['look']; };
  R.send = (x, z) => { R.auto = { x, z }; back = null; tries = 0; last = null; stuck = 0; tick = 1; R.tellAll('Its planner is choosing between 18 curves, shown on the ground.'); place(); };
  // After the ball: the goal moves all the time, and there is no mark on the ground for it.
  R.chase = (x, z) => { if (x == null) { if (R.auto) { R.auto = null; last = null; place(); } return; } if (R.auto?.ball) { R.auto.x = x; R.auto.z = z; return; } R.auto = { x, z, ball: true }; back = null; tries = 0; last = null; stuck = 0; tick = 1; };
  Object.defineProperties(R, { speed: { get: () => car.v }, yaw: { get: () => car.yaw } });
  place(); R.spots.el.hidden = true; F.roam = R; F.grass = F.works.plant(F.lands); return R;
}
