// Directs the laboratory: the opening, the lights, the scanning beam, the stations and the camera.
import * as THREE from 'three';
import { still, renderInto, gl } from '../lib/stage.js';
import { Hall, Film, loadHall, offscreen, EYE } from './hall.js';
import { Sight } from './sight.js';
import { paintScreens, sign } from './screens.js';
import { Things } from './things.js';
import { sound } from '../lib/sound.js';

const V = (...a) => new THREE.Vector3(...a), TURN = Math.PI * 2;
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const slow = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10); };
// Old tubes stutter before they stay on.
const relay = (t) => (t <= 0 ? 0 : t < 0.05 ? 0.9 : t < 0.11 ? 0.12 : t < 0.15 ? 0.7 : t < 0.2 ? 0.25 : 0.25 + 0.75 * ease((t - 0.2) / 0.55));

// Where the beam can take a visitor: marker, camera, what to look at, and the light circuit that belongs to it.
export const PLACES = {
  'real-robot': { at: V(-12.6, 6.6, -7.5), from: V(-1.9, 4.6, -4.4), look: V(-12.8, 3.9, -7.8), circuit: 3 },
  terrarover: { at: V(-8.9, 3.2, -17.4), from: V(-2.0, 4.1, -8.6), look: V(-9.2, 1.3, -17.8), circuit: 4 },
  'space-invaders': { at: V(-11, 5.9, -27.6), from: V(-3.2, 3.6, -18.6), look: V(-11.5, 3.0, -27.6), circuit: 4 },
  arena: { at: V(0, 6.4, -34.6), from: V(0, 3.6, -7.4), look: V(0, 5.4, -36), circuit: 2 },
  control: { at: V(0, 12.6, -33.4), from: V(-3, 7.6, -11.5), look: V(0.4, 10.4, -36), circuit: 3 },
  'eureka-lite': { at: V(8.2, 5.7, -28.4), from: V(0.8, 3.2, -18.2), look: V(8.7, 2.7, -28.4), circuit: 5 },
  'rover-arm': { at: V(8.7, 6.4, -14.2), from: V(-1.2, 3.4, -4.6), look: V(8.4, 3.3, -14.4), circuit: 5 },
  'object-seeking-robot': { at: V(12, 5.4, -4.2), from: V(2.4, 3.0, 5.0), look: V(12.0, 2.6, -4.7), circuit: 5 },
};
const HEAD = (240 * Math.PI) / 180;                         // the robot looks towards the text

// The start-up, in the order the signals travel: power, computers, sensors, then the things that move. Seconds after waking.
// Every step also switches on a part of the hall: a light circuit and how bright, the screens, or the beam.
export const BOOT = [
  { id: 'battery', at: 0.9, on: [[0, 0.7]], say: 'Battery on.' },
  { id: 'pi', at: 1.6, on: ['power', [4, 0.6]], say: 'The Raspberry Pi is up. It finds, tracks and plans.' },
  { id: 'arduino', at: 2.3, on: [[5, 0.6]], say: 'The Arduino is listening. It runs the servo and the motor.' },
  { id: 'lidar', at: 3, on: ['beam'], say: 'The LiDAR spins up and draws the room.' },
  { id: 'camera', at: 4.2, on: [[3, 0.8]], say: 'The camera is open. It sees 38° ahead.' },
  { id: 'driver', at: 5, on: [[1, 0.65]], say: 'Motor driver enabled. The stand lifts the wheels off the floor.' },
  { id: 'motor', at: 7, on: [[2, 0.75]], say: 'The motor turns the rear wheels, and its encoder counts along.', shot: [[-5.2, 1.8, 3.9], [0.1, 0.9, 0]] },
  { id: 'steering', at: 9.2, on: [], say: 'The servo swings the front wheels: 11° left, 11° right.', shot: [[5.6, 1.5, 2.1], [1.3, 0.9, 0]] },
];
export const READY = 11.6, STAND = 0.46;
// Preset angles for the pulled-apart robot, as directions from its middle.
export const VIEWS = { corner: [5.2, 2.9, 9.6], side: [10.2, 0.4, 5.6], front: [-5.8, 0.5, 9.9], above: [2.4, 10.6, 3.6] };

export async function laboratory(explorer, base, version, { small, onPlace, onIntro }) {
  const { stage, rover } = explorer, data = await loadHall(base, version);
  const hall = new Hall(data, stage, { small }), film = new Film(small ? 2 : 4);
  const lab = { hall, film, place: null, seen: new Set(), intro: null, pan: [0, 0], time: 0 }, things = (lab.things = new Things(hall, stage));

  // the robot on its turntable
  const table = new THREE.Group(); table.rotation.y = HEAD; stage.scene.add(table); table.add(rover.root); table.position.set(0, 0.02, 0);
  stage.scene.background = null; stage.scene.environment = hall.robotEnv; stage.scene.environmentIntensity = 0;
  const lamps = stage.scene.children.filter((o) => o.isDirectionalLight), [key, rim, fill] = lamps, power = lamps.map((l) => l.intensity);
  key.position.set(-2.5, 9, 4.5); rim.position.set(5, 5, -7); fill.position.set(-6, 2.5, 5); key.color.set('#f1f6ff'); rim.color.set('#a9c8ff'); fill.color.set('#ffdca8');
  power[0] = 3.6; power[1] = 5; power[2] = 0.6; lamps.forEach((l) => { l.intensity = 0; });
  key.shadow.radius = 7; stage.shadowSize(2.6);
  const shade = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), new THREE.ShadowMaterial({ opacity: 0.6, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = 0.012; shade.receiveShadow = true; stage.scene.add(shade); hall.shade = shade;
  const led = new THREE.Mesh(new THREE.CylinderGeometry(0.386, 0.386, 0.05, 48, 1, true), new THREE.ShaderMaterial({ uniforms: { k: { value: 0 }, a: { value: 0 } }, vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; uniform float k, a; void main(){ float t = mod(atan(p.z, p.x) - a + 3.14159, 6.28318) - 3.14159; gl_FragColor = vec4(vec3(1., .62, .05) * k * (.25 + 5. * exp(-t * t * 18.)), 1.); }' }));
  led.position.set(0.845, 1.42, 0); rover.groups.lidar.add(led);
  hall.u.body.value.set(0, 0, HEAD);
  const letters = sign(); stage.scene.add(letters); const screens = hall.u.map; paintScreens(hall.slice, (t) => { screens.value = t; stage.dirty = true; });

  // What the lights and the beam should be doing, and what they are doing now.
  const want = { level: [1, 1, 1, 1, 1, 1], dots: 0, line: 0.4, ring: 1, power: 1, sector: 0, aim: 0, led: 1 };
  let lift = 0, rise = 0, nod = 0, sway = 0, last = 0, landed = true;
  // The stand the robot runs its wheels on: a plate on a piston that comes up through the turntable.
  const steel = new THREE.MeshStandardMaterial({ color: '#8d97a5', roughness: 0.32, metalness: 1 }), dark = new THREE.MeshStandardMaterial({ color: '#20252e', roughness: 0.55, metalness: 0.6 }), stand = new THREE.Group();
  const piece = (g, m, y) => { const o = new THREE.Mesh(g, m); o.position.y = y; o.castShadow = o.receiveShadow = true; stand.add(o); return o; }; piece(new THREE.BoxGeometry(0.95, 0.05, 0.5), dark, 0.1); piece(new THREE.CylinderGeometry(0.11, 0.11, 1, 28).translate(0, -0.5, 0), steel, 0.08); piece(new THREE.CylinderGeometry(0.19, 0.22, 0.05, 28), dark, -STAND + 0.03).name = 'foot';
  stand.visible = false; table.add(stand); table.updateWorldMatrix(true, true); const under = new THREE.Box3().setFromObject(rover.groups.chassis).min.y - table.position.y;
  const now = { level: [0, 0, 0, 0, 0, 0], dots: 0, line: 0, ring: 0, power: 0, sector: 0, aim: 0, led: 0, phase: -2.4, swept: 0, spin: 0.55 };
  const sight = (lab.sight = new Sight(hall, stage)); Object.assign(lab, { want, now });

  const apply = () => {
    hall.set(now.level, now);
    const k = now.level[0], rest = Math.max((now.level[1] + now.level[2]) / 2, lab.apart ? 0.75 : 0);   // in pieces, the room dims but the lights on the robot stay
    stage.scene.environmentIntensity = 1.5 * (k * 0.5 + rest * 0.5) + 0.02 + now.dots * 0.05; lamps[0].intensity = power[0] * k; lamps[1].intensity = power[1] * Math.max(0.35 * k + 0.65 * rest, now.dots * 0.2); lamps[2].intensity = power[2] * now.level[3];
    led.material.uniforms.k.value = now.led; led.material.uniforms.a.value = -now.phase - HEAD;
    letters.material.color.setScalar(now.power); shade.material.opacity = 0.62 * Math.min(1, k * 1.2);
  };

  stage.solo = true; stage.cap = small ? 1.1e6 : 2.6e6;
  stage.compose = (w, h) => {
    // A machine that had to lower its resolution also skips the mirror image; the floor then reflects a stored picture.
    hall.u.body.value.z = HEAD; if (w > stage.host.clientWidth * 0.72) hall.reflect(stage.camera, w, h); else hall.u.mirrorOn.value = 0; hall.pixels.value = h / (2 * Math.tan((stage.camera.fov * Math.PI) / 360));
    film.draw(stage.scene, stage.camera, w, h, (scene, cam, ready) => { ready(); renderInto(scene, cam, w, h); });
  };
  // Keep the camera inside the hall and out of the robot.
  stage.route = (p, k) => { const r = Math.hypot(p.x, p.z), clear = 4.2; if (r < clear && r > 0.01) { p.x *= clear / r; p.z *= clear / r; } p.y += Math.sin(k * Math.PI) * (lab.flat ? 0 : 0.7); };
  stage.controls.addEventListener('change', () => { const p = stage.camera.position; p.x = Math.max(-13, Math.min(13, p.x)); p.z = Math.max(-33, Math.min(13.4, p.z)); p.y = Math.max(0.25, Math.min(10.5, p.y)); });

  // ---- the opening: a dot of light, one full scan in the dark that finds every station, then the lights come on
  const LENGTH = 7;
  const path = (t) => {                                     // from the far left corner round to the front of the robot
    const k = slow(t / (LENGTH - 0.4)), a = stage.home.from, r1 = Math.hypot(a.x, a.z), a1 = Math.atan2(a.z, a.x), a0 = a1 + 1.45;
    const r = THREE.MathUtils.lerp(11.2, r1, k), an = THREE.MathUtils.lerp(a0, a1, k);
    stage.camera.position.set(Math.cos(an) * r, THREE.MathUtils.lerp(3.4, a.y, k), Math.sin(an) * r);
    stage.controls.target.set(0, THREE.MathUtils.lerp(1.5, stage.home.target.y, k), 0.9 * Math.sin(k * Math.PI));
  };
  lab.play = () => {
    if (still) { lab.finish(); return; }
    lab.leave(); lab.seen.clear(); lab.intro = 0; stage.tween = null; stage.controls.enabled = false; Object.assign(now, { level: [0, 0, 0, 0, 0, 0], dots: 0, line: 0, ring: 0, power: 0, led: 0, phase: -2.4, swept: 0 }); onIntro(0);
  };
  const direct = (dt) => {
    const t = (lab.intro += dt), L = now.level;
    now.led = t < 0.7 ? (t % 0.35 < 0.18 && t > 0.1 ? 1.4 : 0.1) : 1.2;
    const turn = ease((t - 0.6) / 3.4); now.phase = -2.4 + turn * TURN * 1.15; now.swept = turn * TURN * 1.15; now.dots = ease((t - 0.6) / 0.35) * (1 - ease((t - 4.5) / 1.4)); now.line = now.dots * 0.7;
    for (const [id, p] of Object.entries(PLACES)) if ((((Math.atan2(p.at.z, p.at.x) + 2.4) % TURN) + TURN) % TURN < now.swept) lab.seen.add(id);
    L[2] = relay(t - 3.7); L[3] = relay(t - 3.95); L[1] = relay(t - 4.15); L[4] = L[5] = relay(t - 4.4); L[0] = relay(t - 4.8);
    now.ring = relay(t - 4.6); now.power = relay(t - 4.4); path(t); onIntro(ease((t - 4.7) / 1.0));
    [3.7, 3.95, 4.15, 4.4, 4.8].forEach((q) => { if (t >= q && t - dt < q) sound.play('relay'); }); if (t >= 0.7 && t - dt < 0.7) sound.play('scan');
    if (t >= LENGTH) lab.finish();
  };
  lab.finish = () => {
    lab.intro = null; Object.keys(PLACES).forEach((id) => lab.seen.add(id)); stage.controls.enabled = true; now.swept = TURN; now.level.fill(1); Object.assign(now, { ring: 1, power: 1, led: 1, dots: 0 }); now.phase %= TURN;
    if (!stage.touched) { stage.camera.position.copy(stage.home.from); stage.controls.target.copy(stage.home.target); } stage.controls.update(); onIntro(1); stage.dirty = true; apply();
  };

  lab.calm = () => rest();
  const rest = () => { Object.assign(want, { level: [1, 1, 1, 1, 1, 1], dots: 0, line: 0.4, ring: 1, power: 1, sector: 0 }); };

  // ---- the beam turns to a station and the camera follows it
  lab.go = (id) => {
    if (lab.intro !== null) lab.finish(); if (lab.awake) lab.wake(false); const p = PLACES[id]; lab.place = id; now.swept = TURN;
    const level = [0.7, 0.65, 0.65, 0.7, 0.6, 0.6]; level[p.circuit] = 1.35; if (id === 'arena') level[3] = 1; if (p.at.z < -20) level[2] = Math.max(level[2], 1.1); else if (p.at.z < -8) level[1] = 1;
    Object.assign(want, { level, dots: 0.7, line: 0.8, ring: 0.7, sector: 0.3, aim: Math.atan2(p.at.z, p.at.x) }); now.aim = want.aim; now.hold = 0; stage.controls.maxDistance = 34;
    const wide = stage.camera.aspect < 0.8 ? 1.25 : 1; stage.look(p.from.clone().sub(p.look).multiplyScalar(wide).add(p.look), p.look, 2.1); onPlace(id); stage.dirty = true;
  };
  lab.leave = () => { if (!lab.place) return; lab.place = null; rest(); stage.goHome(); onPlace(null); stage.dirty = true; };

  // ---- the workshop: the robot rises off its turntable and comes apart while the beam passes through it
  lab.workshop = (on) => {
    if (lab.intro !== null) lab.finish(); if (on === !!lab.apart) return; if (lab.place) lab.leave(); if (lab.awake) lab.wake(false, true); lab.apart = on; lab.cut = on ? 1.5 : 0; stage.dirty = true; explorer.setApart(on ? 1 : 0, 4.6);
    if (on) { Object.assign(want, { level: [1.2, 0.13, 0.07, 0.12, 0.08, 0.08], dots: 0.12, line: 0.12, ring: 0.55, power: 0.2, sector: 0 }); stage.touched = true; lab.fit(); } else { rest(); explorer.select(null, false); stage.touched = false; stage.goHome(); }
  };
  lab.fit = () => { const { clientWidth: w, clientHeight: h } = stage.host, a = (w > 900 ? w - 372 : w) / h, k = w < 700 ? 1.55 : (lab.angle === 'above' ? 1.62 : 1.14) * Math.max(1, 1.42 / a); stage.controls.maxDistance = 30; stage.look(V(...(VIEWS[lab.angle] ?? VIEWS.corner)).multiplyScalar(k).add(V(0, 2.45, 0)), V(0, 2.45, 0), 1.7); };
  lab.see = (angle) => { lab.angle = angle; lab.fit(); };
  // ---- waking the robot: the lamps go down, the scanner spins up, and every part reports in turn
  lab.wake = (on, quiet = false) => {
    if (lab.intro !== null) lab.finish(); if (on === !!lab.awake) return; if (lab.apart && on) lab.workshop(false); if (lab.place) lab.leave(); lab.awake = on; lab.woke = 0; lab.booting = on && !still; lab.step = -1; stage.dirty = true; explorer.asleep = !on && !lab.apart;
    if (on) { stage.touched = true; lab.hands = false; lab.closer(); lab.senses(false, true); sound.play('use'); if (lab.booting) Object.assign(want, { level: [0.03, 0, 0, 0, 0, 0], dots: 0, line: 0, ring: 0.05, power: 0, led: 0.1 }); } else { rest(); want.led = 1; now.spin = 0.55; now.spin = 0.55; explorer.select(null, false); if (!quiet) { stage.touched = false; stage.goHome(); } }
  };
  // One step of the start-up after another. Each part of the hall comes on with a relay click, like the opening.
  const boot = (dt) => {
    if (!lab.booting) return; const t = lab.woke;
    BOOT.forEach((s, i) => {
      if (t < s.at) return; if (lab.step < i) { lab.step = i; sound.play('relay'); sound.play({ lidar: 'scan', steering: 'servo', driver: 'lift' }[s.id] ?? 'part'); want.led = 1; if (s.shot && !lab.hands) { const k = stage.host.clientWidth < 700 ? 1.3 : 1, [p, q] = s.shot.map((c) => { const w = V(...c).applyAxisAngle(V(0, 1, 0), HEAD); return w; }); stage.look(p.sub(q).multiplyScalar(k).add(q), q, 1.5); } lab.onStep?.(); }
      for (const o of s.on) if (o === 'power') now.power = want.power = 0.8 * relay(t - s.at); else if (o === 'beam') { const e = ease((t - s.at) / 0.4) * (1 - ease((t - s.at - 1.3) / 1.2) * 0.8); want.dots = 0.8 * e; want.line = 0.8; } else now.level[o[0]] = want.level[o[0]] = o[1] * relay(t - s.at);
      if (i === 0) now.ring = want.ring = 1.3 * relay(t - s.at);
    });
    if (t >= READY) lab.ready(); void dt;
  };
  lab.ready = () => { if (!lab.booting) return; const skipped = lab.woke < READY; lab.booting = false; lab.woke = Math.max(lab.woke, READY); lab.step = BOOT.length; want.led = 1; lab.senses(false, true); sound.play('yes'); if (!lab.hands) lab.closer(); void skipped; lab.onStep?.(); stage.dirty = true; };
  stage.controls.addEventListener('start', () => { lab.hands = true; });
  // How fast the wheels turn on the stand: up to the robot's top speed, once with the wheels straight and once while steering.
  lab.drive = () => { if (!lab.awake || still) return 0; const t = lab.woke, a = BOOT[6].at; return 3.83 * ease((t - a - 0.2) / 0.8) * (1 - ease((t - READY + 0.7) / 1.4)); };
  lab.closer = () => { const { clientWidth: w, clientHeight: h } = stage.host, a = (w > 900 ? w - 372 : w) / h, k = w < 700 ? 1.47 : Math.max(1, 1.3 / a); lab.flat = true; stage.look(V(-5.2, 2.3, 5.4).multiplyScalar(k).add(V(0, 0.9, 0)), V(0, 0.95, 0), 1.6); };
  // What the sensors take in: the hall goes dark except for what the scanner reaches.
  lab.senses = (on, own) => { if (!own) lab.ready(); lab.sensing = on; Object.assign(want, on ? { level: [0.16, 0.03, 0.03, 0.06, 0.04, 0.04], dots: 1, line: 1, ring: 0.5, power: 0.15, sector: 0 } : { level: [0.9, 0.34, 0.3, 0.42, 0.32, 0.32], dots: 0.12, line: 0.7, ring: 1.3, power: 0.7, sector: 0 }); if (on) sound.play('scan'); stage.dirty = true; };

  // ---- leaving: the door slides open, or the beam fills the picture
  const flood = film.last.uniforms.flood; let out = null; stage.busy = () => lab.intro !== null || !!out || flood.value > 0;
  lab.exit = (id, done) => {
    if (lab.intro !== null) lab.finish(); if (lab.apart) lab.workshop(false); if (still) { done(); return; } const door = id === 'arena', p = PLACES[id], from = stage.camera.position; stage.controls.enabled = false; lab.free = false; stage.controls.maxDistance = 40;
    if (door) { stage.look(V(0, 3.2, -15), V(0, 4.2, -36), 1.5); Object.assign(want, { level: [0.5, 0.6, 0.9, 0.6, 0.5, 0.5] }); } else if (p) { const far = from.distanceTo(p.look), to = p.look.clone().lerp(far > 16 ? p.from : from, far > 16 ? 0.3 : Math.min(0.4, 2.6 / far)); const level = [0.3, 0.3, 0.3, 0.3, 0.2, 0.2]; level[p.circuit] = 1.5; Object.assign(want, { level, dots: 0.6 }); stage.look(to, p.look, 1.25); }
    sound.play(door ? 'door' : 'pass');
    out = { t: 0, door, done, length: door ? 2.5 : p ? 1.25 : 0.6 }; stage.dirty = true;
  };
  // Coming back: in front of the object the visitor went in by, or at the turntable.
  lab.arrive = (id) => { out = null; lab.free = true; const p = PLACES[id]; hall.u.open.value = 0; flood.value = still ? 0 : 1; lab.place = null; rest(); stage.controls.enabled = true; stage.tween = null; lab.flat = false; stage.camera.position.copy(p ? p.from : stage.home.from); stage.controls.target.copy(p ? p.look : stage.home.target); stage.touched = !!p; onPlace(null); if (p) lab.walk?.lend(); else lab.walk?.stop(); stage.dirty = true; };
  const leaving = (dt) => {
    if (!out) { if (flood.value > 0) { flood.value = Math.max(0, flood.value - dt * 1.5); return true; } return false; }
    out.t += dt; const t = out.t; if (out.door) { hall.u.open.value = slow((t - 0.35) / 1.3); if (t > 1.5 && !out.run) { out.run = true; stage.look(V(0, 4.2, -31.5), V(0, 4.4, -40), 1.1); } } flood.value = ease((t - (out.length - 0.5)) / 0.5); now.dots = Math.max(now.dots, flood.value);
    if (t >= out.length) { const { done } = out; out = null; done(); } return true;
  };

  lab.update = (dt) => {
    hall.clock.value += dt; const gone = leaving(dt);
    const jack = !!lab.awake && !lab.apart && (still || lab.woke > BOOT[5].at + 0.25), up = lab.apart ? 0.85 : jack ? STAND : 0; if (Math.abs(up - lift) > 0.0015 || Math.abs(rise) > 0.002) {
      // The stand carries weight: it takes up the load, moves at a steady pace, brakes, and settles a few millimetres past its mark.
      const top = lab.apart || !lab.awake ? 1.1 : 0.42; if (still) { lift = up; rise = 0; } else { rise += (Math.max(-top, Math.min(top, (up - lift) * 5.5)) - rise) * (1 - Math.exp(-dt * 7)); lift += rise * dt; if (Math.abs(up - lift) < 0.02 && Math.abs(rise) < 0.03) { lift += (up - lift) * Math.min(1, dt * 8); rise *= 0.8; } }
      if (!landed && Math.abs(up - lift) < 0.012) { landed = true; nod -= 0.09; sound.play('stop'); } else if (Math.abs(up - lift) > 0.1) landed = false;
      const shake = still ? 0 : Math.min(1, Math.abs(rise) * 2.2) * 0.0035 * Math.sin(lab.time * 71) * (lab.awake ? 1 : 0); table.position.y = 0.02 + lift + shake; shade.scale.setScalar(1 + lift * 0.35); stand.position.y = under - 0.125; stand.children[2].position.y = -table.position.y - stand.position.y + 0.04; stand.visible = !lab.apart && lift > 0.01; stage.dirty = true; }
    // The body answers its own motor: it leans back when the wheels speed up, forward when they brake.
    if (!still) { const pull = lab.drive(), push = dt > 0 ? (pull - last) / dt : 0; last = pull; nod += (-push * 0.0045 - sway * 90 - nod * 9) * dt * (lab.apart ? 0 : 1); sway += nod * dt; if (lab.apart) sway *= 0.8; rover.root.rotation.z = -sway; }
    if (lab.cut > 0) { lab.cut -= dt; now.phase += dt * 5; if (lab.cut <= 0) { want.dots = 0; want.line = 0.5; } }
    lab.time += dt; const free = lab.free !== false && !lab.apart && !lab.awake && lab.intro === null && !out; if (!free) sight.hide(); const busy = [things.update(dt, lab.time), sight.update(dt)].some(Boolean);
    // What somebody looks at gets more light, and the arena door unlocks by a hand's width.
    const near = free ? things.on : null; if (!out) { const u = hall.u.open, gap = near?.id === 'arena' ? 0.035 : 0; if (Math.abs(gap - u.value) > 0.0004) { u.value += (gap - u.value) * (still ? 1 : 1 - Math.exp(-dt * 5)); stage.dirty = true; } else u.value = gap; }
    const pan = lab.panTo?.(stage.host.clientWidth, stage.host.clientHeight) ?? lab.pan; if (Math.abs(pan[0] - lab.pan[0]) + Math.abs(pan[1] - lab.pan[1]) > 0.5) { const q = still ? 1 : 1 - Math.exp(-dt * 3); lab.pan = lab.pan.map((v, i) => v + (pan[i] - v) * q); stage.onResize(stage.host.clientWidth, stage.host.clientHeight); stage.camera.updateProjectionMatrix(); stage.dirty = true; }
    if (!lab.place && !stage.tween && !out && !lab.walk?.active) stage.controls.maxDistance = lab.apart || lab.awake ? (stage.host.clientWidth < 700 ? 48 : 30) : 11.5; if (!stage.tween) lab.flat = !!(lab.awake || lab.apart);
    if (lab.awake) { lab.woke += dt * (lab.pace ?? 1); boot(dt); const off = lab.booting && lab.woke < BOOT[3].at; now.spin += ((off ? 0 : lab.sensing ? 1.9 : 6.5) - now.spin) * (1 - Math.exp(-dt * (off ? 5 : 1.1))); }
    if (lab.intro !== null) { direct(dt); apply(); return true; }
    if (lab.place) {
      const gap = (((want.aim + 0.35 * Math.sin((now.hold += dt) * 1.3) - now.phase + Math.PI) % TURN) + TURN) % TURN - Math.PI; now.phase += gap * (1 - Math.exp(-dt * 4)); if (now.hold > 1.9) { want.dots = 0; want.line = 0.35; }
    } else now.phase += dt * now.spin;
    let moving = 0; const k = still ? 1 : 1 - Math.exp(-dt * 6);
    const to = (o, key_, v) => { const d = v - o[key_]; if (Math.abs(d) > 0.002) { o[key_] += d * k; moving++; } else o[key_] = v; };
    want.level.forEach((v, i) => to(now.level, i, near && near.t.circuit === i ? v * 1.45 : v)); for (const key_ of ['dots', 'line', 'ring', 'power', 'led']) to(now, key_, want[key_]); now.sector = now.dots > 0.02 ? want.sector : 0;
    apply(); return moving > 0 || gone || busy || !!lab.awake;
  };
  apply();
  return lab;
}
