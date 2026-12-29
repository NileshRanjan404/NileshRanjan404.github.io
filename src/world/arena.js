// The test arena. Three ways to use it: get in the robot's way, lead it with a ball, or drive it yourself.
// The planner, tracker and camera code are the same ones the text page uses, ported from the real robot.
import * as THREE from 'three';
import { still, snapshot } from '../lib/stage.js';
import { buildRover, compact } from '../models/rover.js';
import { AvoidSim } from '../sim/avoid.js';
import { FollowSim } from '../sim/follow.js';
import { Car, Room } from '../sim/world.js';
import { findBall } from '../sim/vision.js';
import { arcPose } from '../sim/planner.js';
import { explain, scores, curve } from '../sim/explain.js';
import { ROBOT } from '../sim/config.js';
import { Cloud, Curves, place, ring } from '../scenes/room.js';
import { Think, STAGES } from './think.js';
import { sound } from '../lib/sound.js';
import { std, mesh, beacon, rgb, shade, bank } from './field.js';
import { step } from './kit.js';

const STEEL = rgb('#27303f'), TURN = Math.PI * 2, VW = 320, VH = 240;
const rim = (hx, hz) => (x, z, b) => {
  const out = Math.max(Math.abs(x) - hx, Math.abs(z) - hz);
  if (out < 0) return [-0.04, shade(STEEL, 0.94 + b.q * 0.12), 0];
  return bank(out, x, z, z > hz ? 0.3 : 1);      // low towards the visitor so that the view stays open
};
export const lands = { avoid: rim(32, 21), ball: rim(36, 25), drive: rim(32, 21) };

export function arena(F, cad) {
  const group = new THREE.Group(), rover = compact(buildRover(cad)), { u } = F.blocks, ranges = new Float32Array(360); group.add(rover.root);
  const cloud = new Cloud(group, 400, { wall: [1, 0.76, 0.2], box: [1, 0.36, 0.2], fan: '#ffb91a', glow: 0.1 }), curves = new Curves(group), think = new Think(group);
  // a steel test block: pressed panel, bolts and a warning stripe. Only its edges glow when the laser finds it.
  const face = (glow) => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = glow ? '#120a02' : '#c4c8ce'; g.fillRect(0, 0, 256, 256);
    if (glow) { g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(5, 5, 246, 246); g.strokeStyle = '#3a3a3a'; g.lineWidth = 3; g.strokeRect(30, 30, 196, 146); }
    else { for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},.05)`; g.fillRect(Math.random() * 256, Math.random() * 256, 4 + Math.random() * 40, 1); } g.strokeStyle = '#6d747e'; g.lineWidth = 10; g.strokeRect(5, 5, 246, 246); g.fillStyle = '#aeb3bb'; g.fillRect(30, 30, 196, 146); g.strokeStyle = '#39424f'; g.lineWidth = 3; g.strokeRect(30, 30, 196, 146); g.strokeStyle = '#5a6576'; g.lineWidth = 8; g.beginPath(); g.moveTo(40, 166); g.lineTo(216, 40); g.stroke(); g.fillStyle = '#39424f'; for (const x of [18, 238]) for (const y of [18, 102, 188]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
      g.save(); g.beginPath(); g.rect(10, 202, 236, 36); g.clip(); g.fillStyle = '#e3aa1c'; g.fillRect(0, 200, 256, 40); g.fillStyle = '#1b2029'; for (let x = -40; x < 280; x += 44) { g.beginPath(); g.moveTo(x, 240); g.lineTo(x + 22, 240); g.lineTo(x + 58, 200); g.lineTo(x + 36, 200); g.fill(); } g.restore(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const obstacles = std('#d9dce1', 0.62, 0.1, { map: face(false), emissiveMap: face(true) }), box = new THREE.BoxGeometry(3.2, 3, 3.2), meshes = new Map(), pick = ring(group, 2.7, '#ffd43b', 0.8), goal = beacon('#ffc21a', 1.2, 7);
  { const first = mesh(box, obstacles, [0, 0, 0], group); first.visible = false; } // so that its shader is built before the first block rises
  group.add(goal); const ball = mesh(new THREE.SphereGeometry(0.35, 32, 20), std('#ffc400', 0.45, 0, { emissive: '#ffb000', emissiveIntensity: 0.8 }), [0, 0.35, 0], group), halo = ring(group, 0.95, '#ffd43b', 0.55), guess = ring(group, 0.62, '#6fd3a2', 0.95);
  const eye = new THREE.PerspectiveCamera((2 * Math.atan(Math.tan((ROBOT.hfov * Math.PI) / 360) * (VH / VW)) * 180) / Math.PI, VW / VH, 0.12, 90); eye.position.set(2.06, 0.93, 0); eye.rotation.y = -Math.PI / 2; rover.root.add(eye);
  const view = document.createElement('canvas'); view.width = VW; view.height = VH; view.setAttribute('role', 'img'); view.setAttribute('aria-label', "Picture from the robot's camera, with the detected ball circled"); const pic = view.getContext('2d'), mask = new Uint8Array(VW * VH);
  const W = { id: 'arena', group, land: lands.avoid, title: 'Test arena', view: { from: [-10, 41, 47], target: [0, 0, 1], wide: 2.05, min: 9, tall: [-74, 98, 1] }, mode: 'avoid', lights: false, playing: !still, sight: 0 };
  const DIM = { power: 1.7, hemi: 0.55, wall: 0.1 }; W.sky = { ...DIM };
  const MARKER = {}, V3 = (...a) => new THREE.Vector3(...a); let sim, rolled = 0, beam = 0, clock = 1, selected = null, following = false, keys = new Set();

  // ---- drive it yourself
  class Drive {
    constructor() { this.room = new Room(3.2, 2.1); this.car = new Car(-2.6, -1.4, 0.4); this.hits = 0; this.score = 0; this.t = 0; this.room.boxes = []; this.scatter(5); this.next(); }
    free(x, y, d) { return Math.hypot(x - this.car.x, y - this.car.y) > d && this.room.boxes.every((b) => Math.hypot(b.x - x, b.y - y) > 0.75); }
    scatter(n) { for (let i = 0; i < 200 && this.room.boxes.length < n; i++) { const x = (Math.random() - 0.5) * 5, y = (Math.random() - 0.5) * 2.9; if (this.free(x, y, 0.9) && (!this.goal || Math.hypot(this.goal[0] - x, this.goal[1] - y) > 0.7)) this.room.boxes.push({ x, y, yaw: 0, hx: 0.16, hy: 0.16 }); } }
    next() { for (let i = 0; i < 300; i++) { const x = (Math.random() - 0.5) * 5.2, y = (Math.random() - 0.5) * 3.1; if (this.free(x, y, i < 200 ? 2 : 1)) { this.goal = [x, y]; return; } } }
    step(dt) {
      this.t += dt; const c = this.car, f = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0), s = (keys.has('left') ? 1 : 0) - (keys.has('right') ? 1 : 0), was = { ...c };
      c.step(dt, f * (f < 0 ? 0.45 : 0.77), s * ROBOT.maxSteer); c.step(dt, f * (f < 0 ? 0.45 : 0.77), s * ROBOT.maxSteer); // twice the clock: it feels right at this size
      if (this.room.collides(c, 0.01)) { if (Math.abs(was.v) > 0.12) this.hits++; Object.assign(c, was); c.v = -was.v * 0.35; if (Math.abs(c.v) < 0.05) c.v = 0; this.bump = 1; }
      this.bump = Math.max(0, (this.bump ?? 0) - dt * 3); if (Math.hypot(c.x + 0.08 * Math.cos(c.yaw) - this.goal[0], c.y + 0.08 * Math.sin(c.yaw) - this.goal[1]) < 0.22) { this.score++; this.won = 1.6; this.next(); this.scatter(Math.min(9, 5 + this.score)); }
      this.won = Math.max(0, (this.won ?? 0) - dt);
    }
  }

  // ---- thinking out loud: a strip of six steps under the picture, each one a button
  const strip = document.createElement('div'); strip.className = 'think'; strip.hidden = true; strip.innerHTML = '<p aria-live="polite"></p><ol></ol>'; F.stage.host.append(strip);
  STAGES.forEach(([name], i) => { const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.addEventListener('click', () => { if (!think.on) return; think.go(i); hold = true; steps(); F.stage.dirty = true; }); li.append(b); strip.querySelector('ol').append(li); });
  let hold = false, was = -2, more = false; const steps = () => { const on = think.on; strip.hidden = !on; if (!on) { was = -2; return; } if (was === think.i) return; was = think.i; W.cine?.(was); strip.querySelector('p').textContent = think.say(); if (think.i < 2) W.curve = null; W.changed?.(); [...strip.querySelectorAll('button')].forEach((b, i) => { b.className = i < was ? 'past' : i === was ? 'now' : ''; b.style.setProperty('--secs', `${STAGES[i][1]}s`); if (i === was) { b.setAttribute('aria-current', 'step'); b.closest('ol').scrollLeft = b.parentElement.offsetLeft - 90; } else b.removeAttribute('aria-current'); }); };
  // Looking at one curve stops the clock, so that its numbers hold still.
  W.inspect = (n) => { W.curve = n == null ? null : (n + 18) % 18; if (n != null) { if (think.on) hold = true; else W.playing = false; sound.play('tick'); } F.stage.dirty = true; W.changed?.(); };
  W.think = (on) => { W.curve = null; if (on) { W.playing = true; hold = false; think.start(sim); if (W.look === 'wide') W.eye('near'); } else { think.stop(); if (W.look === 'near') W.eye('wide'); } steps(); W.changed?.(); };
  // ---- camera: the whole arena, just behind the robot, or straight down
  W.eye = (look) => { W.look = look; const s = F.stage; if (look === 'follow') { W.chase(true); return; } following = false; s.chase = null; if (look === 'wide') { F.home(); W.changed?.(); return; } const w = s.host.clientWidth, narrow = w < 700; s.touched = true;
    if (look === 'above') s.look(new THREE.Vector3(narrow ? 0 : 11, narrow ? 122 : 84, narrow ? 14.5 : 0.5), new THREE.Vector3(narrow ? 0 : 11, 0, narrow ? 14 : 0), 1.1); else { const c = sim.car, t = at(), a = Math.atan2(sim.target[1] - c.y, sim.target[0] - c.x), k = narrow ? 1.5 : 1; t.x += Math.cos(a) * 4; t.z -= Math.sin(a) * 4; s.look(new THREE.Vector3(t.x - Math.cos(a - 0.5) * 20 * k, 19 * k, t.z + Math.sin(a - 0.5) * 20 * k), t, 1.2); } W.changed?.(); };
  const lit = () => { W.sky = W.lights ? {} : { ...DIM }; if (F.world === W && !F.move) F.light(W.sky); };
  W.set = (mode) => {
    think.stop(); steps(); W.curve = null; W.look = 'wide'; W.mode = mode; selected = null; rolled = 0; clock = 1; F.stage.chase = null; following = false; keys.clear();
    sim = W.sim = mode === 'avoid' ? new AvoidSim() : mode === 'ball' ? new FollowSim() : new Drive(); if (mode === 'ball') sim.room = new Room(3.6, 2.5);
    for (const [, m] of meshes) group.remove(m); meshes.clear();
    ball.visible = halo.visible = mode === 'ball'; guess.visible = false; goal.visible = mode !== 'ball'; W.land = lands[mode]; W.eyeOn = mode === 'ball';
    if (F.world === W && !F.move) { F.reshape(W.land, sim.car.x * 10, -sim.car.y * 10); if (F.stage.touched) F.home(); }
    if (mode === 'drive') W.chase(true); W.changed?.();
  };
  W.chase = (on) => {
    following = on; const s = F.stage; s.chase = null; if (!on) { F.home(); return; } if (!sim || F.world !== W || F.move) { return; }
    const c = sim.car, t = at(), back = new THREE.Vector3(-Math.cos(c.yaw) * 15, 9.5, Math.sin(c.yaw) * 15); s.touched = true; s.look(back.add(t), t, 0.9); s.chase = at; W.changed?.();
  };
  const at = () => { const [x, y] = sim.car.toWorld(0.15, 0); return new THREE.Vector3(x * 10, 0.8, -y * 10); };
  // While somebody drives across the land the arena is empty: there is only one robot, and it is outside.
  const crew = (on) => { for (const m of meshes.values()) m.visible = on; rover.root.visible = cloud.points.visible = cloud.spin.visible = curves.mesh.visible = goal.visible = on; if (!on) ball.visible = halo.visible = guess.visible = pick.visible = false; };
  W.start = () => { if (!sim) W.set('avoid'); crew(true); ball.visible = halo.visible = W.mode === 'ball'; goal.visible = W.mode !== 'ball'; lit(); if (W.mode === 'drive') W.want = true; W.first = (!W.shown || !!W.scene) && W.mode === 'avoid'; if (W.scene) W.playing = false; W.shown = true; }; W.stop = () => { W.cine = null; W.spots.el.hidden = true; think.stop(); steps(); u.sight.value = 0; keys.clear(); W.want = false; following = false; crew(false); };
  // The robot that drove in is the one that runs the test, from where it stands.
  W.pose = (p) => { if (!p || W.mode === 'ball') return; const { car } = sim, x = Math.max(-2.7, Math.min(2.7, p.x / 10)), y = Math.max(-1.6, Math.min(1.6, -p.z / 10)); if (sim.room.boxes.some((b) => Math.hypot(b.x - x, b.y - y) < 0.5)) sim.room.boxes = sim.room.boxes.filter((b) => Math.hypot(b.x - x, b.y - y) >= 0.5); Object.assign(car, { x, y, yaw: p.yaw, v: 0, steer: 0 }); sim.think?.(); };
  W.out = () => ({ x: sim.car.x * 10, z: -sim.car.y * 10, yaw: sim.car.yaw });
  // The short film "The lab thinks" (show.js) uses this very arena, with three blocks set in the robot's way. The planner does the rest.
  W.stage = (onStep, onMove) => {
    const c = sim.car; sim.room.boxes = []; c.v = 0; for (const [ahead, left] of [[0.51, 0.37], [1.06, -0.49], [1.69, -0.13]]) sim.addBox(...c.toWorld(ahead, left), c.yaw + 0.15); sim.aim(...c.toWorld(2.5, -0.48)); sim.think(); W.look = 'film'; F.stage.touched = true; F.want = 0; W.changed?.();
    const o = [c.x * 10, -c.y * 10], [fx, fz] = [Math.cos(c.yaw), -Math.sin(c.yaw)], at = ([right, up, back]) => V3(o[0] - fz * right - fx * back, up, o[1] + fx * right - fz * back), shot = (f, t, s) => F.stage.look(at(f), at(t), s), SHOTS = [[[-15, 14, 17], [0, 0, -9]], [[1.5, 7.5, 13], [0, -1.2, -6]], [[12, 13, 9], [1, -1, -5]], [[9, 13, 8], [1.5, -0.5, -7]], [[-4, 7.5, 12], [1, 0, -8]]];
    W.cine = (i) => { onStep(i); if (i < 5) shot(...SHOTS[i], still ? 0 : STAGES[i][1] / 1.3); else { W.chase(true); onMove(); } }; W.playing = true; hold = false; think.start(sim); steps();
  };
  W.unstage = () => { if (!W.cine) return; W.cine = null; F.want = 1; W.look = 'wide'; if (think.on) W.think(false); W.eye('wide'); };
  W.toggleLights = () => { W.lights = !W.lights; lit(); W.changed?.(); };

  const sync = (dt) => {
    const { boxes } = sim.room;
    for (const [b, m] of meshes) if (!boxes.includes(b)) { group.remove(m); meshes.delete(b); }
    for (const b of boxes) { let m = meshes.get(b); if (!m) { m = mesh(box, obstacles.clone(), [0, still ? 1.5 : -1.6, 0], group); meshes.set(b, m); } const y = m.position.y; place(m, b.x, b.y, b.yaw, y + (1.5 - y) * (still ? 1 : 1 - Math.exp(-dt * 7))); }
  };
  const lightBox = (m, seen, dt) => { const e = m.material, k = W.lights ? 0 : seen ? 1 : 0; e.userData.k = (e.userData.k ?? 0) + (k - (e.userData.k ?? 0)) * Math.min(1, dt * 6); e.emissive.set('#ff9a1f'); e.emissiveIntensity = e.userData.k * 1.5; };

  W.update = (dt) => {
    if (!sim) W.set('avoid'); if (W.want) { W.want = false; W.chase(true); }
    const { car } = sim, was = car.v;
    // The first visitor gets one decision explained as soon as the arena has risen.
    if (W.mode !== 'avoid') W.first = false; tag();
    if (W.first && !F.move && !F.blocks.busy) { W.first = false; if (W.scene) { W.scene(); W.scene = null; } else W.think(true); }
    let run = W.playing || W.mode !== 'avoid'; if (think.on) { think.pace = W.cine ? 1.3 : 1; const s = think.t + dt >= STAGES[think.i][1] && hold && think.i < 5 ? 'hold' : think.update(dt); steps(); run = s === 'drive'; if (s === 'done' && W.cine) { think.stop(); steps(); W.playing = true; } else if (s === 'done') { hold = false; if (think.rounds % 3) { think.start(sim); if (W.look === 'near') W.eye('near'); } else W.think(false); } if (s === 'hold') beam = think.i === 0 ? think.sweep * TURN : (beam + dt * 2.4) % TURN; }
    if (run) { sim.step(dt); rolled += ((was + car.v) / 2) * 10 * dt * (W.mode === 'drive' ? 2 : 1); beam = (beam + dt * (W.lights ? 9 : 4.6)) % TURN; }
    if (W.mode === 'drive') { const [x, y] = car.toWorld(ROBOT.laserX, 0); sim.scan = sim.room.scan(car, 360); void x; void y; } if (W.mode === 'ball') sim.scan = sim.room.scan(car, 360);
    place(rover.root, car.x, car.y, car.yaw); u.body.value.set(car.x * 10, -car.y * 10, car.yaw, 1); rover.pose(car.steer, rolled); sync(dt);
    const [ox, oy] = car.toWorld(ROBOT.laserX, 0); for (let i = 0; i < 360; i++) ranges[i] = sim.room.ray(ox, oy, (i * Math.PI) / 180)[0] * 10;
    const facing = (((car.yaw + beam) % TURN) + TURN) % TURN; F.blocks.see(ox * 10, 1.4, -oy * 10, ranges, facing); const s = W.lights ? 0 : 1; W.sight += (s - W.sight) * (still ? 1 : 1 - Math.exp(-dt * 5)); u.sight.value = W.sight;
    cloud.set(car, sim.scan); if (think.on) cloud.upTo(think.sweep); { const m = F.move, k = m && !still ? step(0.35, 0.95, m.t / m.T) : 1; cloud.turn(car, beam, F.stage.h * 0.3 * k); cloud.points.visible = cloud.spin.visible = k > 0.01; cloud.spin.scale.multiplyScalar(Math.max(k, 0.01)); goal.scale.set(1, Math.max(k, 0.01), 1); } if (sim.plan) curves.set(car, sim.plan, think.on ? (a, n) => ({ ...think.view(a, n), mark: n === W.curve }) : W.curve != null && W.mode === 'avoid' ? (a, n) => ({ grow: 1, verdict: true, best: true, mark: n === W.curve }) : null); else curves.mesh.visible = false; sound.drive(run ? car.v / 0.8 : 0);
    const seen = new Set(sim.scan.hits); sim.room.boxes.forEach((b, i) => { const m = meshes.get(b); if (m) lightBox(m, seen.has(i) && (!think.on || think.i > 0 || think.sweep > 0.6), dt); });
    pick.visible = !!selected && W.mode === 'avoid' && !think.on; if (selected) place(pick, ...(selected === MARKER ? sim.target : [selected.x, selected.y]));
    if (W.mode === 'avoid') place(goal, ...sim.target); if (W.mode === 'drive') { place(goal, ...sim.goal); goal.userData.u.k.value = 1 + sim.won * 2; }
    if (W.mode === 'ball') { place(ball, ...sim.ball, 0, 0.35); place(halo, ...sim.ball); const g = sim.tracker.x && sim.tracker.age(sim.t) < 5 ? sim.tracker.position(sim.t) : null; guess.visible = !!g; if (g) place(guess, ...g, 0, 0.05); W.error = g && Math.hypot(g[0] - sim.ball[0], g[1] - sim.ball[1]) * 100; clock += dt; }
    return W.playing || W.mode !== 'avoid' || Math.abs(car.v) > 0.001;
  };
  // The robot's camera, 15 times a second. The arena's own yellow light is switched off for it: it must find the ball, not the lamp.
  W.before = () => {
    if (W.mode !== 'ball' || clock < 1 / 15 || F.move) return; clock = 0; const keep = [u.sight.value, u.wallLevel.value, F.lamps[1].intensity]; u.sight.value = 0; u.wallLevel.value = 0; F.lamps[1].intensity = 0; F.hemi.intensity += 0.8;
    eye.updateWorldMatrix(true, false); const px = snapshot(F.stage.scene, eye, VW, VH, pic), f = findBall(px, VW, VH, mask); [u.sight.value, u.wallLevel.value, F.lamps[1].intensity] = keep; F.hemi.intensity -= 0.8;
    sim.see(f && { u: f.u * (ROBOT.imageW / VW), r: f.r * (ROBOT.imageW / VW) }); pic.font = '600 16px -apple-system, "Segoe UI", sans-serif'; pic.fillStyle = f ? '#6fd3a2' : '#ff8b7a';
    if (W.mask) { const im = pic.getImageData(0, 0, VW, VH), d = im.data; for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) { const on = mask[(VH - 1 - y) * VW + x], o = (y * VW + x) * 4; d[o] = on ? 255 : d[o] * 0.18; d[o + 1] = on ? 212 : d[o + 1] * 0.18; d[o + 2] = on ? 59 : d[o + 2] * 0.22; } pic.putImageData(im, 0, 0); }
    if (f) { pic.strokeStyle = '#6fd3a2'; pic.lineWidth = 2; pic.beginPath(); pic.arc(f.u, f.v, f.r + 2, 0, 7); pic.stroke(); } pic.fillText(f && sim.measured ? `ball ${sim.measured.depth.toFixed(2)} m` : 'no ball', 10, 24);
  };

  // ---- hands
  const replan = () => { W.curve = null; sim.think(); if (think.on) { think.go(Math.min(think.i, 1)); was = -2; steps(); } };
  W.grab = (ray) => {
    if (W.mode === 'avoid') { const t = V3(sim.target[0] * 10, 0, -sim.target[1] * 10); if (ray.ray.distanceSqToSegment(t, V3(t.x, 4, t.z)) < 0.9) return { goal: true, at: t }; const h = ray.intersectObjects([...meshes.values()])[0]; if (!h) return null; const [b, m] = [...meshes].find(([, o]) => o === h.object); return { b, at: m.position.clone().setY(0) }; }
    if (W.mode === 'ball') { const p = ray.ray.distanceToPoint(ball.position); return p < 1.8 ? { ball: true, at: ball.position.clone().setY(0) } : null; }
    return null;
  };
  W.drag = (h, p) => { W.moved = true; if (h.ball) sim.moveBall(p.x / 10, -p.z / 10); else if (h.goal) { if (sim.aim(p.x / 10, -p.z / 10)) replan(); } else { selected = h.b; if (sim.place(h.b, p.x / 10, -p.z / 10)) replan(); } };
  // A box on the straight line between the robot and the ball.
  W.block = () => { const { car, ball: b, room } = sim, d = Math.hypot(b[0] - car.x, b[1] - car.y), k = Math.max(0.5, Math.min(0.75, d * 0.55)) / Math.max(d, 0.01); if (room.boxes.length < 6 && d > 0.75) { const x = car.x + (b[0] - car.x) * k, y = car.y + (b[1] - car.y) * k; if (room.boxes.every((q) => Math.hypot(q.x - x, q.y - y) > 0.4)) room.boxes.push({ x, y, yaw: 0, hx: 0.16, hy: 0.16 }); } W.changed?.(); };
  W.drop = (h) => { if (h.b) selected = h.b; else if (h.goal) { selected = MARKER; sound.play('yes'); } W.changed?.(); };
  W.cue = (p) => {
    if (!p || W.cine || W.mode === 'drive') return ['look']; const x = p.x / 10, y = -p.z / 10, inside = Math.abs(x) < 3.2 && Math.abs(y) < 2.1; if (!inside) return ['look']; if (W.mode === 'ball') return ['go', 'Put the ball here', p, 0.9];
    if (think.on ? think.i > 0 : !W.playing) { const n = W.near(x, y); if (n != null) return ['use', W.curve === n ? 'Let go of this curve' : 'Look at this curve']; }
    if (sim.room.boxes.length >= 8) return ['no', 'Eight blocks is the limit']; return sim.place({ x, y, yaw: 0, hx: 0.16, hy: 0.16 }, x, y) ? ['go', 'Raise a block here', p, 2.3] : ['no', 'Too close to the robot', p, 2.3];
  };
  W.grip = (h) => (h.goal ? 'Drag the target' : h.ball ? 'Drag the ball' : 'Drag this block');
  W.tap = (p) => { const x = p.x / 10, y = -p.z / 10; if (W.mode === 'ball') sim.moveBall(x, y); if (W.mode === 'avoid' && (think.on ? think.i > 0 : !W.playing)) { const n = W.near(x, y); if (n != null) { W.inspect(n); return; } } if (W.mode === 'avoid' && Math.abs(x) < 3.2 && Math.abs(y) < 2.1) { const b = sim.addBox(x, y, 0); if (b) { selected = b; replan(); } } W.changed?.(); };
  // The curve under a finger, if there is one within 7 cm.
  W.near = (x, y) => { let best = 0.07, n = null; sim.plan.arcs.forEach((a, i) => { for (let s = 0.05; s <= a.length; s += 0.03) { const [px, py] = arcPose(0.205 + s, a.steer), [wx, wy] = sim.car.toWorld(px, py), d = Math.hypot(wx - x, wy - y); if (d < best) { best = d; n = i; } } }); return n; };
  W.moveTarget = () => { const seen = new THREE.Vector3(), out = ([x, y]) => { seen.set(x * 10, 0, -y * 10).project(F.stage.camera); return Math.abs(seen.x) > 0.9 || Math.abs(seen.y) > 0.85 || (innerWidth > 760 && seen.x > 0.3) ? 1 : 0; }, all = [[2.4, 1.3], [-2.4, 1.3], [-2.4, -1.3], [2.4, -1.3], [0, 1.4], [0, -1.4], [0.2, 0.1]].sort(() => Math.random() - 0.5).sort((a, b) => out(a) - out(b)).filter(([x, y]) => Math.hypot(x - sim.car.x, y - sim.car.y) > 1.2 && Math.hypot(x - sim.target[0], y - sim.target[1]) > 0.9); for (const [x, y] of all) if (sim.aim(x, y)) break; selected = MARKER; replan(); W.changed?.(); };
  const KEYS = { ArrowUp: 'up', w: 'up', W: 'up', ArrowDown: 'down', s: 'down', S: 'down', ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right' };
  W.press = (k, on) => { if (on) keys.add(k); else keys.delete(k); F.stage.dirty = true; };
  W.key = (key, on, e) => {
    const k = KEYS[key]; if (W.mode === 'drive') { if (k) W.press(k, on); return !!k; } if (!on || (e.target !== F.stage.canvas && !key.startsWith('Arrow'))) return false;
    const d = { left: [-0.1, 0], right: [0.1, 0], up: [0, 0.1], down: [0, -0.1] }[key.startsWith('Arrow') ? k : ''];
    if (W.mode === 'ball') { if (d) sim.moveBall(sim.ball[0] + d[0], sim.ball[1] + d[1]); return !!d; }
    const { boxes } = sim.room; if (d && selected === MARKER) { if (sim.aim(sim.target[0] + d[0], sim.target[1] + d[1])) replan(); return true; } if (d) { selected ??= boxes.at(-1); if (selected && sim.place(selected, selected.x + d[0], selected.y + d[1])) replan(); return true; }
    if (key === 'n' || key === 'N') { const all = [...boxes, MARKER]; selected = all[(all.indexOf(selected) + 1) % all.length]; return true; } if (key === 'Escape' && W.curve != null) { W.inspect(null); return true; } if (key === 'Delete' || key === 'Backspace') { W.remove(); return true; } return false;
  };
  W.addBox = () => { const b = sim.addBoxAhead(); if (b) { selected = b; replan(); } W.changed?.(); }; W.remove = () => { const b = selected && selected !== MARKER ? selected : sim.room.boxes.at(-1); if (b) { sim.removeBox(b); selected = null; } W.changed?.(); };
  W.hop = () => { const [bx, by] = sim.ball, all = [[1.6, 0.9], [-1.7, 0.9], [1.5, -1.1], [-1.6, -1.1], [0.1, 0.2], [2.4, -0.1]].filter(([x, y]) => Math.hypot(x - bx, y - by) > 1.2 && Math.hypot(x - sim.car.x, y - sim.car.y) > 0.7); sim.moveBall(...all[Math.floor(Math.random() * all.length)]); };

  const angle = (d) => (Math.abs(d) < 0.3 ? 'straight' : `${Math.abs(d).toFixed(1)}° ${d > 0 ? 'left' : 'right'}`), speed = () => `${Math.abs(sim.car.v * 100).toFixed(0)} cm/s`;
  const BARS = () => ({ pickAt: W.curve, pick: W.inspect, bars: () => { const v = scores(sim.plan); return sim.plan.arcs.map((a, i) => ({ v: v[i], steer: a.steer, n: i, on: i === W.curve, best: i === sim.plan.best && (!think.on || think.i > 3) })).sort((a, b) => b.steer - a.steer); }, say: () => (W.curve != null ? curve(sim.plan, W.curve) : think.on && think.i < 4 ? '' : explain(sim.plan, sim.mode)) });
  W.ui = () => ({
    kind: 'Browser simulation', href: '#ball-following-robot', code: 'https://github.com/NileshRanjan404/obstacle-avoidance-target-following',
    hint: { avoid: 'Drag a block, or drag the column of light it is heading for.', ball: 'Drag the yellow ball and the robot follows it.', drive: 'Reach the column of light.' }[W.mode],
    text: { avoid: 'The room is dark and only the robot’s LiDAR lights it up. Drag a block or the target, click the floor to raise a new block, or click a curve to see its numbers.', ball: 'Drag the ball. The robot knows only what it finds in its camera picture, and it keeps guessing when the ball leaves the view.', drive: 'You see what the LiDAR sees. Reach the column of light without hitting a block. The arrow keys or W A S D drive.' }[W.mode],
    rows: [
      { switch: 'What to do', value: W.mode, options: [['avoid', 'Block it'], ['ball', 'Lead it'], ['drive', 'Drive it']], on: (v) => W.set(v) },
      W.mode === 'avoid' && (!think.on || think.i > 1) ? BARS() : null,
      W.mode === 'avoid' ? { buttons: [...(think.on ? [['Next step', () => { if (think.i > 4) { think.start(sim); } else think.go(think.i + 1); hold = true; was = -2; steps(); F.stage.dirty = true; }, 'main'], ['Skip to full speed', () => W.think(false)], ...(hold ? [['Play on', () => { hold = false; W.curve = null; W.changed(); }]] : [])] : [['Watch it think', () => W.think(true), 'main']]),  ...(think.on ? [] : [[W.playing ? 'Pause' : 'Go on', () => { W.playing = !W.playing; W.curve = null; W.changed(); }]])] } : null,
      W.mode === 'ball' ? { figure: view, caption: W.mask ? 'The yellow pixels it keeps. The biggest round patch is the ball' : 'What the robot’s camera sees' } : null, W.mode === 'ball' ? { buttons: [['Move the ball', W.hop, 'main'], ['Drop a box in its way', W.block, '', sim?.room.boxes.length >= 6]] } : null,
      W.mode === 'drive' ? { pad: W.press } : null,
      { more: 'Camera, blocks and light', open: more, on: (v) => { more = v; }, rows: [{ switch: 'Camera', value: following ? 'follow' : W.look, options: [['wide', 'Wide'], ['follow', 'Follow'], ['above', 'From above']], on: (v) => W.eye(v) },
      { buttons: [...(W.mode === 'avoid' ? [['Move the target', W.moveTarget], ['Raise a block', W.addBox, '', sim?.room.boxes.length >= 8], ['Lower one', W.remove]] : []), [W.lights ? 'See like the robot' : 'Lights on', W.toggleLights], ...(W.mode === 'ball' ? [[W.mask ? 'Show the picture' : 'Show the yellow mask', () => { W.mask = !W.mask; W.changed(); }]] : []), ['Start over', () => { W.playing = true; W.set(W.mode); }]] }] },
      W.mode === 'ball' ? { pipe: () => { const m = sim.measured, g = sim.tracker.x && sim.tracker.age(sim.t) < 5; return [['Camera', true], ['Find yellow', !!m], ['Distance', !!m], ['Kalman filter', !!g], ['18 curves', sim.plan?.best >= 0], ['Steer', Math.abs(sim.car.v) > 0.02]]; } } : null,
    ],
    read: () => {
      if (!sim) return []; if (W.mode === 'drive') return [['Reached', String(sim.score)], ['Hits', String(sim.hits)], ['Speed', speed()], ['Steering', angle(sim.car.steer)]];
      if (W.mode === 'ball') return [['Mode', { FOLLOW: 'Following', MEMORY: 'Going by memory', ARRIVED: 'Arrived', WAIT_CLOSE: 'Waiting', SQUEEZE: 'Squeezing past', BLOCKED: 'Boxed in', SEARCH: 'Searching', STOPPED: 'Stopped' }[sim.mode]], ['Gap', Number.isFinite(sim.gap) ? `${Math.max(0, sim.gap * 100).toFixed(0)} cm` : '–'], ['Tracker error', W.error != null && W.error !== false ? `${W.error.toFixed(1)} cm` : '–'], ['Speed', speed()]];
      const { arcs, best } = sim.plan; return [['Mode', !W.playing ? 'Paused' : { DRIVE: 'Driving', SQUEEZE: 'Squeezing past', BLOCKED: 'Boxed in' }[sim.mode]], ['Curves with room', `${arcs.filter((a) => !a.rejected).length} of 18`], ['Steering', best < 0 ? 'stopped' : angle(arcs[best].steer)], ['Speed', speed()]];
    },
    note: { avoid: 'This is a teaching version: my robot’s Python planner rewritten in JavaScript, with the same settings and the same 18 curves. It does not control the real robot.', ball: 'The picture is really rendered and searched for yellow, then tracked with the robot’s Kalman filter.', drive: 'Same turning circle as the real robot, at twice the pace. The real one has reverse switched off.' }[W.mode],
  });
  // Until the visitor has moved something, the three things that matter carry their names.
  const tags = { robot: new THREE.Object3D(), target: new THREE.Object3D(), block: new THREE.Object3D() }; for (const o of Object.values(tags)) group.add(o);
  W.spots = F.spots([['robot', 'The robot'], ['target', 'Its target: drag it'], ['block', 'A block: drag it']].map(([id, name]) => ({ id, name, label: true })), (id) => tags[id], () => {});
  // They only name things. Taps go straight through to the thing itself.
  W.spots.el.classList.add('hints'); W.spots.tidy = true; W.spots.el.setAttribute('aria-hidden', 'true'); for (const { b } of W.spots.items) b.tabIndex = -1;
  const tag = () => { const b = sim.room.boxes[0], on = W.mode === 'avoid' && F.world === W && !F.move && !W.moved && !W.cine && W.look !== 'follow'; W.spots.el.hidden = !on; if (!on) return; tags.robot.position.set(sim.car.x * 10, 3.4, -sim.car.y * 10); tags.target.position.set(sim.target[0] * 10, 2.2, -sim.target[1] * 10); if (b) tags.block.position.set(b.x * 10, 3.8, -b.y * 10); W.spots.mark(null, new Set(b ? [] : ['block'])); };
  F.add(W); W.set('avoid'); crew(false); return W;
}
