// Race my planner: steel walls rise out of an avenue and make a course that is new every day. The visitor drives it by hand
// while a ghost shows how the robot's own 18-curve planner drove the same course, at the same top speed.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { still } from '../lib/stage.js';
import { sound } from '../lib/sound.js';
import { today, touches, daySeed, LENGTH, HALF, WALL, START, STEP } from '../sim/course.js';
import { AVENUES } from './land.js';

export const PACE = 7;                                 // the race runs this much faster than the real robot would
const AX = AVENUES[2], AZ = -122, HIGH = 1.75, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const clock = (t) => t.toFixed(2);
const store = { get: () => { try { return JSON.parse(localStorage.getItem('race') ?? 'null'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('race', JSON.stringify(v)); } catch { /* private window */ } } };
// course coordinates (metres, x along the avenue) to the land (units, north is -z)
export const toLand = (x, y) => [AX - y * 10, AZ - x * 10];
export const toCourse = (gx, gz) => [(AZ - gz) / 10, (AX - gx) / 10];

export class Race {
  constructor(F, rover, { onChange }) { this.F = F; this.rover = rover; this.onChange = onChange; this.state = null; this.k = 0; this.seed = daySeed(); this.job = today(this.seed); this.plan = null; this.t = 0; this.bumps = 0; }
  // A little of the planner's run at a time, so that driving stays smooth meanwhile.
  think(ms) { if (this.plan) return true; const end = performance.now() + ms; do { const r = this.job.next(); if (r.done) { this.plan = r.value; return true; } } while (performance.now() < end); return false; }

  build() {
    if (this.group) return; const { works } = this.F, g = (this.group = new THREE.Group()); works.group.add(g); const boxes = this.plan.boxes, parts = [];
    const n = 32, len = (LENGTH + 2.4) / n; for (const s of [1, -1]) for (let i = 0; i < n; i++) parts.push({ x: -1.2 + (i + 0.5) * len, y: s * (HALF + WALL), hx: len / 2 - 0.012, hy: WALL, h: 1.5, rail: true }); for (const b of boxes) parts.push({ ...b, h: HIGH + 0.25 });
    this.parts = parts; const body = new THREE.MeshStandardMaterial({ color: '#39424f', roughness: 0.62, metalness: 0.35 }); this.F.blocks.dress(body, true, 'prop');
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); this.steel = new THREE.InstancedMesh(box, body, parts.length); this.steel.castShadow = this.steel.receiveShadow = true;
    this.edge = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: '#ffffff' }), parts.length); const c = new THREE.Color(); parts.forEach((p, i) => { this.edge.setColorAt(i, c.set(p.rail ? '#ffc93c' : '#ff6a3a').multiplyScalar(p.rail ? 1.2 : 1.5)); });
    // start and finish lines
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const x = cv.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 2 ? '#e6edf3' : '#14181f'; x.fillRect(i * 16, j * 16, 16, 16); } const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    this.lines = [0, LENGTH].map((d) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 20, 3.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, transparent: true, polygonOffset: true, polygonOffsetFactor: -4 })); const [a, b] = toLand(d, 0); m.position.set(a, 0.07, b); m.receiveShadow = true; g.add(m); return m; });
    for (const m of [this.steel, this.edge]) { m.frustumCulled = false; g.add(m); }
    // the ghost: the robot's own shape, drawn only as light on its edges
    const inv = this.rover.root.matrixWorld.clone().invert(), list = []; this.rover.root.traverse((o) => { if (!o.isMesh || !o.geometry.attributes.normal) return; let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); else { const t = q.attributes[k], f = new Float32Array(t.count * 3); for (let i = 0; i < t.count; i++) { f[i * 3] = t.getX(i); f[i * 3 + 1] = t.getY(i); f[i * 3 + 2] = t.getZ(i); } q.setAttribute(k, new THREE.BufferAttribute(f, 3)); } list.push(q.applyMatrix4(M.multiplyMatrices(inv, o.matrixWorld))); });
    this.ghost = new THREE.Mesh(mergeGeometries(list), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: (this.gk = { value: 0 }) }, vertexShader: 'varying vec3 n, v; varying float y; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -p.xyz; y = position.y; gl_Position = projectionMatrix * p; }', fragmentShader: 'varying vec3 n, v; varying float y; uniform float k; void main(){ float f = 1. - abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(vec3(1., .78, .2) * (.05 + .55 * f * f * f) * k, 1.); }' }));
    this.ghost.renderOrder = 6; g.add(this.ghost); this.rise();
  }
  // Each wall comes up a little after the one before it.
  rise() {
    const k = this.k; this.parts.forEach((p, i) => { const w = Math.max(0, Math.min(1, k * 2.2 - (p.x / LENGTH) * 1.2)), e = w * w * (3 - 2 * w), h = p.h, y = -h - 0.2 + (h + 0.2) * e, [x, z] = toLand(p.x, p.y), on = e > 0.001 ? 1 : 0; Q.identity();
      this.steel.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), Q, new THREE.Vector3(p.hy * 20 * on, h * on, p.hx * 20 * on))); this.edge.setMatrixAt(i, M.compose(new THREE.Vector3(x, y + h - 0.02, z), Q, new THREE.Vector3((p.rail ? 0.22 : p.hy * 20 + 0.03) * on, 0.09 * on, (p.rail ? p.hx * 20 - 0.5 : p.hx * 20 + 0.03) * on))); });
    this.steel.instanceMatrix.needsUpdate = this.edge.instanceMatrix.needsUpdate = true; this.group.visible = k > 0.001; for (const l of this.lines) l.material.opacity = Math.min(1, k * 3);
  }
  // Height of a raised wall at a point of the land.
  high(gx, gz) { if (!this.state || this.k < 0.5) return 0; const [x, y] = toCourse(gx, gz); if (x < -1.2 || x > LENGTH + 1.2 || Math.abs(y) > HALF + 2 * WALL) return 0; if (Math.abs(y) > HALF) return 1.5; for (const b of this.plan.boxes) if (Math.abs(x - b.x) < b.hx && Math.abs(y - b.y) < b.hy) return HIGH + 0.25; return 0; }
  hits(car) { return touches(car, this.plan.boxes); }

  get active() { return !!this.state; }
  get driving() { return this.state === 'go' || this.state === 'end'; }
  get ghostTime() { return (this.plan.path.length - 1) * STEP / PACE; }
  start() { this.state = 'wait'; this.t = 0; this.bumps = 0; this.best = null; this.said = 9; this.F.works.cones.mesh.visible = false; this.tell(); }
  stop() { if (!this.state) return; this.state = null; this.F.works.cones.mesh.visible = true; if (this.gk) this.gk.value = 0; this.tell(); }
  tell(more = {}) { this.onChange?.({ state: this.state, ...more }); }
  // Moves the walls, the countdown and the ghost. pose: the robot in course coordinates.
  update(dt, pose) {
    if (!this.state) { if (this.k > 0) { this.k = still ? 0 : Math.max(0, this.k - dt * 1.6); this.rise(); return true; } return false; }
    if (this.state === 'wait') { if (!this.think(14)) return true; this.build(); this.state = 'count'; this.t = still ? -1.2 : -3; }
    if (this.k < 1) { this.k = still ? 1 : Math.min(1, this.k + dt * 0.5); this.rise(); }
    if (this.state !== 'end') this.t += dt;
    if (this.state === 'count') { const n = Math.ceil(-this.t); if (n !== this.said && n > 0) { this.said = n; sound.play('tick'); this.tell({ count: n }); } if (this.t >= 0) { this.state = 'go'; sound.play('yes'); this.tell({ count: 0 }); } }
    this.gt = this.state === 'end' ? (this.gt ?? 0) + dt : Math.max(0, this.t); const { path } = this.plan, f = Math.min(path.length - 1.001, (this.gt * PACE) / STEP), i = Math.floor(f), a = path[i], b = path[i + 1], u = f - i, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u, [gx, gz] = toLand(x, y);
    this.ghost.position.set(gx, 0, gz); this.ghost.rotation.y = Math.PI / 2 + a[2]; const near = pose ? Math.hypot(pose[0] - x, pose[1] - y) : 9; this.gk.value += ((x >= LENGTH - 0.05 ? 0 : 0.35 + 0.65 * Math.min(1, near / 0.5)) - this.gk.value) * Math.min(1, dt * 6);
    if (this.state === 'go') {
      if (pose[0] >= LENGTH) this.finish(); else { let j = Math.min(path.length - 1, Math.max(0, i)); while (j > 0 && path[j][0] > pose[0]) j--; while (j < path.length - 1 && path[j][0] < pose[0]) j++; this.gap = this.t - (j * STEP) / PACE; if ((this.beat = (this.beat ?? 0) + dt) > 0.05) { this.beat = 0; this.tell({ t: clock(this.t), gap: pose[0] > 0.6 ? this.gap : null }); } }
    }
    return true;
  }
  finish() {
    const t = this.t, g = this.ghostTime, was = store.get(), same = was?.day === this.seed, best = same ? Math.min(was.best, t) : t; store.set({ day: this.seed, best, runs: (same ? was.runs : 0) + 1 }); this.state = 'end'; this.gt = t; sound.play(t < g ? 'yes' : 'stop');
    this.tell({ t: clock(t), won: t < g, by: clock(Math.abs(t - g)), planner: clock(g), best: clock(best), record: !same || t < was.best, runs: (same ? was.runs : 0) + 1, bumps: this.bumps });
  }
}
export const startPose = () => [...toLand(START, 0), Math.PI / 2];
export const slab = (pose) => toCourse(...pose);
