// Leaving the robot behind to look at the land itself. There is one camera for this, from beside a wheel up to the whole
// campus. It is held by a point on the ground, a distance and two angles, so it can never end up lost or upside down.
// "Explore" starts low beside the robot and a drag turns the view. "From above" starts high and a drag moves the land.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { cursor } from '../lib/cursor.js';
import { sound } from '../lib/sound.js';
import { ease, step } from './kit.js';
import { solidAt, siteAt } from './campus.js';
import { Whole } from './whole.js';
import { ball } from './ball.js';
import { MAP, PX, PZ, WEST, EAST, TOP, BOTTOM, gate, pad, placeAt, route } from './land.js';

const MID = [0, (TOP + BOTTOM) / 2], NEAR = 7, LOW = 0.05, HIGH = 1.5, TURN = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0);

export function fly(F, { names }) {
  const s = F.stage, R = F.roam, B = F.blocks, cam = s.camera, c = s.canvas, plane = new THREE.Plane(V(0, 1, 0), 0), caster = new THREE.Raycaster(), ray = new THREE.Ray();
  // x, z: the point looked at, across the whole land. d: distance. az, el: direction the camera stands in.
  const at = { x: 0, z: 0, y: 0, d: 40, az: 0, el: 0.5 }, want = { ...at }, look = { x: 0, y: 0, tx: 0, ty: 0 }, kept = {}, keys = new Set(), fingers = new Map();
  const C = { on: false, mode: 'above', k: 0, pick: null, trip: null, at, want, whole: null }; let hold = null, hovered = null, mouse = null, dwell = 0, calm = 0, climb = 0, wave = 0, boxes = null, onChange = () => {}; F.fly = C;
  const visible = (on) => { C.whole.group.visible = on; F.works.plain.visible = !on; };
  C.listen = (f) => { onChange = f; };
  const far = () => { const w = s.host.clientWidth, h = s.host.clientHeight, a = w / h; return clamp(735 / Math.min(1.75, a) ** 0.62, 480, 1150); };
  C.far = far;

  // ---- what is solid, for the camera
  const measure = () => { boxes = Object.keys(MAP).map((id) => { const [x, z] = gate(id), v = z + (id === 'lab' ? 12 : -11); return [x - 9, x + 9, v - 1.5, v + 1.5, 11]; }); const q = new THREE.Box3(), size = V(), base = V(); for (const [id, w] of Object.entries(F.worlds)) { if (!MAP[id]) continue; w.group.updateWorldMatrix(true, true); w.group.getWorldPosition(base); const [i, j] = MAP[id]; w.group.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.visible || !o.layers.isEnabled(0) || !o.geometry.attributes.position) return; q.setFromObject(o).getSize(size); if (size.y < 3 || size.x > 60 || size.z > 60 || !Number.isFinite(size.x)) return; boxes.push([q.min.x - base.x + i * PX, q.max.x - base.x + i * PX, q.min.z - base.z + j * PZ, q.max.z - base.z + j * PZ, q.max.y]); }); } };
  const earth = (x, z) => F.seen_(x, z, B.list[B.find(x - F.gx, z - F.gz)])[0];
  const top = (x, z) => { let h = Math.max(0, earth(x, z), solidAt(x, z), siteAt(x, z)); for (const b of boxes) if (x > b[0] - 1 && x < b[1] + 1 && z > b[2] - 1 && z < b[3] + 1) h = Math.max(h, b[4]); return h; }; C.top = top;

  // ---- limits: the further away, the closer to the middle
  const bound = (p) => { p.d = clamp(p.d, NEAR, far() * 1.12); const k = 1 - 0.92 * step(170, far(), p.d), hx = (EAST - WEST) / 2 + 40, hz = (BOTTOM - TOP) / 2 + 40; p.x = clamp(p.x, MID[0] - hx * k, MID[0] + hx * k); p.z = clamp(p.z, MID[1] - hz * k, MID[1] + hz * k); p.el = clamp(p.el, LOW, HIGH); return p; };
  const over = (narrow = s.host.clientWidth < s.host.clientHeight) => ({ x: MID[0], z: MID[1] + (narrow ? 0 : 78), d: far() * (narrow ? 1 : 1.12), az: narrow ? 0 : 0.42, el: narrow ? 1.12 : 0.74 });
  const beside = () => { const [x, z] = R.here(); /* outside the lab's door: from beside its canopy, looking out over the land */ if (Math.abs(x) < 40 && z > -100) return { x: x * 0.5 - 2, z: Math.min(z - 8, -86), d: 40, az: 0.98, el: 0.27 }; return { x, z, d: 44, az: wrap(Math.atan2(-Math.cos(R.yaw), Math.sin(R.yaw)) + 0.5), el: 0.36 }; };
  const behind = () => { const [x, z] = R.here(); return { x, z, d: 17, az: Math.atan2(-Math.cos(R.yaw), Math.sin(R.yaw)), el: 0.22 }; };
  const round = (id) => { const [i, j] = MAP[id]; return { x: i * PX, z: j * PZ + (id === 'lab' ? -22 : 0), d: id === 'control' ? 150 : 122, az: want.az, el: clamp(want.el, 0.5, 0.95) }; };

  // ---- flights
  const go = (to, T, done) => { const a = { ...at }, b = { ...to, az: a.az + wrap(to.az - a.az) }; hold = null; if (still || T === 0) { Object.assign(at, b); Object.assign(want, b); C.trip = null; at.y = 0; done?.(); return; } C.trip = { a, b, t: 0, T, done }; };
  const travelled = (to) => clamp(1.1 + Math.abs(Math.log(to.d / at.d)) * 0.42 + Math.hypot(to.x - at.x, to.z - at.z) / 420, 1.1, 2.6);

  C.start = (mode = 'above', { soon } = {}) => {
    const first = !C.on; if (!C.whole) { C.whole = new Whole(F); } C.ball ??= ball(F, (x, z) => top(x, z)); if (first) {
      F.landAt(0, 0, B.list[0]); boxes ?? measure(); C.whole.all(); C.on = true; const t = s.controls.target, o = cam.position.clone().sub(t), d = Math.max(NEAR, o.length()); at.x = t.x + F.gx; at.z = t.z + F.gz; at.y = t.y; at.d = d; at.az = Math.atan2(o.x, o.z); at.el = Math.asin(clamp(o.y / o.length(), -1, 1)); Object.assign(want, at); s.tween = null; s.chase = null; s.controls.enabled = false; Object.assign(s.controls, { minDistance: 0.5, maxDistance: 3000, maxPolarAngle: 3.1 });
      wave = still || C.k > 0.5 ? 2000 : 60; [C.wx, C.wz] = R.here(); visible(true); R.keys.clear(); R.spots.el.hidden = true; C.spots.el.hidden = false; R.flood(); F.show();
    }
    if (mode !== C.mode) C.used = false; C.mode = mode; C.choose(null); const to = kept[mode] ?? (mode === 'above' ? over() : beside()); kept[mode] = null; if (mode === 'free') { const [x, z] = R.here(), f = R.yaw; if (!C.ball.on) C.ball.start(x + Math.cos(f) * 14, z - Math.sin(f) * 14); } else C.ball.stop(); go(bound({ ...to }), soon ? 0 : mode === 'above' ? 2.5 : 1.6); s.dirty = true; onChange(C);
  };
  // Back to the wheel.
  C.land = (done) => { if (!C.on) { done?.(); return; } keep(); C.choose(null); go(behind(), travelled(behind()), () => { end(); R.start(); R.settling = 1.2; done?.(); }); };
  const keep = () => { kept[C.mode] = { ...want }; };
  const end = (soft) => { C.on = false; C.ball?.stop(soft); mouse = null; B.u.gaze.value.w = 0; C.spots.el.hidden = true; look.x = look.y = look.tx = look.ty = 0; keys.clear(); fingers.clear(); mark(null); onChange(C); };
  // Down into a place: the robot waits at its entrance, and the camera goes straight from here to the place's own view.
  C.dive = (id) => { keep(); R.linger(); R.set(...pad(id)); F.settle(...MAP[id]); s.controls.target.copy(cam.position).addScaledVector(cam.getWorldDirection(V()), at.d); /* the flight begins with exactly the view there is now, also when the pointer had turned it aside */ end(C.ball?.on); C.diving = true; return { x: pad(id)[0] - F.gx, z: pad(id)[1] - F.gz, yaw: Math.PI / 2 }; };
  C.home = (done) => { keep(); C.choose(null); R.set(...pad('lab'), -Math.PI / 2); go({ x: 0, z: -50, d: 15, az: Math.PI, el: 0.16 }, travelled({ x: 0, z: -50, d: 15 }), () => { end(); visible(false); C.k = 0; done?.(); }); };
  C.reset = () => { C.choose(null); go(bound(C.mode === 'above' ? over() : beside()), 1.3); };
  C.choose = (id, move = true) => { C.pick = id; if (id && move) go(round(id), travelled(round(id))); if (id) sound.play('part'); mark(id); onChange(C); s.dirty = true; };

  // ---- marks on the ground: corners round the chosen plot and the way there along the streets
  const paint = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc21a').multiplyScalar(1.5), transparent: true, opacity: 0.95, depthWrite: false, fog: false, side: THREE.DoubleSide }), corners = new THREE.Mesh(new THREE.BufferGeometry(), paint), way = new THREE.Mesh(new THREE.BufferGeometry(), paint); let shown = null, thick = 0;
  for (const m of [corners, way]) { m.renderOrder = 8; m.frustumCulled = false; m.visible = false; F.works.group.add(m); }
  const mark = (id, w = clamp(at.d * 0.0042, 0.35, 2)) => {
    if (!id) { shown = null; corners.visible = way.visible = false; return; } if (id === shown && Math.abs(w / thick - 1) < 0.25) return; const fresh = id !== shown; shown = id; thick = w; const [i, j] = MAP[id], x0 = i * PX, z0 = j * PZ - 31, hx = PX / 2 - 9, hz = PZ / 2 - 9, L = 24, p = [], quad = (a, b, d, e, y = 0.9) => p.push(a, y, b, a, y, e, d, y, e, a, y, b, d, y, e, d, y, b);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = x0 + sx * hx, z = z0 + sz * hz; quad(Math.min(x, x - sx * L), z - w / 2, Math.max(x, x - sx * L), z + w / 2); quad(x - w / 2, Math.min(z, z - sz * L), x + w / 2, Math.max(z, z - sz * L)); }
    corners.geometry.dispose(); corners.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); corners.visible = true;
    const line = route(R.here(), id), q = []; for (let n = 0; n < line.length - 3; n += 3) { const a = line[n], b = line[Math.min(line.length - 1, n + 3)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * w * 0.5, nz = ((b[0] - a[0]) / l) * w * 0.5; q.push(a[0] - nx, 0.25, a[1] - nz, a[0] + nx, 0.25, a[1] + nz, b[0] + nx, 0.25, b[1] + nz, a[0] - nx, 0.25, a[1] - nz, b[0] + nx, 0.25, b[1] + nz, b[0] - nx, 0.25, b[1] - nz); }
    way.geometry.dispose(); way.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); way.visible = q.length > 0; way.count = q.length / 3; if (fresh) way.drawn = still ? 1 : 0; way.geometry.setDrawRange(0, Math.floor((way.count * (way.drawn ?? 1)) / 6) * 6);
  };

  // ---- names, only for what is far enough away to need one
  const dots = Object.fromEntries([...Object.keys(MAP), 'me'].map((id) => { const o = new THREE.Object3D(); F.works.group.add(o); if (MAP[id]) { const [i, j] = MAP[id]; o.position.set(i * PX, id === 'lab' ? 22 : 12, j * PZ + (id === 'lab' ? -26 : -8)); } return [id, o]; }));
  C.spots = F.spots([...Object.keys(MAP).map((id) => ({ id, name: id === 'lab' ? 'The lab' : names[id], label: true })), { id: 'me', name: 'Your robot', label: true }], (id) => dots[id], (id) => { if (id === 'me') { const b = beside(); go({ ...b, az: want.az }, travelled(b)); } else C.choose(id); });
  C.spots.el.classList.add('sky'); C.spots.top = 66; C.spots.tidy = true; C.spots.skip = (id) => { const d = cam.position.distanceTo(dots[id].getWorldPosition(V())); return C.trip?.a.d < 60 && at.d < 90 ? true : id === 'me' ? d < 70 : d < 74 || (at.d < 90 && d > 330) || id === C.pick; };

  // ---- hands
  const point = (e, y = 0) => { plane.constant = -y; const r = s.ray(e, caster).ray, p = V(); return r.direction.y < -0.02 && r.intersectPlane(plane, p) ? [p.x + F.gx, p.z + F.gz] : null; };
  const under = (e) => { const p = point(e, 3); if (!p) return null; const id = placeAt(...p); return Math.hypot(p[0] - R.here()[0], p[1] - R.here()[1]) < Math.max(4, at.d * 0.02) ? 'me' : id ?? null; };
  const free = () => { if (C.trip) { if (C.trip.done) return false; C.trip = null; Object.assign(want, { x: at.x, z: at.z, d: at.d, az: at.az, el: at.el }); } return true; };
  const slide = (dx, dy) => { const k = (2 * at.d * Math.tan((cam.fov * Math.PI) / 360)) / s.host.clientHeight, sn = Math.sin(at.az), cs = Math.cos(at.az), v = dy * k / Math.max(0.3, Math.sin(at.el)), u = dx * k; want.x -= u * cs + v * sn; want.z -= -u * sn + v * cs; bound(want); };
  const turn = (dx, dy) => { const k = 5.2 / Math.max(500, s.host.clientHeight); want.az -= dx * k; want.el += dy * k; bound(want); };
  // Towards the point under the pointer, so that it stays under the pointer.
  const zoom = (f, p) => { const d = clamp(want.d * f, NEAR, far() * 1.12), q = d / want.d; if (p && q < 1) { want.x = p[0] + (want.x - p[0]) * q; want.z = p[1] + (want.z - p[1]) * q; } want.d = d; bound(want); };
  const used = () => { if (!C.used) { C.used = true; onChange(C); } };
  C.point = (type, e) => {
    s.dirty = true; if (type === 'down') {
      if (!free()) return; if (e.button === 0 && fingers.size === 0) hold = { x: e.clientX, y: e.clientY, moved: false }; else if (hold) hold.moved = true; hold ??= { x: e.clientX, y: e.clientY, moved: false, side: true }; fingers.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture?.(e.pointerId); hold.pan = e.pointerType !== 'touch' && (C.mode === 'above') !== (e.button === 2 || e.button === 1 || e.shiftKey); return;
    }
    if (type === 'move') {
      const was = fingers.get(e.pointerId); if (!was) { if (e.pointerType === 'mouse' && !e.buttons) aim(e); return; } const now = [e.clientX, e.clientY], dx = now[0] - was[0], dy = now[1] - was[1]; if (hold && !hold.moved) { if (Math.hypot(now[0] - hold.x, now[1] - hold.y) < 6) return; hold.moved = true; used(); cursor.set('held'); c.style.cursor = 'grabbing'; mark(C.pick); }
      if (fingers.size > 1) { const o = [...fingers].find(([id]) => id !== e.pointerId)[1], l0 = Math.hypot(was[0] - o[0], was[1] - o[1]), l1 = Math.hypot(now[0] - o[0], now[1] - o[1]), a0 = Math.atan2(was[1] - o[1], was[0] - o[0]), a1 = Math.atan2(now[1] - o[1], now[0] - o[0]); slide(dx / 2, dy / 2); if (l0 > 20) zoom(l0 / Math.max(20, l1)); want.az += wrap(a1 - a0) * 0.8; }
      else if (hold?.pan || (e.pointerType === 'touch' && C.mode === 'above')) slide(dx, dy); else turn(dx, dy); fingers.set(e.pointerId, now); return;
    }
    if (type === 'leave') { mouse = null; look.tx = look.ty = 0; hovered = null; mark(C.pick); return; }
    mouse = e.pointerType === 'mouse' ? [e.clientX, e.clientY] : null; const tap = hold && !hold.moved && !hold.side && type === 'up' && fingers.has(e.pointerId); fingers.delete(e.pointerId); if (fingers.size) return; hold = null; c.style.cursor = 'default'; cursor.set('look'); if (!tap) return;
    const id = under(e), p = point(e, 1); if (id === 'me') { location.hash = '#/drive'; return; } if (id && id !== C.pick && at.d > 60 && !(C.mode === 'free' && e.pointerType === 'touch' && p && Math.hypot(p[0] - at.x, p[1] - at.z) < 70)) { C.choose(id); return; } if (C.mode === 'free' && p) { C.ball.hop(); if (e.pointerType === 'touch') { C.ball.aim(...p); used(); return; } } if (p) { if (C.pick && id !== C.pick) C.choose(null); go(bound({ x: p[0], z: p[1], d: Math.max(16, at.d * 0.6), az: want.az, el: want.el }), 0.9); }
  };
  const aim = (e) => {
    const r = c.getBoundingClientRect(); look.tx = ((e.clientX - r.left) / r.width) * 2 - 1; look.ty = ((e.clientY - r.top) / r.height) * 2 - 1; mouse = [e.clientX, e.clientY]; if (C.trip?.done) return; const id = under(e); if (id !== hovered) { hovered = id; }
    if (id === 'me') { cursor.set('use', 'Your robot. Click to drive'); mark(C.pick); } else if (id && at.d > 60 && id !== C.pick) { cursor.set('use', id === 'lab' ? 'The lab' : names[id]); mark(id); } else { { const on = !!point(e); cursor.set(on ? 'go' : 'look', on && C.mode === 'above' ? 'Look closer' : ''); } mark(C.pick); }
    c.style.cursor = id ? 'pointer' : 'default';
  };
  c.addEventListener('wheel', (e) => { if (!C.on) return; e.preventDefault(); if (!free()) return; used(); const px = e.deltaMode ? e.deltaY * 28 : e.deltaY; if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) zoom(Math.exp(clamp(px, -420, 420) * (e.ctrlKey ? 0.008 : 0.0019)), point(e)); s.dirty = true; }, { passive: false });
  // A drag may begin on a name as well: once it moves, the ground takes it over.
  let from = null; C.spots.el.addEventListener('pointerdown', (e) => { from = C.on && e.button === 0 ? e : null; }); C.spots.el.addEventListener('pointermove', (e) => { if (!from || e.pointerId !== from.pointerId || Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) < 7) return; const d = from; from = null; C.point('down', d); C.point('move', e); }); C.spots.el.addEventListener('pointerup', () => { from = null; });
  c.addEventListener('contextmenu', (e) => { if (C.on) e.preventDefault(); });
  const KEYS = { ArrowUp: 'n', w: 'n', ArrowDown: 's', s: 's', ArrowLeft: 'w', a: 'w', ArrowRight: 'e', d: 'e', q: 'l', e: 'r', '+': 'in', '=': 'in', '-': 'out', _: 'out', r: 'up', f: 'down', PageUp: 'up', PageDown: 'down' };
  C.key = (key, on) => {
    const k = KEYS[key.length === 1 ? key.toLowerCase() : key]; if (k) { if (on) { if (!free()) return true; keys.add(k); } else keys.delete(k); s.dirty = true; return true; } if (!on) return false;
    if (key === 'Home' || key === '0') { C.reset(); return true; } if (key === 'Enter' && C.pick) { location.hash = `#/${C.pick}`; return true; } if (key === 'Escape') { if (C.pick) { C.choose(null); go(bound(C.mode === 'above' ? over() : { ...want, d: Math.max(60, want.d) }), 1.2); } else location.hash = '#/drive'; return true; } return false;
  };
  const steer = (dt) => {
    if (!keys.size) return; const h = (k) => (keys.has(k) ? 1 : 0), v = (18 + at.d * 0.75) * dt, u = (h('e') - h('w')) * v, n = (h('s') - h('n')) * v, sn = Math.sin(want.az), cs = Math.cos(want.az); want.x += u * cs + n * sn; want.z += -u * sn + n * cs; want.az += (h('r') - h('l')) * dt * 1.3; want.el += (h('up') - h('down')) * dt * 0.8; const z = h('out') - h('in'); if (z) want.d *= Math.exp(z * dt * 1.4); bound(want);
  };

  // ---- every frame
  C.update = (dt) => {
    const q = C.trip; if (q) {
      q.t = Math.min(q.T, q.t + dt); const k = q.t / q.T, e = k * k * k * (k * (6 * k - 15) + 10), { a, b } = q; at.d = Math.exp(Math.log(a.d) + (Math.log(b.d) - Math.log(a.d)) * e);
      // the ground slides by at an even pace on the screen: most of the way is covered while the camera is high
      const w = Math.abs(b.d - a.d) > 5 ? (at.d - a.d) / (b.d - a.d) : e, m = b.d < a.d ? 1 - (1 - e) * (1 - w) * 0.6 - (1 - e) * 0.4 : e * 0.5 + w * 0.5; at.x = a.x + (b.x - a.x) * m; at.z = a.z + (b.z - a.z) * m; at.az = a.az + (b.az - a.az) * e; at.el = a.el + (b.el - a.el) * e + Math.sin(e * Math.PI) * (q.done ? 0.12 : 0);
      Object.assign(want, { x: at.x, z: at.z, d: at.d, az: at.az, el: at.el }); if (k >= 1) { C.trip = null; Object.assign(want, { x: b.x, z: b.z, d: b.d, az: b.az, el: b.el }); if (q.done) { place(dt); q.done(); return; } }
    } else { steer(dt); const k = still ? 1 : 1 - Math.exp(-dt * 11); for (const n of ['x', 'z', 'az', 'el']) at[n] += (want[n] - at[n]) * k; at.d *= Math.exp(Math.log(want.d / at.d) * k); }
    place(dt); play(dt);
  };
  // The ball goes where the pointer is on the ground; windows and signs light up under it.
  const play = (dt) => {
    const { gaze, wake } = B.u, r = c.getBoundingClientRect(); F.works.lamps.update(dt); gaze.value.w += ((mouse ? 1 : 0) - gaze.value.w) * Math.min(1, dt * 5); gaze.value.z = r.width / r.height; if (mouse) { const x = ((mouse[0] - r.left) / r.width) * 2 - 1, y = 1 - ((mouse[1] - r.top) / r.height) * 2, k = Math.min(1, dt * 2.4); gaze.value.x = x; gaze.value.y = y; wake.value.x += (x - wake.value.x) * k; wake.value.y += (y - wake.value.y) * k; }
    if (!C.ball.on) return; if (mouse && !hold?.moved && !C.trip) { const e = { clientX: mouse[0], clientY: mouse[1] }, h = clamp(C.ball.p.y - 1, 0, 20) * (at.d < 200 ? 1 : 0), p = point(e, h) ?? point(e), reach = Math.max(60, Math.min(120, at.d * 1.5)); if (p) { const dx = p[0] - at.x, dz = p[1] - at.z, l = Math.hypot(dx, dz), k = l > reach ? reach / l : 1; C.ball.aim(at.x + dx * k, at.z + dz * k); } } else if (Math.hypot(C.ball.p.x - at.x, C.ball.p.z - at.z) > 130) C.ball.start(at.x, at.z); C.ball.update(dt); if (!C.used && C.ball.way > 130) used();
    const id = at.d < 170 ? placeAt(at.x, at.z) : null; dwell = id && id !== 'lab' && !F.chart.places.has(id) ? dwell + dt : 0; if (dwell > 0.9) { dwell = 0; F.chart.places.add(id); F.chart.save(); sound.play('yes'); C.found = id; onChange(C); setTimeout(() => { if (C.found === id) { C.found = null; onChange(C); } }, 3200); }
  };
  const place = (dt) => {
    // The point looked at rides over roofs and banks when the camera is near, and lies on the ground when it is far.
    const near = 1 - step(60, 200, at.d), hy = C.trip?.done ? 3.6 : Math.min(top(at.x, at.z), 20) * near + 1.5; at.y += (hy - at.y) * (still ? 1 : 1 - Math.exp(-dt * 6));
    let el = at.el; const sn = Math.sin(at.az), cs = Math.cos(at.az), run = Math.cos(el) * at.d; if (at.d < 260) { const n = 22; for (let i = 2; i <= n; i++) { const l = (run * i) / n, h = top(at.x + sn * l, at.z + cs * l) + 2.2 - at.y; if (l > 4) el = Math.max(el, Math.min(1.35, Math.atan2(h, l))); } }
    climb += (el - at.el - climb) * (still ? 1 : 1 - Math.exp(-dt * (el - at.el > climb ? 9 : 2.5))); el = at.el + climb;
    const x = at.x + sn * Math.cos(el) * at.d, z = at.z + cs * Math.cos(el) * at.d, y = Math.max(at.y + Math.sin(el) * at.d, top(x, z) + 1.8), t = s.controls.target.set(at.x - F.gx, at.y, at.z - F.gz); cam.position.set(x - F.gx, y, z - F.gz); cam.up.set(0, 1, 0); cam.lookAt(t);
    // Moving the mouse looks about, without moving from the spot.
    const g = still || hold?.moved || C.trip ? 0 : C.mode === 'free' ? 1 : 0.22, k = 1 - Math.exp(-dt * 3.5); look.x += (look.tx * g - look.x) * k; look.y += (look.ty * g - look.y) * k; cam.rotateOnWorldAxis(UP, -look.x * 0.42); cam.rotateX(-look.y * 0.16);
    const [rx, rz] = R.here(); dots.me.position.set(rx, 5, rz); dots.me.updateMatrixWorld();
    if (way.visible && way.drawn < 1) { way.drawn = Math.min(1, way.drawn + dt * 1.8); way.geometry.setDrawRange(0, Math.floor((way.count * ease(way.drawn)) / 6) * 6); } if (shown) mark(shown);
  };
  // The air: thin and wide when the camera is high, as it is on the ground when it is low.
  // From high up, parts smaller than a few pixels are left out, and the shadows are drawn again only when they would change.
  let small = null, bare = false, wait = 0, last = [0, 0, 0];
  const thin = () => {
    const high = C.on && cam.position.y > 230, sh = s.key.shadow; if (high !== bare) { bare = high; small ??= (() => { const l = [], q = new THREE.Sphere(); for (const w of Object.values(F.worlds)) if (w !== R) w.group.traverse((o) => { if (!o.isMesh || o.isInstancedMesh) return; o.geometry.boundingSphere ?? o.geometry.computeBoundingSphere(); if (q.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld).radius < 0.8) l.push([o, o.layers.mask]); }); return l; })(); for (const [o, m] of small) o.layers.mask = high ? 0 : m; }
    const t = s.controls.target, moved = Math.abs(t.x - last[0]) + Math.abs(t.z - last[1]) + Math.abs(F.reach - last[2]) > 0.01; sh.autoUpdate = !bare; if (bare && (moved || (wait -= 1) < 0)) { sh.needsUpdate = true; wait = 8; last = [t.x, t.z, F.reach]; }
  };
  C.build = () => { C.whole ??= new Whole(F); if (C.whole.todo.length) C.whole.build(); return !C.whole.todo.length; };
  C.air = (dt) => {
    thin(); C.ball?.fade(dt);
    const g = C.whole?.group; if (!g?.visible) { if (!C.on && !F.move && (calm += dt) > 2 && !F.small) { C.whole ??= new Whole(F); if (C.whole.todo.length) { C.whole.build(); calm = 1.6; } } return; } const m = F.move, y = cam.position.y, p = m ? 1 - ease(m.t / m.T) : 1; C.k = step(26, 210, y) * p; const k = C.k, { u } = B; if (wave < 1200) wave += dt * (90 + wave * 1.6); u.wave.value.set(C.wx - F.gx, C.wz - F.gz, wave, 1);
    if (!C.on && !m) { visible(false); C.diving = false; C.k = 0; F.air(0, 46, s.controls.target); F.show(); return; } const t = s.controls.target; F.air(k, clamp(cam.position.distanceTo(t) * 0.62, 46, 330), t);
  };
  return C;
}
