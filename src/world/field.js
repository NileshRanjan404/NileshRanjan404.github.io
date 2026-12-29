// Directs the land outside the lab: which plot is under the camera, the light over it, and the way in and out of each place.
// The place you are in always has its middle at zero. Driving to the next plot moves the zero point, which nobody can see.
import * as THREE from 'three';
import { Stage, still, renderInto, gl } from '../lib/stage.js';
import { Film } from '../scenes/hall.js';
import { Spots } from '../lib/spots.js';
import { cursor } from '../lib/cursor.js';
import { Blocks, lightWall, WALL } from './blocks.js';
import { ease, rgb, shade, blend, step, noise } from './kit.js';
import { roadwork } from './roadwork.js';
import { SUNSET } from './sky.js';
import { Snow } from './snow.js';
import { MAP, PX, PZ, Chart, ground, pad, plot } from './land.js';

export { rgb, shade, blend, step, noise, bank } from './kit.js';

const V = (...a) => new THREE.Vector3(...a), caster = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), 0), hit = V();
export const SKY = { top: '#05070c', low: '#0d131d', fog: 0.0062, key: '#dfe9ff', power: 2.2, from: [-26, 40, 22], hemi: 0.5, wall: 0.42, rest: -84, height: WALL };

export class Field {
  constructor(host, { small, onChange, names }) {
    this.worlds = {}; this.small = small; this.onChange = onChange; this.sky = { ...SKY };
    const s = (this.stage = new Stage(host, { from: [0, 30, 50], target: [0, 0, 0], fov: 32, min: 8, max: 130, floor: 0, light: 1, label: 'A floor of steel blocks that turns into each project. Drag to look around. The controls are in the panel.' }));
    s.paused = true; s.camera.near = 0.4; s.camera.far = 420; s.controls.maxPolarAngle = 1.5; s.canvas.style.touchAction = 'none'; s.controls.enableZoom = true; s.scene.background = null;
    this.lamps = s.scene.children.filter((o) => o.isDirectionalLight); const [key, rim, fill] = this.lamps; rim.color.set('#ffc85a'); fill.intensity = 0;
    key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); s.shadowSize(46); Object.assign(key.shadow.camera, { near: 5, far: 150 }); key.shadow.camera.updateProjectionMatrix(); key.shadow.normalBias = 0.35; key.shadow.bias = -0.0006; key.shadow.radius = 3;
    this.hemi = new THREE.HemisphereLight('#9fb6dd', '#0a0d13', 0.5); s.scene.add(this.hemi); s.scene.fog = new THREE.FogExp2('#0d131d', 0.0085);
    this.blocks = new Blocks(s.scene, { cutsX: [-82, -80, 80, -36, -32, -6, -4, 4, 6, 32, 36, 82], cutsZ: [-105, -103, 41, -48, -25, -21, 21, 25, 43] });
    this.wall = lightWall(this.blocks.u); s.scene.add(this.wall);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#04060a', fog: false })); under.position.y = -7; s.scene.add(under);   // dark below, so that no light shows through the joints
    this.open_ = this.blocks.raw = (x, z, b) => this.landAt(x, z, b); this.dome(); this.environment(); this.works = roadwork(s.scene, this.blocks, names, this.skyU, small);
    this.snow = new Snow(this, small); this.film = new Film(small ? 2 : 4); this.film.last.uniforms.bloom.value = 0.42; this.film.last.uniforms.exposure.value = 1.2; this.keys = new Set(); this.shift = 0; this.want = 0; this.origin = [0, 0]; this.lands = {}; this.scapes = {}; this.chart = new Chart(); s.cap = small ? 1.1e6 : 2.3e6;
    s.compose = (w, h) => this.film.draw(s.scene, s.camera, w, h, (scene, cam, ready) => { ready(); renderInto(scene, cam, w, h); });
    s.onResize = (w, h) => this.frame(w, h); s.update = (dt) => this.update(dt); s.solo = true; s.before = () => this.world?.before?.(); s.after = () => { this.world?.after?.(); if (this.fly?.on) this.fly.spots.place(); else this.world?.spots?.place(); };
    this.pointer(); s.busy = () => !!this.move || !!this.fly?.trip || !!this.roam?.ride || this.film.last.uniforms.flood.value > 0; s.resize();
  }
  add(world) { this.worlds[world.id] = world; this.lands[world.id] = (x, z, b) => world.land(x, z, b); this.scapes[world.id] = (x, z, b) => (world.scape ?? world.land)(x, z, b); this.stage.scene.add(world.group); world.spots?.el && (world.spots.el.hidden = true); return world; }

  // ---- the land
  get map() { return MAP; }
  get gx() { return this.origin[0] * PX; } get gz() { return this.origin[1] * PZ; }
  landAt(x, z, b) { this.whole ??= ground(this.lands); this.seen_ ??= ground(this.scapes); return (this.fly?.on ? this.seen_ : this.whole)(x + this.gx, z + this.gz, b); }
  // The same, but with the gate behind the robot shut.
  inside(id) { const f = ground(this.lands, id); return (x, z, b) => f(x + this.gx, z + this.gz, b); }
  // Makes a plot the middle of everything. All things in the scene move by the same amount.
  settle(i, j) {
    const dx = (this.origin[0] - i) * PX, dz = (this.origin[1] - j) * PZ; this.origin = [i, j]; this.works.settle(i * PX, j * PZ); if (dx || dz) { const d = V(dx, 0, dz), s = this.stage; this.blocks.shift(dx, dz); s.camera.position.add(d); s.controls.target.add(d); if (s.tween) for (const k of ['a', 'b', 'c', 'd']) s.tween[k].add(d); this.roam?.shift(dx, dz); if (this.world) this.world.moved?.(dx, dz); }
    for (const [id, w] of Object.entries(this.worlds)) if (MAP[id]) { const [a, b] = MAP[id]; w.group.position.set((a - i) * PX, 0, (b - j) * PZ); }
  }
  // Only neighbours are drawn, and none while a place has the stage to itself.
  get high() { return !!this.fly && (this.fly.on || (this.fly.diving && !!this.move)); }
  show() { const alone = this.world && this.world !== this.roam && !this.move; this.works.open(this.world && this.world !== this.roam ? this.world.id : null); for (const [id, w] of Object.entries(this.worlds)) if (MAP[id]) { const p = w.group.position; w.group.visible = w === this.world || this.high || (!alone && Math.abs(p.x) < PX * 1.2 && Math.abs(p.z) < PZ * 1.2); } }
  // The air between the ground (k = 0) and high above the land (1): fog, how far one sees, the hills, and how wide the shadows reach.
  air(k, size, at) {
    const s = this.stage, c = s.camera, key = s.key, w = this.works.far.userData.wide, far = 420 + k * 1900, q = size / 46, o = this.sky.from; if (Math.abs(c.far - far) > 1) { c.far = far; c.updateProjectionMatrix(); }
    s.scene.fog.density = (this.small ? 0.5 : 1) * this.sky.fog * (1 - k) ** 3 + 0.00055 * k; w.set(-this.gx, -191 - this.gz, 1 + k * 1.75, k);
    if (size !== this.reach) { this.reach = size; Object.assign(key.shadow.camera, { near: 5, far: 150 * q }); s.shadowSize(size); Object.assign(key.shadow.camera, { near: 5, far: 150 * q }); key.shadow.camera.updateProjectionMatrix(); key.shadow.normalBias = 0.35 * Math.min(4, q); }
    const g = (size * 2) / key.shadow.mapSize.x * 8, x = Math.round(at.x / g) * g, z = Math.round(at.z / g) * g; key.target.position.set(x, 0, z); key.position.set(x + o[0] * 1.4 * q, o[1] * 1.4 * q, z + o[2] * 1.4 * q);
  }
  follow(x, z) { const s = this.stage, k = s.key; k.target.position.set(x, 0, z); this.sun = [x, z]; }

  // Sky that takes the wall's glow where the wall stands.
  dome() {
    const u = (this.skyU = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, dusk: this.blocks.u.lamps, wallZ: this.blocks.u.wallZ, wallLevel: this.blocks.u.wallLevel, wallColor: this.blocks.u.wallColor });
    const m = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, low, wallColor; uniform float wallZ, wallLevel, dusk; ${SUNSET}
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + 1.), f.x), f.y); }
        void main(){ vec3 n = normalize(d); float h = max(n.y, 0.), toward = smoothstep(-.2, 1., n.z * sign(wallZ - cameraPosition.z)), near_ = 30. / (30. + abs(wallZ - cameraPosition.z));
        vec3 c = mix(low, top, smoothstep(0., .5, h)) + mix(vec3(1., .5, .1), wallColor, .4) * wallLevel * toward * (.12 + near_ * .6) * exp(-h * 7.);
        if (dusk > .02 && n.y > -.05) {
          vec3 glow = sunset(n, h); vec2 q = n.xz / (h + .12); float veil = n2(q * vec2(.5, 1.7) + 3.) * .55 + n2(q * vec2(1.3, 4.1)) * .3 + n2(q * vec2(3.1, 9.)) * .15, band = smoothstep(.5, .78, veil) * smoothstep(.02, .12, h) * smoothstep(.75, .2, h);
          c += glow * dusk * (1. + band * 1.1) + band * dusk * vec3(.02, .022, .035);
          vec2 s = vec2(atan(n.z, n.x) * 60., n.y * 75.), e = fract(s) - .5; float r = h2(floor(s)); c += step(.965, r) * smoothstep(.13, .0, length(e + (vec2(h2(floor(s) + 7.), h2(floor(s) + 3.)) - .5) * .6)) * smoothstep(.14, .5, h) * (1. - band) * dusk * (r - .95) * 22. * vec3(.8, .88, 1.);
        } gl_FragColor = vec4(c, 1.); }` }));
    m.frustumCulled = false; m.renderOrder = -10; this.stage.scene.add(m); this.domeMesh = m;
  }
  // What the metal reflects: a dark hall with three long lamps.
  environment() {
    const sc = new THREE.Scene(), box = (c, k, w, h, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); sc.add(m); };
    sc.background = new THREE.Color('#0a0f18'); box('#dfeaff', 5, 16, 1.6, [-3, 9, 3]); box('#bcd2ff', 3, 14, 1.2, [6, 8, -5]); box('#d8c39a', 0.7, 24, 2, [0, 1.5, -12]); box('#6f8fc4', 0.7, 24, 8, [0, 5, 14]);
    const r = gl(), pm = new THREE.PMREMGenerator(r); this.stage.scene.environment = pm.fromScene(sc, 0.02, 0.1, 100).texture; r.setRenderTarget(null); pm.dispose(); this.stage.scene.environmentIntensity = 0.55;
  }
  frame(w, h) {
    const c = this.stage.camera, side = w > 900; c.fov = (side ? 32 : 40) + 12 * (1 - this.shift);
    c.setViewOffset(w, h, side ? 186 * this.shift : 0, side ? h * 0.01 : h * 0.135 * this.shift, w, h);
    if (this.world?.view && !this.stage.touched && !this.move) { const [f, t] = this.view(this.world); c.position.copy(f); this.stage.controls.target.copy(t); }
  }
  // Pulls the camera back on narrow screens so that the whole scene still fits.
  view(world, v = world.view) {
    const w = this.stage.host.clientWidth, h = this.stage.host.clientHeight; if (w < 700 && v.tall) return [V(...v.tall), V(...(v.low ?? v.target))]; const a = (w > 900 ? w - 372 : w) / (w > 900 ? h : h * 0.62), k = Math.max(1, (v.wide ?? 1.35) / a * (w > 900 ? 1 : 0.8)), t = V(...v.target);
    return [V(...v.from).sub(t).multiplyScalar(Math.min(k, 2.3)).add(t), t];
  }
  home() { if (!this.world?.view) { this.stage.touched = false; return; } this.stage.chase = null; this.stage.touched = false; const [f, t] = this.view(this.world); this.stage.look(f, t, 1.2); }

  // Enters the place whose plot the robot stands on. The ground rises around the robot, and the camera climbs to the place's own view.
  enter(id, pose = null) {
    const next = this.worlds[id], s = this.stage; this.settle(...MAP[id]); s.chase = null; s.tween = null; s.touched = false; s.dirty = true; this.world?.stop?.();
    this.next = next; this.chart.places.add(id); this.markPlot(id); this.chart.save(); this.onChange(id);
    const [f, t] = this.view(next); s.controls.minDistance = 6; s.controls.maxDistance = Math.max(next.view.max ?? 110, f.distanceTo(t) * 1.2); s.controls.maxPolarAngle = 1.56; s.controls.enabled = false; s.controls.enablePan = s.controls.zoomToCursor = true; s.controls.screenSpacePanning = false;
    const [px, pz] = pose ? [pose.x, pose.z] : [0, 39]; const high = this.fly?.diving; for (const i of this.blocks.centre(0, -31)) this.blocks.move(i, -6); this.world = next; next.start?.(); next.pose?.(pose); this.dim = null; if (high) { this.blocks.build((x, z, b) => this.seen_(x + this.gx, z + this.gz, b), () => 0, 0.1); this.blocks.finish(); } const land = (this.blocks.raw = this.inside(id)); this.closed = id; this.blocks.list.forEach((b) => { b.lit = true; });
    this.blocks.build(land, still ? () => 0 : (b) => Math.max(0, Math.hypot(b.x - px, b.z - pz) - 14) / 95 + b.r * 0.12, 0.75); this.want = 1; this.follow(0, 0); this.fromSky = { ...this.sky }; this.roam?.park(id, pose);
    if (still) { this.blocks.finish(); this.shift = 1; this.stage.resize(); this.paintSky(this.fromSky, { ...SKY, ...next.sky }, 1); s.camera.position.copy(f); s.controls.target.copy(t); s.controls.enabled = true; this.show(); this.film.last.uniforms.flood.value = 0; return; }
    if (!pose && !high) { s.camera.position.copy(f).add(V(0, -f.y * 0.5, 10)); s.controls.target.copy(t).add(V(0, 2, -10)); }
    this.move = { t: 0, T: high ? Math.max(1.7, Math.min(2.5, 1 + s.camera.position.distanceTo(f) / 260)) : 1.7, f, t0: t, a: s.camera.position.clone(), b: s.controls.target.clone(), z0: this.blocks.u.wallZ.value }; this.show();
  }
  // Everything on a visited plot counts as mapped, so it is still there on the way back.
  markPlot(id) { const [i, j] = MAP[id]; for (let x = -84; x <= 84; x += 4) for (let z = -107; z <= 45; z += 4) { const k = this.blocks.find(x, z), b = this.blocks.list[k], h = this.lands[id](x, z, b)[0]; if (Math.hypot(x, z) < 52) this.chart.mark(i * PX + x, j * PZ + z, h > 1.6 ? 2 : 1); } }
  // Back to the wheel, from wherever the robot is now.
  leave() {
    const w = this.world; if (!this.roam || w === this.roam) return; const pose = w?.out?.(); w?.stop?.(); this.move = null; this.world = this.roam; this.next = null; this.closed = null; this.blocks.raw = this.open_; this.want = 0; this.stage.tween = null; this.dim = null; this.fromSky = { ...this.sky }; this.roam.start(pose); this.show();
    this.blocks.list.forEach((b, i) => { if (Math.abs(b.x) < 8 && b.z > 18 && b.z < 32) this.blocks.aim(i, this.landAt(b.x, b.z, b), b.r * 0.1); });
  }
  paintSky(a, b, k) {
    const c = new THREE.Color(), n = (key) => a[key] + (b[key] - a[key]) * k, col = (key, out) => out.set(a[key]).lerp(c.set(b[key]), k), s = this.stage;
    col('top', this.skyU.top.value); col('low', this.skyU.low.value); s.scene.fog.color.copy(this.skyU.low.value); s.scene.fog.density = n('fog') * (this.small ? 0.5 : 1); col('key', s.key.color); s.key.intensity = n('power') * 1.55;
    const from = a.from.map((v, i) => v + (b.from[i] - v) * k); s.key.position.set(...from).multiplyScalar(1.4).add(s.key.target.position); this.hemi.intensity = n('hemi') * 1.9; s.scene.environmentIntensity = 0.35 + n('hemi') * 0.9;
    this.sky = { ...b, ...Object.fromEntries(['fog', 'power', 'hemi', 'wall', 'height'].map((q) => [q, n(q)])), from, top: `#${this.skyU.top.value.getHexString()}`, low: `#${this.skyU.low.value.getHexString()}`, key: `#${s.key.color.getHexString()}` };
  }
  // Changes the light of the current world, for example to darken the room.
  light(sky, seconds = 0.8) { this.dim = { t: 0, seconds: still ? 0.01 : seconds, a: { ...this.sky }, b: { ...SKY, ...this.world.sky, ...sky } }; this.stage.dirty = true; }
  // Inside a place the camera may go anywhere round it, but it stays on the plot and out of the ground.
  hold() {
    const { camera: { position: p }, controls: { target: t } } = this.stage, x = Math.max(-46, Math.min(46, t.x)), z = Math.max(-46, Math.min(40, t.z)), y = Math.max(0, Math.min(16, t.y));
    p.x += x - t.x; p.y += y - t.y; p.z += z - t.z; t.set(x, y, z); const low = Math.max(0, this.blocks.height(p.x, p.z)) + 1.6; if (p.y < low) { p.y = low; } this.stage.camera.lookAt(t);
  }
  // Rebuilds the floor inside a world, as a ripple from one point.
  reshape(land, x = 0, z = 0, speed = 60) { void land; this.blocks.build((this.blocks.raw = this.inside(this.world.id)), still ? () => 0 : (b) => Math.hypot(b.x - x, b.z - z) / speed, 0.6); if (still) this.blocks.finish(); this.stage.dirty = true; }

  update(dt) {
    const s = this.stage, u = this.blocks.u, m = this.move, level = this.film.last.uniforms.flood; let busy = false; if (!this.world) return false;
    if (level.value > 0) { level.value = Math.max(0, level.value - dt * 1.6); busy = true; }
    busy = this.works.gates(dt) || busy;
    // The picture moves aside for the panel, starting and ending gently.
    if (this.want !== this.goal_) { this.goal_ = this.want; this.slide = { a: this.shift, t: 0 }; }
    if (this.shift !== this.want) { const q = this.slide; q.t = still ? 1 : Math.min(1, q.t + dt / 1.5); this.shift = q.t === 1 ? this.want : q.a + (this.want - q.a) * ease(q.t); s.onResize(s.host.clientWidth, s.host.clientHeight); s.camera.updateProjectionMatrix(); busy = true; }
    if (m) {
      m.t += dt; const { T } = m, k = ease(m.t / T), b = { ...SKY, ...this.world.sky }; this.paintSky(this.fromSky, b, k); u.wallZ.value = m.z0 + (b.rest - m.z0) * k;
      s.camera.position.lerpVectors(m.a, m.f, k); s.controls.target.lerpVectors(m.b, m.t0, k); if (m.t >= T) { this.move = null; s.controls.enabled = true; this.show(); } busy = true;
    } else if (this.dim) { const d = this.dim; d.t += dt; const k = ease(d.t / d.seconds); this.paintSky(d.a, d.b, k); if (k >= 1) this.dim = null; busy = true; }
    const out = this.world === this.roam; u.lamps.value += ((out ? 1 : 0.45) - u.lamps.value) * Math.min(1, dt * (m ? 3 * ease(m.t / m.T) : 3)); if (!out && this.world.id !== 'arena') u.body.value.w = 0;
    u.wallLevel.value = this.sky.wall; u.wallH.value = this.sky.height; if (still && this.world !== this.roam) u.wallZ.value = this.sky.rest;
    this.wall.position.z = u.wallZ.value; this.wall.position.x = s.controls.target.x; this.wall.visible = u.wallLevel.value > 0.01; const rim = this.lamps[1], dz = u.wallZ.value - s.controls.target.z; rim.target = s.key.target; rim.position.set(s.key.target.position.x, 9, s.key.target.position.z + Math.sign(dz || 1) * 30); rim.intensity = u.wallLevel.value * 2.4 * (1 - Math.abs(dz) / Math.hypot(dz, WALL * 6));
    busy = this.blocks.update(dt, true) || busy; busy = this.world.update(dt) || busy; this.fly?.air(dt); busy = this.snow.update(dt, this.world === this.roam || !!this.fly?.diving, this.fly?.k ?? 0) || busy; if (this.world !== this.roam) this.roam?.rest(dt);
    if (this.world !== this.roam && !m && !s.tween && s.touched) this.hold();
    return busy;
  }

  // Pointer and keys go to whichever world is on.
  pointer() {
    const s = this.stage, c = s.canvas; let held = null, down = null, off = V();
    const ground = (e, y = 0) => { plane.constant = -y; return s.ray(e, caster).ray.intersectPlane(plane, hit) ? hit.clone() : null; }, on = () => (this.move ? null : this.world);
    c.addEventListener('pointerdown', (e) => {
      if (this.fly?.on) { this.fly.point('down', e); return; } if (e.button) return; down = [e.clientX, e.clientY]; held = on()?.grab?.(s.ray(e, caster), e) ?? null; if (!held) return;
      s.controls.enabled = false; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; cursor.set('held'); this.aim(null); const p = ground(e, held.y ?? 0); off = p && held.at ? held.at.clone().sub(p) : V();
    }, true);
    c.addEventListener('pointermove', (e) => {
      if (this.fly?.on) { this.fly.point('move', e); return; }
      if (held) { const p = ground(e, held.y ?? 0); if (p) on()?.drag?.(held, p.add(off), e); s.dirty = true; } else if (e.pointerType === 'mouse' && !e.buttons) { this.cue(e, on(), ground(e)); }
    });
    c.addEventListener('pointerleave', (e) => { if (this.fly?.on) this.fly.point('leave', e); this.aim(null); });
    const end = (e) => {
      if (this.fly?.on) { this.fly.point(e.type === 'pointerup' ? 'up' : 'cancel', e); held = down = null; return; }
      const moved = !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7;
      if (held) { on()?.drop?.(held, moved); s.controls.enabled = true; c.style.cursor = 'default'; cursor.set('look'); } else if (!moved && e.type === 'pointerup') { const p = ground(e), w = on(); if (p || w?.high) w?.tap?.(p, s.ray(e, caster)); }
      held = down = null; s.dirty = true;
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    this.canvasReady = true; const typing = (e) => e.target.closest?.('input, textarea, dialog') || document.querySelector('dialog[open]');
    addEventListener('keydown', (e) => { if (s.paused || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; if (e.target.closest?.('button, a') && (e.key === ' ' || e.key === 'Enter')) return; if (on()?.key?.(e.key, true, e)) e.preventDefault(); });
    addEventListener('keyup', (e) => { if (!s.paused) this.world?.key?.(e.key, false, e); });
  }
  // The point of the ground (not the flat plane) under a ray.
  // Before the click: what is under the pointer, and what would happen there. A world's cue() returns [state, words, spot, size].
  cue(e, world, p) {
    const s = this.stage, ray = s.ray(e, caster), g = world?.grab?.(ray, e, true); if (g) { s.canvas.style.cursor = 'grab'; cursor.set('drag', world.grip?.(g) ?? 'Drag me'); this.aim(g.at ? g.at : null, 2.2); return; }
    const q = world?.cue?.(p, ray) ?? ['look']; s.canvas.style.cursor = q[0] === 'look' ? 'default' : 'pointer'; cursor.set(q[0], q[1]); this.aim(q[2] ?? null, q[3], q[0] === 'no', q[4]);
  }
  // A ring on the ground where the click would land.
  aim(p, r = 1.6, bad = false, square = false) {
    const m = (this.mark ??= (() => { const o = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.95 })); o.renderOrder = 9; o.layers.set(1); o.visible = false; o.userData.shape = [o.geometry, new THREE.RingGeometry(0.965, 1, 4, 1, Math.PI / 4).rotateX(-Math.PI / 2)]; this.stage.scene.add(o); return o; })()); m.geometry = m.userData.shape[square ? 1 : 0];
    if (!p) { if (m.visible) { m.visible = false; this.stage.dirty = true; } return; } m.visible = true; m.position.set(p.x, (p.y ?? 0) + 0.12, p.z); m.scale.setScalar(r); m.material.color.set(bad ? '#ff5a45' : '#ffc21a').multiplyScalar(1.5); this.stage.dirty = true;
  }
  hitGround(ray) { const p = V(); for (let t = 5; t < 260; t += 0.7) { ray.at(t, p); const h = this.blocks.height(p.x, p.z); if (p.y <= h) return p.setY(h); } return null; }
  spots(items, anchor, onPick) { const el = document.createElement('div'); el.className = 'spots field-spots'; el.hidden = true; this.stage.host.append(el); const s = new Spots(el, this.stage, items, { anchor, onPick, focusable: true }); return s; }
}

// ---- small things several worlds use
export const std = (color, roughness = 0.6, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
export const mesh = (g, m, p = [0, 0, 0], parent = null) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; parent?.add(o); return o; };
// A column of light that marks a goal.
export function beacon(colour = '#ffc21a', r = 1.1, h = 13) {
  const g = new THREE.Group(), u = { c: { value: new THREE.Color(colour) }, k: { value: 1 } };
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40, 1, true).translate(0, h / 2, 0), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float y; uniform vec3 c; uniform float k; void main(){ gl_FragColor = vec4(c * k * (pow(1. - y, 2.5) * .8 + exp(-y * 40.) * 2.), 1.); }' }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.94, r * 1.12, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(1.8), transparent: true, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.06;
  g.add(m, ring); g.traverse((o) => { o.layers.set(1); o.renderOrder = 3; }); g.userData.u = u; return g;
}
// Text painted on a flat plate.
export function plate(lines, { w = 10, h = 3, px = 64, size = 1, colour = '#e6edf3', align = 'center' } = {}) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = w * px; c.height = h * px; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.userData.write = (rows) => { x.clearRect(0, 0, c.width, c.height); x.textAlign = align; x.textBaseline = 'middle'; rows.forEach(([text, k = 1, col = colour], i) => { x.font = `650 ${px * size * k}px -apple-system, "Segoe UI", Inter, Helvetica, sans-serif`; x.fillStyle = col; x.fillText(text, align === 'center' ? c.width / 2 : px * 0.2, (c.height * (i + 0.5)) / rows.length); }); t.needsUpdate = true; };
  m.userData.write(lines); return m;
}
// A string of small lights: paths and trails.
export class Trail {
  constructor(parent, max = 300, r = 0.12, colour = '#ffc21a') { this.max = max; this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(1.7) }), max); this.m.count = 0; this.m.frustumCulled = false; this.m.layers.set(1); this.i = 0; this.t = new THREE.Matrix4(); parent.add(this.m); }
  clear() { this.i = this.m.count = 0; }
  push(x, y, z) { this.m.setMatrixAt(this.i % this.max, this.t.makeTranslation(x, y, z)); this.i++; this.m.count = Math.min(this.max, this.i); this.m.instanceMatrix.needsUpdate = true; }
  set(points) { this.clear(); points.slice(0, this.max).forEach((p) => this.push(p.x, p.y, p.z)); }
}
