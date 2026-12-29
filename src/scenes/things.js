// The objects in the lab that lead somewhere or explain something. Each one is a box in the hall: point at it, or walk up
// to it, and the hall's own surfaces light up in thin scan lines while it says what it offers.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { buildArm, solveIk, S as ARM } from '../models/arm.js';

const V = (...a) => new THREE.Vector3(...a), RAD = Math.PI / 180;

// at: place and turn on the floor. mid and size: the box in that frame. to: the place it opens. note: what it explains.
export const THINGS = {
  scope: { at: [-13.2, -7.5, 90], mid: [2.68, 2.98, -0.5], size: [1.6, 1.1, 1.3], verb: 'Read the scope', line: 'What is this square wave for?', near: 8,
    note: ['A PWM signal', 'This is how the Arduino talks to the motor driver. The pin is only ever on or off. The longer it stays on in each cycle, the more power the motor gets. My robot uses pins D5 and D6 for this.', 'Drawing, not a recorded signal'] },
  console: { at: [5.4, -2.4, -48], mid: [0, 1.45, 0], size: [1.8, 3, 1.1], verb: 'Read the scanner', line: 'This is how the lab looks to a flat LiDAR.',
    note: ['A room, seen in one slice', 'The yellow outline is measured, not drawn: one distance for every degree, taken at the height of the scanner on my robot. The planner gets nothing else. It never learns what the things are.', 'Measured in this 3D room, not a real one'] },
  cone: { at: [4.9, -20.6, 98], more: [[-4.6, -10.4], [-3.8, -24.8], [5.1, -9.2]], mid: [0, 0.62, 0], size: [1, 1.35, 1], verb: 'Look at the cone', line: 'My robot would drive straight into this.',
    note: ['Too low to be seen', 'The LiDAR looks out at one height, 14 cm above the floor. This cone is shorter than that, so no laser reading ever touches it. The real robot has the same blind spot with low things and thin netting.', 'A known limit of my robot'] },
  arena: { at: [0, -35.4, 0], mid: [0, 4.6, 0], size: [13.4, 9.3, 1.8], to: 'world/free', verb: 'Go outside and explore', line: 'Roll a yellow ball through the snow, and my robot follows it. The test arena is out there too.', circuit: 2 },
  control: { at: [0, -33.6, 0], mid: [0, 12.5, 0], size: [22, 3.4, 2.4], to: 'control', verb: 'Go up to the control room', line: 'Who I am, what I study and how to reach me.', circuit: 3 },
  'real-robot': { at: [-13.2, -7.5, 90], mid: [-0.4, 2.4, 0], size: [6.4, 4.9, 2.4], to: 'real-robot', verb: 'See the real robot', line: 'Photos and films of the one I built.', circuit: 3 },
  terrarover: { at: [-8.9, -17.6, 14], mid: [0, 1.7, 0], size: [8.9, 3.4, 7.5], to: 'terrarover', verb: 'Land on Mars', line: 'My six-wheeled rover drives there, in simulation.', circuit: 4 },
  'space-invaders': { at: [-11.5, -27.5, 53], mid: [0, 2.8, 0], size: [5.2, 5.7, 2.9], to: 'space-invaders', verb: 'Step into the arcade', line: 'My agent averages 684 points at this. Random play gets 152.', circuit: 4 },
  'eureka-lite': { at: [8.2, -28.4, -26], mid: [0.1, 2.6, -0.1], size: [5.7, 5.2, 2.5], to: 'eureka-lite', verb: 'Teach the hopper', line: 'Change what it is rewarded for, and see what it learns.', circuit: 5 },
  'rover-arm': { at: [8.7, -14.2, -12], mid: [0, 3.2, 0], size: [5.6, 6.4, 5.6], to: 'rover-arm', verb: 'Work the arm', line: 'It is reaching for your pointer, with maths I derived by hand.', circuit: 5 },
  'object-seeking-robot': { at: [12, -4.2, -62], mid: [0, 2.6, -0.1], size: [4.9, 5.2, 3.7], to: 'object-seeking-robot', verb: 'Send a robot to find this', line: 'In simulation, mine found this hydrant by itself.', circuit: 5 },
};
const frame = (x, z, turn, [mx, my, mz], size) => new THREE.Matrix4().makeTranslation(x, 0, z).multiply(new THREE.Matrix4().makeRotationY(turn * RAD)).multiply(new THREE.Matrix4().makeTranslation(mx, my, mz)).multiply(new THREE.Matrix4().makeScale(...size));

export class Things {
  constructor(hall, stage) {
    this.hall = hall; this.stage = stage; this.items = []; this.on = null; this.k = 0; this.shown = null;
    for (const [id, t] of Object.entries(THINGS)) for (const [x, z] of [[t.at[0], t.at[1]], ...(t.more ?? [])]) {
      const m = frame(x, z, t.at[2], t.mid, t.size), inv = m.clone().invert(), c = V(0, 0, 0).applyMatrix4(m);
      this.items.push({ id, t, m, inv, centre: c, top: V(0, 0.5, 0).applyMatrix4(m), r: Math.max(t.size[0], t.size[2]) / 2, volume: t.size[0] * t.size[1] * t.size[2] });
    }
    this.local = new THREE.Ray(); this.cube = new THREE.Box3(V(-0.5, -0.5, -0.5), V(0.5, 0.5, 0.5)); this.p = V();
    this.screens(); this.arm();
  }
  // The object under a ray. Small things win over the large ones that hold them.
  hit(ray) {
    let best = null; for (const o of this.items) { this.local.copy(ray).applyMatrix4(o.inv); if (!this.local.intersectBox(this.cube, this.p)) continue; const d = this.p.applyMatrix4(o.m).distanceTo(ray.origin) + o.volume * 0.004 - (o.t.note ? 2 : 0); if (o.t.near && d > o.t.near - 2) continue; if (!best || d < best.d) best = { o, d }; }
    return best?.o ?? null;
  }
  // The object that a walking visitor is facing.
  facing(eye, dir) {
    let best = null; for (const o of this.items) { this.p.copy(o.centre).sub(eye); const d = this.p.length(); if (o.t.note && this.p.dot(dir) / d < Math.cos(0.2 + 0.5 / d)) continue; const a = this.p.setY(0).normalize().dot(V(dir.x, 0, dir.z).normalize()), reach = o.t.near ?? (o.id === 'arena' || o.id === 'control' ? 26 : 12 + o.r); if (d > reach || a < Math.cos(Math.atan2(o.r + 0.6, d) * 0.8 + 0.12)) continue; if (o.id === 'control' && dir.y < 0.12) continue; const s = d * 0.05 - a * 3 + o.volume * 0.0004; if (!best || s < best.s) best = { o, s }; }
    return best?.o ?? null;
  }
  // Keeps a visitor out of the furniture. Returns the corrected place.
  solid(p) {
    const r = Math.hypot(p.x, p.z), keep = 3.4; if (r < keep) { p.x *= keep / Math.max(r, 0.01); p.z *= keep / Math.max(r, 0.01); }
    for (const o of this.items) { if (o.t.near || o.id === 'control') continue; const [w, , d] = o.t.size, q = this.p.copy(p).setY(o.centre.y).applyMatrix4(o.inv), px = (0.5 - Math.abs(q.x)) * w + 0.7, pz = (0.5 - Math.abs(q.z)) * d + 0.7; if (px <= 0 || pz <= 0) continue; if (px < pz) q.x += (Math.sign(q.x) || 1) * (px / w); else q.z += (Math.sign(q.z) || 1) * (pz / d); q.applyMatrix4(o.m); p.x = q.x; p.z = q.z; }
    p.x = Math.max(-12.4, Math.min(12.4, p.x)); p.z = Math.max(-31.5, Math.min(11.8, p.z)); return p;
  }
  focus(o) { if (o === this.on) return false; this.on = o; if (o) { this.shown = o; const { u } = this.hall; u.pickBox.value.copy(o.inv); this.wake(o.id); } this.stage.dirty = true; return true; }

  // ---- monitors that start to play when somebody looks at them
  screens() {
    const chain = (...steps) => { const g = new THREE.Group(); let o = g; steps.forEach(([x, y, z, turn = 0, tilt = 0], i) => { if (i) { const n = new THREE.Group(); o.add(n); o = n; } o.position.set(x, y, z); o.rotation.set(tilt * RAD, turn * RAD, 0, 'YXZ'); }); this.hall.group.add(g); return o; };
    this.films = {}; const film = (id, src, w, h, places) => {
      const video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'none' }), tex = new THREE.VideoTexture(video); tex.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.5, 1.5, 1.5), transparent: true, opacity: 0 });
      for (const p of places) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.z = 0.012; m.visible = false; chain(...p).add(m); }
      video.addEventListener('loadedmetadata', () => { const k = video.videoWidth / video.videoHeight / (w / h); tex.repeat.set(Math.min(1, 1 / k), Math.min(1, k)); tex.offset.set((1 - tex.repeat.x) / 2, (1 - tex.repeat.y) / 2); });
      this.films[id] = { video, src, mat, k: 0, meshes: [] }; this.hall.group.traverse((o) => { if (o.material === mat) this.films[id].meshes.push(o); });
    };
    const cab = (x, z, t) => [[x, 0, z, t], [0, 0, 0, -90], [0.445, 3.69, 0, 90, -13]];
    film('space-invaders', 'assets/space-invaders.mp4', 1.3, 1.24, [cab(-10.6, -28.6, 48), cab(-12.4, -26.4, 58)]);
    film('object-seeking-robot', 'assets/yolo.mp4', 2.5, 1.5, [[[12, 0, -4.2, -62], [0.2, 4.2, -1.5]]]);
    film('real-robot', 'assets/ball-follower.mp4', 2.0, 1.2, [[[-13.2, 0, -7.5, 90], [0.75, 3.75, -0.6, -8]]]);
  }
  wake(id) { const f = this.films[id]; if (!f || still || navigator.connection?.saveData) return; if (!f.video.src) f.video.src = f.src; f.video.play().catch(() => {}); }

  // ---- the arm is alive: its hand reaches for the pointer, using the same formula as in its own world
  arm() {
    const a = (this.robot = buildArm()), k = (this.armK = 0.24); a.g.scale.setScalar(k); a.g.position.set(8.7, 1.5, -14.2); a.g.rotation.y = 205 * RAD - 12 * RAD; this.stage.scene.add(a.g);
    a.g.traverse((o) => { if (o.isMesh) { o.castShadow = false; if (o.material.color.r > 0.6 && o.material.color.b > 0.5) o.material.color.set('#e0a21a'); } }); a.g.updateMatrixWorld(true); this.armInv = a.g.matrixWorld.clone().invert();
    this.q = [0.4, 0.2, 1.2, 0.5]; a.pose(this.q); this.aim = V(-0.3, 0.05, 0.28); this.wish = V(-0.3, 0.05, 0.28); this.busy = 0;
  }
  reach(ray) {
    const a = this.robot.g.position, n = this.stage.camera.position.clone().sub(a).setY(0).normalize(), plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, a.clone().addScaledVector(n, 2.4)), p = ray.intersectPlane(plane, V()); if (!p) return;
    p.applyMatrix4(this.armInv).multiplyScalar(1 / ARM); const x = p.x, y = -p.z, z = Math.max(0.08, Math.min(0.48, p.y)), r = Math.hypot(x, y) || 1e-3, rr = Math.max(0.24, Math.min(0.52, r)); this.wish.set((x / r) * rr, (y / r) * rr, z); this.busy = 3;
  }

  update(dt, t) {
    let busy = false; const u = this.hall.u, k = still ? 1 : 1 - Math.exp(-dt * 7), want = this.on ? 1 : 0;
    if (Math.abs(want - this.k) > 0.004) { this.k += (want - this.k) * k; busy = true; } else this.k = want; u.pickOn.value = this.k; u.clock.value = t; if (this.k > 0.02 && !still) busy = true;
    for (const [id, f] of Object.entries(this.films)) { const on = this.on?.id === id && f.video.readyState > 2 ? 1 : 0; if (Math.abs(on - f.k) > 0.01) { f.k += (on - f.k) * (1 - Math.exp(-dt * 5)); busy = true; } else { f.k = on; if (!on && !f.video.paused && this.on?.id !== id) f.video.pause(); } f.mat.opacity = f.k; for (const m of f.meshes) m.visible = f.k > 0.02; if (f.k > 0.02) busy = true; }
    this.busy -= dt; if (this.busy <= 0 && !still) this.wish.set(0.36 * Math.cos(2.6 + Math.sin(t * 0.21) * 0.7), 0.36 * Math.sin(2.6 + Math.sin(t * 0.21) * 0.7), 0.27 + Math.sin(t * 0.34) * 0.1);
    this.aim.lerp(this.wish, 1 - Math.exp(-dt * 3.5)); const goal = solveIk(this.aim.x, this.aim.y, this.aim.z);
    if (goal && !still) { this.q = this.q.map((v, i) => { const d = i ? goal[i] - v : Math.atan2(Math.sin(goal[i] - v), Math.cos(goal[i] - v)); return v + Math.sign(d) * Math.min(Math.abs(d), 2.4 * dt, Math.abs(d) * 6 * dt + 0.0005); }); this.robot.pose(this.q); }
    return busy;
  }
}
