// Exploring the lab on foot: W A S D or a click on the floor to move, a drag to look around, E to use what you face.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { sound } from '../lib/sound.js';
import { cursor } from '../lib/cursor.js';

const V = (...a) => new THREE.Vector3(...a), UP = V(0, 1, 0), EYE = 2.9, ARM = 1.4, caster = new THREE.Raycaster(), GROUND = new THREE.Plane(UP, 0);
const KEYS = { w: 'f', ArrowUp: 'f', s: 'b', ArrowDown: 'b', a: 'l', d: 'r', ArrowLeft: 'tl', ArrowRight: 'tr' };
export const ROBOT = { id: 'robot', t: { verb: 'Wake the robot', line: 'My ball-following robot, built from its CAD files.' }, top: V(0, 2.1, 0), centre: V(0, 0.9, 0), r: 2 };

export class Walk {
  // on: { prompt(object), use(object), start(), free() }  free() says whether walking is allowed right now
  constructor(ex, things, on) {
    Object.assign(this, { ex, stage: ex.stage, things, on, active: false, walks: 0, keys: new Set(), v: V(), to: null, by: 'mouse', on3d: null, dir: V() });
    const s = this.stage, c = s.canvas; let down = null;
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 40), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.2), transparent: true, depthWrite: false })); this.mark.rotation.x = -Math.PI / 2; this.mark.position.y = 0.03; this.mark.visible = false; s.scene.add(this.mark);
    c.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !on.free()) return; this.things.reach(s.ray(e, caster).ray); if (e.buttons) return; this.by = 'mouse'; const o = this.under(e); this.focus(o); this.cue(e, o); });
    c.addEventListener('pointerleave', () => { if (this.by === 'mouse') this.focus(null); });
    c.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; if (!on.free()) return; this.things.reach(s.ray(e, caster).ray); on.sight?.aim(caster.ray); if (this.active && !this.close && !s.tween) this.step(); }, true);
    ex.onTap = (e) => {                                     // true: handled here, so no part of the robot gets selected
      if (!on.free()) return ex.asleep; if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7) return true;
      const o = this.under(e), touch = e.pointerType !== 'mouse';
      if (o) { if (touch && this.on3d !== o) { this.by = 'touch'; this.focus(o); if (o !== ROBOT) on.approach(o); } else on.use(o); return true; }
      this.by = touch ? 'touch' : 'face'; const p = s.ray(e, caster).ray.intersectPlane(GROUND, V()); if (p && p.distanceTo(s.camera.position) < 40) this.go(p); else if (touch) this.focus(null); return true;
    };
    c.addEventListener('wheel', (e) => { if (!this.active || !on.free()) return; e.preventDefault(); if (!this.close) this.step(); this.to = null; this.v.addScaledVector(this.flat(), Math.max(-6, Math.min(6, -e.deltaY * 0.06))); this.by = 'face'; s.dirty = true; }, { passive: false });
    const typing = (e) => e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, textarea, select, dialog') || document.querySelector('dialog[open]');
    addEventListener('keydown', (e) => {
      if (s.paused || typing(e) || !on.free()) return; const k = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (k) { if (e.key.startsWith('Arrow') && e.target.closest?.('button, a, #index')) return; e.preventDefault(); e.stopPropagation(); if (!this.active || !this.close) this.step(); this.to = null; this.keys.add(k); this.fast = e.shiftKey; this.by = 'face'; s.dirty = true; return; }
      if (e.key === 'e' || e.key === 'E') { if (this.on3d) { e.preventDefault(); on.use(this.on3d); } }
    }, true);
    addEventListener('keyup', (e) => { this.keys.delete(KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]); }); addEventListener('blur', () => this.keys.clear());
  }
  // What the pointer says: the distance the robot's LiDAR would read there, or what a click does.
  cue(e, o) {
    const ray = this.stage.ray(e, caster).ray, d = this.on.sight?.aim(ray), p = ray.intersectPlane(GROUND, V()), floor = p && p.distanceTo(this.stage.camera.position) < 40;
    if (o) cursor.set('use', o.id === 'cone' ? 'The laser passes over it' : ''); else if (floor && this.walks < 3) cursor.set('go', 'Walk here'); else cursor.set(floor ? 'go' : 'look', d ? `Laser: ${d.toFixed(1)} m` : '');
  }
  under(e) { if (this.ex.pick(e)) return ROBOT; return this.things.hit(this.stage.ray(e, caster).ray); }
  focus(o) { if (o === this.on3d) return; this.on3d = o; this.things.focus(o === ROBOT ? null : o); for (const id of this.ex.rover.ids) this.ex.lit = o === ROBOT; if (o) sound.play('tick'); this.on.prompt(o); this.stage.dirty = true; }
  flat() { return this.dir.copy(this.stage.controls.target).sub(this.stage.camera.position).setY(0).normalize(); }
  // From looking at the robot to standing in the room: the point the view turns about moves to just in front of the eyes.
  step() {
    const s = this.stage, c = s.controls; if (!this.active) { this.active = true; this.on.start(); } this.close = true; s.tween = null; s.touched = true;
    const d = V().copy(c.target).sub(s.camera.position).normalize(); c.minDistance = c.maxDistance = ARM; c.minPolarAngle = 0.95; c.maxPolarAngle = 2.15; c.target.copy(s.camera.position).addScaledVector(d, ARM); c.update();
  }
  go(p) { this.walks++; if (!this.active || !this.close) this.step(); this.to = this.things.solid(p.setY(0)); this.stuck = 0; this.mark.position.set(p.x, 0.03, p.z); this.stage.dirty = true; }
  stop() { if (!this.active) return; this.active = this.close = false; this.to = null; this.keys.clear(); this.v.set(0, 0, 0); this.mark.visible = false; const c = this.stage.controls; c.minPolarAngle = 0.05; c.maxPolarAngle = 1.55; c.minDistance = 3.4; c.maxDistance = 11.5; }
  // Somebody else moves the camera for a while (to stand in front of an object, for example).
  lend(max = 34) { this.active = true; this.close = false; this.to = null; this.keys.clear(); this.v.set(0, 0, 0); this.mark.visible = false; const c = this.stage.controls; c.minPolarAngle = 0.05; c.maxPolarAngle = 1.9; c.minDistance = 0.5; c.maxDistance = max; }

  update(dt) {
    const s = this.stage; if (!this.active || !this.close) return false; const cam = s.camera.position, t = s.controls.target, k = this.keys, f = this.flat().clone(), side = V().crossVectors(f, UP), want = V();
    const turn = (k.has('tl') ? 1 : 0) - (k.has('tr') ? 1 : 0); if (turn) { const d = t.clone().sub(cam).applyAxisAngle(UP, turn * 1.7 * dt); t.copy(cam).add(d); }
    want.addScaledVector(f, (k.has('f') ? 1 : 0) - (k.has('b') ? 1 : 0)).addScaledVector(side, (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0)); if (want.lengthSq() > 0) want.normalize().multiplyScalar(this.fast ? 13 : 7.5);
    if (this.to) {
      const d = this.to.clone().sub(cam).setY(0), far = d.length(); if (far < 0.35 || this.stuck > 0.5) this.to = null; else { d.normalize(); want.copy(d).multiplyScalar(Math.min(11, 2 + far * 2.4)); const now = Math.atan2(f.x, f.z), aim = Math.atan2(d.x, d.z), gap = Math.atan2(Math.sin(aim - now), Math.cos(aim - now)); const q = t.clone().sub(cam).applyAxisAngle(UP, Math.sign(gap) * Math.min(Math.abs(gap), 1.9 * dt)); q.y += (-0.04 * ARM - q.y) * Math.min(1, dt * 2); q.setLength(ARM); t.copy(cam).add(q); }
    }
    this.v.lerp(want, still ? 1 : 1 - Math.exp(-dt * 8)); const was = cam.clone(), next = this.things.solid(cam.clone().addScaledVector(this.v, dt)); next.y = cam.y + (EYE - cam.y) * (1 - Math.exp(-dt * 3.2)); const d = next.sub(was);
    if (this.to) this.stuck = Math.hypot(d.x, d.z) < 0.6 * dt ? this.stuck + dt : 0; cam.add(d); t.add(d);
    this.mark.visible = !!this.to; if (this.to) this.mark.scale.setScalar(1 + 0.12 * Math.sin(performance.now() / 160));
    if (this.by !== 'mouse') { const d2 = this.dir.copy(t).sub(cam).normalize(), r = Math.hypot(cam.x, cam.z), toRobot = -(d2.x * cam.x + d2.z * cam.z) / Math.max(r, 0.01) / Math.hypot(d2.x, d2.z); const o = r < 8.5 && toRobot > Math.cos(0.3) ? ROBOT : this.things.facing(cam, d2); if (!(this.by === 'touch' && !o)) this.focus(o); }
    return this.v.lengthSq() > 1e-4 || !!this.to || turn !== 0 || Math.abs(d.y) > 1e-4;
  }
}
