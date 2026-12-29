// Directs the laboratory: the opening, the lights, the scanning beam, the stations and the camera.
import * as THREE from 'three';
import { still, renderInto, gl } from '../lib/stage.js';
import { Hall, Film, loadHall, offscreen, EYE } from './hall.js';
import { paintScreens, sign } from './screens.js';

const V = (...a) => new THREE.Vector3(...a), TURN = Math.PI * 2;
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const slow = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * t * (t * (6 * t - 15) + 10); };
// Old tubes stutter before they stay on.
const relay = (t) => (t <= 0 ? 0 : t < 0.05 ? 0.9 : t < 0.11 ? 0.12 : t < 0.15 ? 0.7 : t < 0.2 ? 0.25 : 0.25 + 0.75 * ease((t - 0.2) / 0.55));

// Where the beam can take a visitor: marker, camera, what to look at, and the light circuit that belongs to it.
export const PLACES = {
  bench: { at: V(-12.6, 6.6, -7.5), from: V(-1.9, 4.6, -4.4), look: V(-12.8, 3.9, -7.8), circuit: 3 },
  terrarover: { at: V(-8.9, 3.2, -17.4), from: V(-2.0, 4.1, -8.6), look: V(-9.2, 1.3, -17.8), circuit: 4 },
  'space-invaders': { at: V(-11, 5.9, -27.6), from: V(-3.2, 3.6, -18.6), look: V(-11.5, 3.0, -27.6), circuit: 4 },
  arena: { at: V(0, 6.4, -34.6), from: V(0, 3.6, -7.4), look: V(0, 5.4, -36), circuit: 2 },
  control: { at: V(0, 12.6, -33.4), from: V(-3, 7.6, -11.5), look: V(0.4, 10.4, -36), circuit: 3 },
  'eureka-lite': { at: V(8.2, 5.7, -28.4), from: V(0.8, 3.2, -18.2), look: V(8.7, 2.7, -28.4), circuit: 5 },
  'rover-arm': { at: V(8.7, 6.4, -14.2), from: V(-1.2, 3.4, -4.6), look: V(8.4, 3.3, -14.4), circuit: 5 },
  'object-seeking-robot': { at: V(12, 5.4, -4.2), from: V(2.4, 3.0, 5.0), look: V(12.0, 2.6, -4.7), circuit: 5 },
};
const HEAD = (240 * Math.PI) / 180;                         // the robot looks towards the text

export async function laboratory(explorer, base, version, { small, onPlace, onIntro, onScanned }) {
  const { stage, rover } = explorer, data = await loadHall(base, version);
  const hall = new Hall(data, stage, { small }), film = new Film(small ? 2 : 4);
  const lab = { hall, film, place: null, seen: new Set(), intro: null, shift: 0 };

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
  let lift = 0;
  const now = { level: [0, 0, 0, 0, 0, 0], dots: 0, line: 0, ring: 0, power: 0, sector: 0, aim: 0, led: 0, phase: -2.4, swept: 0, spin: 0.55 };
  Object.assign(lab, { want, now });

  const apply = () => {
    hall.set(now.level, now);
    const k = now.level[0], rest = (now.level[1] + now.level[2]) / 2;
    stage.scene.environmentIntensity = 1.5 * (k * 0.5 + rest * 0.5) + 0.02 + now.dots * 0.05; lamps[0].intensity = power[0] * k; lamps[1].intensity = power[1] * Math.max(0.35 * k + 0.65 * rest, now.dots * 0.2); lamps[2].intensity = power[2] * now.level[3];
    led.material.uniforms.k.value = now.led; led.material.uniforms.a.value = -now.phase - HEAD;
    letters.material.color.setScalar(now.power); shade.material.opacity = 0.62 * Math.min(1, k * 1.2);
  };

  stage.compose = (w, h) => {
    // A machine that had to lower its resolution also skips the mirror image; the floor then reflects a stored picture.
    hall.u.body.value.z = HEAD; if (w > stage.host.clientWidth * 0.72) hall.reflect(stage.camera, w, h); else hall.u.mirrorOn.value = 0; hall.pixels.value = h / (2 * Math.tan((stage.camera.fov * Math.PI) / 360));
    film.draw(stage.scene, stage.camera, w, h, (scene, cam, ready) => { ready(); renderInto(scene, cam, w, h); });
  };
  // Keep the camera inside the hall and out of the robot.
  stage.route = (p, k) => { const r = Math.hypot(p.x, p.z), clear = 4.2; if (r < clear && r > 0.01) { p.x *= clear / r; p.z *= clear / r; } p.y += Math.sin(k * Math.PI) * 0.7; };
  stage.controls.addEventListener('change', () => { const p = stage.camera.position; p.x = Math.max(-13, Math.min(13, p.x)); p.z = Math.max(-33, Math.min(13.4, p.z)); p.y = Math.max(0.25, Math.min(10.5, p.y)); });

  // ---- the opening: a dot of light, a scan in the dark, then the lights come on one circuit at a time
  const LENGTH = 6.2;
  const path = (t) => {                                     // from the far left corner round to the front of the robot
    const k = slow(t / (LENGTH - 0.4)), a = stage.home.from, r1 = Math.hypot(a.x, a.z), a1 = Math.atan2(a.z, a.x), a0 = a1 + 1.45;
    const r = THREE.MathUtils.lerp(11.2, r1, k), an = THREE.MathUtils.lerp(a0, a1, k);
    stage.camera.position.set(Math.cos(an) * r, THREE.MathUtils.lerp(3.4, a.y, k), Math.sin(an) * r);
    stage.controls.target.set(0, THREE.MathUtils.lerp(1.5, stage.home.target.y, k), 0.9 * Math.sin(k * Math.PI));
  };
  lab.play = () => {
    if (still) { lab.finish(); return; }
    lab.leave(); lab.intro = 0; lab.scanTime = null; stage.tween = null; stage.controls.enabled = false; Object.assign(now, { level: [0, 0, 0, 0, 0, 0], dots: 0, line: 0, ring: 0, power: 0, led: 0, phase: -2.4, swept: 0 }); onIntro(0);
  };
  const direct = (dt) => {
    const t = (lab.intro += dt), L = now.level;
    now.led = t < 0.7 ? (t % 0.35 < 0.18 && t > 0.1 ? 1.4 : 0.1) : 1.2;
    const turn = slow((t - 0.6) / 3.1); now.phase = -2.4 + turn * TURN * 1.15; now.swept = turn * TURN * 1.15; now.dots = ease((t - 0.6) / 0.35) * (1 - ease((t - 4.0) / 1.5)); now.line = now.dots * 0.7;
    L[2] = relay(t - 2.9); L[1] = relay(t - 3.35); L[4] = L[5] = relay(t - 3.6); L[3] = relay(t - 3.15); L[0] = relay(t - 4.05);
    now.ring = relay(t - 3.9); now.power = relay(t - 3.7); path(t); onIntro(ease((t - 4.0) / 1.0));
    if (t >= LENGTH) lab.finish();
  };
  lab.finish = () => {
    lab.intro = null; stage.controls.enabled = true; now.swept = TURN; now.level.fill(1); Object.assign(now, { ring: 1, power: 1, led: 1, dots: 0 }); now.phase %= TURN;
    if (!stage.touched) { stage.camera.position.copy(stage.home.from); stage.controls.target.copy(stage.home.target); } stage.controls.update(); onIntro(1); stage.dirty = true; apply();
  };

  // ---- the scan: lights down, one full turn, every station that the beam meets lights up
  const SCAN = 4.6;
  lab.scan = () => { if (lab.intro !== null) lab.finish(); lab.leave(); lab.seen.clear(); lab.scanTime = still ? SCAN : 0; lab.from = now.phase; now.swept = 0; stage.dirty = true; onPlace(null); };
  const sweep = (dt) => {
    const t = (lab.scanTime += dt), k = ease((t - 0.35) / 3.2); now.phase = lab.from + k * TURN; now.swept = k * TURN;
    want.dots = t < 3.7 ? 1 : 0; want.line = 0.8; want.level = t < 3.75 ? [0.05, 0.035, 0.03, 0.06, 0.05, 0.05] : [1, 1, 1, 1, 1, 1]; want.ring = t < 3.7 ? 0.35 : 1; want.power = t < 3.7 ? 0.35 : 1;
    for (const [id, p] of Object.entries(PLACES)) { const gone = (((now.phase - Math.atan2(p.at.z, p.at.x)) % TURN) + TURN) % TURN; if (gone < now.swept) lab.seen.add(id); }
    if (t >= SCAN) { lab.scanTime = null; Object.keys(PLACES).forEach((id) => lab.seen.add(id)); now.swept = TURN; rest(); onScanned(); }
  };
  const rest = () => { Object.assign(want, { level: [1, 1, 1, 1, 1, 1], dots: 0, line: 0.4, ring: 1, power: 1, sector: 0 }); };

  // ---- the beam turns to a station and the camera follows it
  lab.go = (id) => {
    if (lab.intro !== null) lab.finish(); lab.scanTime = null; const p = PLACES[id]; lab.place = id; Object.keys(PLACES).forEach((k) => lab.seen.add(k)); now.swept = TURN;
    const level = [0.7, 0.65, 0.65, 0.7, 0.6, 0.6]; level[p.circuit] = 1.35; if (id === 'arena') level[3] = 1; if (p.at.z < -20) level[2] = Math.max(level[2], 1.1); else if (p.at.z < -8) level[1] = 1;
    Object.assign(want, { level, dots: 0.7, line: 0.8, ring: 0.7, sector: 0.3, aim: Math.atan2(p.at.z, p.at.x) }); now.aim = want.aim; now.hold = 0; stage.controls.maxDistance = 34;
    const wide = stage.camera.aspect < 0.8 ? 1.25 : 1; stage.look(p.from.clone().sub(p.look).multiplyScalar(wide).add(p.look), p.look, 2.1); onPlace(id); stage.dirty = true;
  };
  lab.leave = () => { if (!lab.place) return; lab.place = null; rest(); stage.goHome(); onPlace(null); stage.dirty = true; };

  // ---- the workshop: the robot rises off its turntable and comes apart while the beam passes through it
  lab.workshop = (on) => {
    if (lab.intro !== null) lab.finish(); if (on === !!lab.apart) return; if (lab.place) lab.leave(); lab.apart = on; lab.scanTime = null; lab.cut = on ? 1.5 : 0; stage.dirty = true; explorer.setApart(on ? 1 : 0);
    if (on) { Object.assign(want, { level: [1.15, 0.24, 0.16, 0.3, 0.22, 0.22], dots: 0.9, line: 0.8, ring: 1.2, power: 0.5, sector: 0 }); stage.touched = true; lab.fit(); } else { rest(); explorer.select(null, false); stage.touched = false; stage.goHome(); }
  };
  lab.fit = () => { const { clientWidth: w, clientHeight: h } = stage.host, a = (w > 900 ? w - 372 : w) / h, k = w < 700 ? 2.15 : Math.max(1, 1.3 / a); stage.look(V(4.6, 4.4, 8.6).multiplyScalar(k), V(0, 1.85, 0), 1.7); };
  // ---- leaving: the door slides open, or the beam fills the picture
  const flood = film.last.uniforms.flood; let out = null;
  lab.exit = (id, done) => {
    if (lab.intro !== null) lab.finish(); if (lab.apart) lab.workshop(false); if (still) { done(); return; } const door = id === 'arena', p = PLACES[id]; stage.controls.enabled = false; stage.controls.maxDistance = 40;
    if (door) { stage.look(V(0, 3.2, -15), V(0, 4.2, -36), 1.5); Object.assign(want, { level: [0.5, 0.6, 0.9, 0.6, 0.5, 0.5] }); } else if (p) { lab.go(id); stage.look(p.from.clone().lerp(p.look, 0.42), p.look, 1.15); }
    out = { t: 0, door, done, length: door ? 2.5 : p ? 1.25 : 0.6 }; stage.dirty = true;
  };
  lab.arrive = () => { out = null; hall.u.open.value = 0; flood.value = still ? 0 : 1; lab.place = null; rest(); stage.controls.enabled = true; stage.tween = null; stage.camera.position.copy(stage.home.from); stage.controls.target.copy(stage.home.target); stage.touched = false; onPlace(null); stage.dirty = true; };
  const leaving = (dt) => {
    if (!out) { if (flood.value > 0) { flood.value = Math.max(0, flood.value - dt * 1.5); return true; } return false; }
    out.t += dt; const t = out.t; if (out.door) { hall.u.open.value = slow((t - 0.35) / 1.3); if (t > 1.5 && !out.run) { out.run = true; stage.look(V(0, 4.2, -31.5), V(0, 4.4, -40), 1.1); } } flood.value = ease((t - (out.length - 0.5)) / 0.5); now.dots = Math.max(now.dots, flood.value);
    if (t >= out.length) { const { done } = out; out = null; done(); } return true;
  };

  lab.update = (dt) => {
    hall.clock.value += dt; const gone = leaving(dt);
    const up = lab.apart ? 0.85 : 0; if (Math.abs(up - lift) > 0.002) { lift += (up - lift) * (still ? 1 : 1 - Math.exp(-dt * 3.2)); table.position.y = 0.02 + lift; shade.scale.setScalar(1 + lift * 0.35); stage.dirty = true; }
    if (lab.cut > 0) { lab.cut -= dt; now.phase += dt * 5; if (lab.cut <= 0) { want.dots = 0; want.line = 0.5; } }
    const side = lab.place || lab.apart ? 1 : 0; if (Math.abs(side - lab.shift) > 0.001) { lab.shift += (side - lab.shift) * (still ? 1 : 1 - Math.exp(-dt * 3)); stage.onResize(stage.host.clientWidth, stage.host.clientHeight); stage.camera.updateProjectionMatrix(); stage.dirty = true; }
    if (!lab.place && !stage.tween && !out) stage.controls.maxDistance = lab.apart ? 19 : 11.5;
    if (lab.intro !== null) { direct(dt); apply(); return true; }
    if (lab.scanTime !== null && lab.scanTime !== undefined) sweep(dt);
    else if (lab.place) {
      const gap = (((want.aim + 0.35 * Math.sin((now.hold += dt) * 1.3) - now.phase + Math.PI) % TURN) + TURN) % TURN - Math.PI; now.phase += gap * (1 - Math.exp(-dt * 4)); if (now.hold > 1.9) { want.dots = 0; want.line = 0.35; }
    } else now.phase += dt * now.spin;
    let moving = 0; const k = still ? 1 : 1 - Math.exp(-dt * 6);
    const to = (o, key_, v) => { const d = v - o[key_]; if (Math.abs(d) > 0.002) { o[key_] += d * k; moving++; } else o[key_] = v; };
    want.level.forEach((v, i) => to(now.level, i, v)); for (const key_ of ['dots', 'line', 'ring', 'power', 'led']) to(now, key_, want[key_]); now.sector = now.dots > 0.02 ? want.sector : 0;
    apply(); return moving > 0 || gone;
  };
  apply();
  return lab;
}
