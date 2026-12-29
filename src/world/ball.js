// The yellow ball of Explore. My real robot follows a yellow ball, so here the visitor's pointer is what moves one: it rolls
// over the land after the pointer, and the robot on the ground goes after it with its own 18-curve planner. On its way the
// ball gives light, presses a track into the snow, knocks cones over and makes every street lamp it passes ring.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { sound } from '../lib/sound.js';
import { ROBOT } from '../sim/config.js';
import { WEST, EAST, TOP, BOTTOM } from './land.js';

export const RADIUS = 0.85;                                                                                         // drawn larger than the real one, so that it can be seen from up here
const GAP = 0.3, FAR = 95, SPEED = 74, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function ball(F, height) {
  const p = new THREE.Vector3(), v = new THREE.Vector3(), to = new THREE.Vector3(), axis = new THREE.Vector3(), q = new THREE.Quaternion(), R = F.roam, { torch, puff } = F.blocks.u, { lamps } = F.works;
  const paint = new THREE.MeshStandardMaterial({ color: '#ffc91f', roughness: 0.5, emissive: '#ffb400', emissiveIntensity: 0.62 }), line = new THREE.MeshStandardMaterial({ color: '#3a2c05', roughness: 0.8 });
  const o = new THREE.Group(), skin = new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 40, 26), paint); skin.castShadow = true; o.add(skin); for (const r of [0, Math.PI / 2]) { const t = new THREE.Mesh(new THREE.TorusGeometry(RADIUS * 0.992, 0.035, 8, 64), line); t.rotation.y = r; skin.add(t); } o.visible = false; F.works.group.add(o);
  // loose snow thrown up by the ball
  const N = 220, at = new Float32Array(N * 3).fill(-99), life = new Float32Array(N), go = new Float32Array(N * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('life', new THREE.BufferAttribute(life, 1));
  const dust = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: F.snow.u.px }, vertexShader: 'attribute float life; uniform float px; varying float a; void main(){ vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = clamp((.16 + .34 * (1. - life)) * px / max(-q.z, .1), 1., 26.); a = life * step(.01, life); }', fragmentShader: 'varying float a; void main(){ float k = smoothstep(1., 0., length(gl_PointCoord - .5) * 2.) * a; if (k < .01) discard; gl_FragColor = vec4(.8, .84, .9, k * .55); }' })); dust.frustumCulled = false; dust.renderOrder = 6; dust.layers.set(1); dust.visible = false; F.works.group.add(dust); let next = 0, busy = 0;
  const B = { on: false, p, v, state: '', hits: 0, way: 0 }; let rung = -1, last = [0, 0], up = 0, lost = 0, hush = 0;
  const throwUp = (n, k) => { if (F.snow.lie.value < 0.3 || still) return; for (; n > 0; n--) { const i = (next = (next + 1) % N), a = Math.random() * 6.283, s = (0.4 + Math.random()) * k; at.set([p.x + Math.cos(a) * 0.6, p.y - RADIUS * 0.8, p.z + Math.sin(a) * 0.6], i * 3); go.set([Math.cos(a) * s * 3 - v.x * 0.12, 2 + Math.random() * 5 * k, Math.sin(a) * s * 3 - v.z * 0.12], i * 3); life[i] = 1; busy = 1; } };
  let sink = 0; B.fade = (dt) => { if (!sink || B.on) return; sink = Math.max(0, sink - dt / 0.8); o.position.y -= dt * 4 * (1 - sink); torch.value.w *= Math.exp(-dt * 5); if (!sink) { o.visible = false; torch.value.w = 0; } };
  B.start = (x, z) => { if (still) return; sink = 0; B.on = o.visible = dust.visible = true; const y = height(x, z); p.set(x, y + 9, z); v.set(0, 0, 0); to.copy(p); last = [x, z]; up = 1; rung = -1; };
  // `soft`: the visitor flies off into a place, so the ball sinks into the snow and its light goes out slowly.
  B.stop = (soft) => { B.on = dust.visible = false; sink = soft && !still ? 1 : 0; if (!sink) { o.visible = false; torch.value.w = 0; } puff.value.w = 0; if (R.auto?.ball) R.chase(null); B.state = ''; };
  B.aim = (x, z) => { to.x = clamp(x, WEST - 9, EAST + 9); to.z = clamp(z, TOP - 9, BOTTOM + 9); };
  B.hop = () => { if (!B.on) return; v.y = Math.max(v.y, 0) + 15; up = 1; throwUp(26, 1.2); sound.play('hop'); };
  B.near = (x, z, r) => B.on && Math.hypot(p.x - x, p.z - z) < r;
  const step = (dt) => {
    let ax = (to.x - p.x) * 11 - v.x * 4.6, az = (to.z - p.z) * 11 - v.z * 4.6; const a = Math.hypot(ax, az), k = Math.min(1, 210 / (a || 1)); v.x += ax * k * dt; v.z += az * k * dt; const s = Math.hypot(v.x, v.z); if (s > SPEED) { v.x *= SPEED / s; v.z *= SPEED / s; }
    // A wall is a place where the ground jumps up by more than half the ball: it bounces off, one direction at a time.
    let hit = 0; const lift = p.y - RADIUS + 0.75; for (const c of ['x', 'z']) { const d = v[c] * dt, r = Math.sign(d) * RADIUS * 0.7, h = c === 'x' ? height(p.x + d + r, p.z) : height(p.x, p.z + d + r); if (h > lift + Math.abs(d) * 1.4) { hit = Math.max(hit, Math.abs(v[c])); v[c] *= -0.5; } else p[c] += d; }
    { const [rx, rz] = R.here(), cx = rx + Math.cos(R.yaw) * 0.75, cz = rz - Math.sin(R.yaw) * 0.75, dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz) || 0.01, r = 2.1 + RADIUS; if (d < r && p.y < height(rx, rz) + 3.2) { p.x = cx + (dx / d) * r; p.z = cz + (dz / d) * r; const w = (v.x * dx + v.z * dz) / d; if (w < 0) { v.x -= (dx / d) * w * 1.5; v.z -= (dz / d) * w * 1.5; hit = Math.max(hit, -w); } } }      // the robot is in the way too
    if (hit > 9) sound.play('knock', 0.12); const y = height(p.x, p.z) + RADIUS; v.y -= 42 * dt; p.y += v.y * dt; if (p.y <= y) { const drop = -v.y; if (up && drop > 7) { sound.play('knock', 0.12); throwUp(Math.min(30, drop * 1.6), 0.5 + drop / 22); } v.y = drop > 7 ? drop * 0.42 : Math.max(0, Math.min(16, (y - p.y) / dt)) * 0.85; up = drop > 7 ? 1 : 0; p.y = y; } else if (p.y > y + 0.7) up = 1; else if (!up && v.y < 1) p.y += (y - p.y) * 0.5;
  };
  B.update = (dt) => {
    if (!B.on) return; const x = p.x, z = p.z; for (let t = Math.min(dt, 0.06); t > 1e-4; t -= 0.012) step(Math.min(t, 0.012));
    const dx = p.x - x, dz = p.z - z, l = Math.hypot(dx, dz), s = l / Math.max(dt, 1e-3); B.way += l; if (l > 1e-4) skin.quaternion.premultiply(q.setFromAxisAngle(axis.set(dz / l, 0, -dx / l), l / RADIUS)); o.position.copy(p); torch.value.set(p.x - F.gx, p.y, p.z - F.gz, 1); puff.value.set(p.x - F.gx, p.y, p.z - F.gz, clamp(s / 40, 0.15, 1));
    if (!up && Math.hypot(p.x - last[0], p.z - last[1]) > 0.5) { F.snow.press(last[0], last[1], p.x, p.z, 1.25); last = [p.x, p.z]; if (s > 16 && Math.random() < s / 60) throwUp(2, s / 60); } else if (up) last = [p.x, p.z];
    // lamps
    let best = -1, bd = 62; lamps.at.forEach(([lx, lz], i) => { const d = (lx - p.x) ** 2 + (lz - p.z) ** 2; if (d < bd) { bd = d; best = i; } }); if (best >= 0 && best !== rung) { lamps.flare(best); sound.note(best * 2 + Math.floor(best / 5), 0.8); } rung = best;
    const n = F.works.cones.knock(p.x, p.z, RADIUS + 0.4, v.x, v.z); if (n) { B.hits += n; sound.play('part'); v.multiplyScalar(0.86); }
    if (busy) { busy = 0; for (let i = 0; i < N; i++) { if (life[i] <= 0) continue; busy = 1; life[i] = Math.max(0, life[i] - dt * 1.5); go[i * 3 + 1] -= dt * 13; for (let c = 0; c < 3; c++) at[i * 3 + c] += go[i * 3 + c] * dt; } g.attributes.position.needsUpdate = g.attributes.life.needsUpdate = true; }
    follow(dt);
  };
  // The robot goes after it and stops short of it, by the gap my real one is set to keep.
  const follow = (dt) => {
    const [rx, rz] = R.here(), d = Math.hypot(p.x - rx, p.z - rz), gap = d / 10 - ROBOT.front - RADIUS / 10; hush = Math.max(0, hush - dt); let state = B.state;
    if (d > FAR) { lost += dt; if (lost > 0.6) { R.chase(null); state = 'lost'; } } else { lost = 0; if (gap < GAP) { if (R.auto) { R.chase(null); } state = 'there'; } else if (R.auto || gap > GAP + 0.25) { R.chase(p.x - F.gx, p.z - F.gz); state = 'after'; } }
    if (state === B.state) return; B.state = state; if (state === 'there' && !hush) { hush = 4; sound.play('yes'); }
  };
  return B;
}
