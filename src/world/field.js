// Directs the second half of the facility: the floor of blocks, the wall of light that rebuilds it, and the camera.
import * as THREE from 'three';
import { Stage, still, renderInto, gl } from '../lib/stage.js';
import { Film } from '../scenes/hall.js';
import { Spots } from '../lib/spots.js';
import { Blocks, lightWall, WALL } from './blocks.js';

const V = (...a) => new THREE.Vector3(...a), caster = new THREE.Raycaster(), plane = new THREE.Plane(V(0, 1, 0), 0), hit = V();
const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const SKY = { top: '#05070c', low: '#0d131d', fog: 0.0062, key: '#dfe9ff', power: 2.2, from: [-26, 40, 22], hemi: 0.5, wall: 0.42, rest: -84, height: WALL };

export class Field {
  constructor(host, { small, onChange }) {
    this.worlds = {}; this.small = small; this.onChange = onChange; this.sky = { ...SKY };
    const s = (this.stage = new Stage(host, { from: [0, 30, 50], target: [0, 0, 0], fov: 32, min: 8, max: 130, floor: 0, light: 1, label: 'A floor of steel blocks that turns into each project. Drag to look around. The controls are in the panel.' }));
    s.paused = true; s.camera.near = 0.4; s.camera.far = 420; s.controls.maxPolarAngle = 1.5; s.canvas.style.touchAction = 'none'; s.controls.enableZoom = true; s.scene.background = null;
    this.lamps = s.scene.children.filter((o) => o.isDirectionalLight); const [key, rim, fill] = this.lamps; rim.color.set('#ffc85a'); fill.intensity = 0;
    key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048); s.shadowSize(46); Object.assign(key.shadow.camera, { near: 5, far: 150 }); key.shadow.camera.updateProjectionMatrix(); key.shadow.normalBias = 0.12; key.shadow.bias = -0.0006; key.shadow.radius = 3;
    this.hemi = new THREE.HemisphereLight('#9fb6dd', '#0a0d13', 0.5); s.scene.add(this.hemi); s.scene.fog = new THREE.FogExp2('#0d131d', 0.0085);
    this.blocks = new Blocks(s.scene, { area: small ? { x0: -64, x1: 64, z0: -91, z1: 45 } : undefined, cutsX: [-36, -32, 32, 36], cutsZ: [-25, -21, 21, 25] });
    this.wall = lightWall(this.blocks.u); s.scene.add(this.wall); this.dome(); this.environment();
    this.film = new Film(small ? 2 : 4); this.film.last.uniforms.bloom.value = 0.42; this.film.last.uniforms.exposure.value = 1.2; this.keys = new Set(); this.shift = 1;
    s.compose = (w, h) => this.film.draw(s.scene, s.camera, w, h, (scene, cam, ready) => { ready(); renderInto(scene, cam, w, h); });
    s.onResize = (w, h) => this.frame(w, h); s.update = (dt) => this.update(dt); s.after = () => { this.world?.after?.(); this.world?.spots?.place(); };
    this.pointer(); s.resize();
  }
  add(world) { this.worlds[world.id] = world; return world; }

  // Sky that takes the wall's glow where the wall stands.
  dome() {
    const u = (this.skyU = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, wallZ: this.blocks.u.wallZ, wallLevel: this.blocks.u.wallLevel, wallColor: this.blocks.u.wallColor });
    const m = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 top, low, wallColor; uniform float wallZ, wallLevel; void main(){ vec3 n = normalize(d); float h = max(n.y, 0.), toward = smoothstep(-.2, 1., n.z * sign(wallZ - cameraPosition.z)), near_ = 30. / (30. + abs(wallZ - cameraPosition.z));
        vec3 c = mix(low, top, smoothstep(0., .5, h)) + mix(vec3(1., .5, .1), wallColor, .4) * wallLevel * toward * (.12 + near_ * .6) * exp(-h * 7.); gl_FragColor = vec4(c, 1.); }` }));
    m.frustumCulled = false; m.renderOrder = -10; this.stage.scene.add(m); this.domeMesh = m;
  }
  // What the metal reflects: a dark hall with three long lamps.
  environment() {
    const sc = new THREE.Scene(), box = (c, k, w, h, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); sc.add(m); };
    sc.background = new THREE.Color('#0a0f18'); box('#dfeaff', 5, 16, 1.6, [-3, 9, 3]); box('#bcd2ff', 3, 14, 1.2, [6, 8, -5]); box('#ffcf74', 2.2, 24, 2, [0, 1.5, -12]); box('#6f8fc4', 0.7, 24, 8, [0, 5, 14]);
    const r = gl(), pm = new THREE.PMREMGenerator(r); this.stage.scene.environment = pm.fromScene(sc, 0.02, 0.1, 100).texture; r.setRenderTarget(null); pm.dispose(); this.stage.scene.environmentIntensity = 0.55;
  }
  frame(w, h) {
    const c = this.stage.camera, side = w > 900; c.fov = side ? 32 : 40;
    c.setViewOffset(w, h, side ? 186 * this.shift : 0, side ? h * 0.01 : h * 0.17 * this.shift, w, h);
    if (this.world && !this.stage.touched && !this.move) { const [f, t] = this.view(this.world); c.position.copy(f); this.stage.controls.target.copy(t); }
  }
  // Pulls the camera back on narrow screens so that the whole scene still fits.
  view(world, v = world.view) {
    const w = this.stage.host.clientWidth, h = this.stage.host.clientHeight; if (w < 700 && v.tall) return [V(...v.tall), V(...(v.low ?? v.target))]; const a = (w > 900 ? w - 372 : w) / (w > 900 ? h : h * 0.62), k = Math.max(1, (v.wide ?? 1.35) / a * (w > 900 ? 1 : 0.8)), t = V(...v.target);
    return [V(...v.from).sub(t).multiplyScalar(Math.min(k, 2.3)).add(t), t];
  }
  home() { this.stage.chase = null; this.stage.touched = false; const [f, t] = this.view(this.world); this.stage.look(f, t, 1.2); }

  // Sends the wall of light through the room. It starts behind the camera, and everything it passes is rebuilt.
  go(id, { flood = 0 } = {}) {
    const next = this.worlds[id], s = this.stage; if (!next || (this.world === next && !this.move)) return;
    this.next?.stop?.(); if (this.next) this.next.group.visible = false;
    this.next = next; this.onChange(next); s.chase = null; s.tween = null; s.touched = false; s.dirty = true;
    const [f, t] = this.view(next), d = f.clone().sub(t); s.controls.minDistance = next.view.min ?? 14; s.controls.maxDistance = Math.max(next.view.max ?? 110, d.length() * 1.2); s.controls.enabled = false;
    if (still) { this.blocks.build(next.land, () => 0); this.blocks.finish(); this.swap(); this.mix = 1; this.fromSky = { ...SKY, ...next.sky }; this.paintSky(this.fromSky, this.fromSky, 1); this.blocks.u.wallZ.value = this.fromSky.rest; s.camera.position.copy(f); s.controls.target.copy(t); s.controls.enabled = true; this.film.last.uniforms.flood.value = 0; return; }
    this.move = { t: 0, f, t0: t, a: flood ? f.clone().add(V(0, -f.y * 0.55, 8)) : s.camera.position.clone(), b: flood ? t.clone().add(V(0, 2, -14)) : s.controls.target.clone(), flood, z0: Math.max(f.z, s.camera.position.z) + (flood ? 1 : 24), swapped: false };
    this.fromSky = { ...this.sky }; this.blocks.build(next.land, () => Infinity, 0.75);
  }
  swap() {
    if (this.world && this.world !== this.next) { this.world.stop?.(); this.world.group.visible = false; }
    this.world = this.next; const w = this.world; if (!w.group.parent) this.stage.scene.add(w.group); w.group.visible = true; w.start?.(); if (this.move) this.move.swapped = true;
  }
  paintSky(a, b, k) {
    const c = new THREE.Color(), n = (key) => a[key] + (b[key] - a[key]) * k, col = (key, out) => out.set(a[key]).lerp(c.set(b[key]), k), s = this.stage;
    col('top', this.skyU.top.value); col('low', this.skyU.low.value); s.scene.fog.color.copy(this.skyU.low.value); s.scene.fog.density = n('fog') * (this.small ? 0.5 : 1); col('key', s.key.color); s.key.intensity = n('power') * 1.55;
    s.key.position.set(a.from[0] + (b.from[0] - a.from[0]) * k, a.from[1] + (b.from[1] - a.from[1]) * k, a.from[2] + (b.from[2] - a.from[2]) * k).multiplyScalar(1.4); this.hemi.intensity = n('hemi') * 1.9; s.scene.environmentIntensity = 0.35 + n('hemi') * 0.9;
    this.sky = { ...b, ...Object.fromEntries(['fog', 'power', 'hemi', 'wall', 'height'].map((q) => [q, n(q)])), top: `#${this.skyU.top.value.getHexString()}`, low: `#${this.skyU.low.value.getHexString()}`, key: `#${s.key.color.getHexString()}` };
  }
  // Changes the light of the current world, for example to darken the room.
  light(sky, seconds = 0.8) { this.dim = { t: 0, seconds: still ? 0.01 : seconds, a: { ...this.sky }, b: { ...SKY, ...this.world.sky, ...sky } }; this.stage.dirty = true; }
  // Rebuilds the floor inside a world, as a ripple from one point.
  reshape(land, x = 0, z = 0, speed = 60) { this.blocks.build(land, still ? () => 0 : (b) => Math.hypot(b.x - x, b.z - z) / speed, 0.6); if (still) this.blocks.finish(); this.stage.dirty = true; }

  update(dt) {
    const s = this.stage, u = this.blocks.u, m = this.move, level = this.film.last.uniforms.flood; let busy = false;
    if (m) {
      m.t += dt; const T = 2.9, k = ease(m.t / T), b = { ...SKY, ...this.next.sky }, run = m.flood ? 0.12 : 0;
      const p = Math.min(1, Math.max(0, m.t - run) / (T - 0.5)), z = m.z0 + (b.rest - m.z0) * (p * p * (2.2 - 1.2 * p)); u.wallZ.value = z; const dark = m.flood ? 0 : Math.max(0, 1 - m.t * 5) * this.fromSky.wall;
      this.paintSky(this.fromSky, b, k); u.wallLevel.value = p < 1 ? Math.max(dark, 1.25 - 0.55 * p + (b.wall - 0.7) * ease((p - 0.6) / 0.4)) : b.wall; u.wallH.value = b.height;
      s.camera.position.lerpVectors(m.a, m.f, k); s.camera.position.y += Math.sin(k * Math.PI) * (m.flood ? 0 : 4); s.controls.target.lerpVectors(m.b, m.t0, k);
      const gap = z - s.camera.position.z; level.value = Math.max(m.flood ? 1 - ease(m.t / 0.55) : 0, Math.exp(-(gap * gap) / 60) * 0.75);
      if (!m.swapped && z < 4) this.swap();
      if (m.t >= T) { if (!m.swapped) this.swap(); this.move = null; s.controls.enabled = true; level.value = 0; }
      busy = true;
    } else if (this.dim) { const d = this.dim; d.t += dt; const k = ease(d.t / d.seconds); this.paintSky(d.a, d.b, k); if (k >= 1) this.dim = null; busy = true; }
    if (!m && this.world) { u.wallLevel.value = this.sky.wall; u.wallH.value = this.sky.height; }
    this.wall.position.z = u.wallZ.value; this.wall.visible = u.wallLevel.value > 0.01; const rim = this.lamps[1], dz = u.wallZ.value; rim.position.set(0, 9, Math.sign(dz || 1) * 30); rim.intensity = u.wallLevel.value * 2.4 * (1 - Math.abs(dz) / Math.hypot(dz, WALL * 6));
    busy = this.blocks.update(dt, m ? u.wallZ.value : true) || busy;
    if (this.world && !(m && !m.swapped)) busy = this.world.update(dt) || busy;
    return busy;
  }

  // Pointer and keys go to whichever world is on.
  pointer() {
    const s = this.stage, c = s.canvas; let held = null, down = null, off = V();
    const ground = (e, y = 0) => { plane.constant = -y; return s.ray(e, caster).ray.intersectPlane(plane, hit) ? hit.clone() : null; }, on = () => (this.move ? null : this.world);
    c.addEventListener('pointerdown', (e) => {
      if (e.button) return; down = [e.clientX, e.clientY]; held = on()?.grab?.(s.ray(e, caster), e) ?? null; if (!held) return;
      s.controls.enabled = false; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing'; const p = ground(e, held.y ?? 0); off = p && held.at ? held.at.clone().sub(p) : V();
    }, true);
    c.addEventListener('pointermove', (e) => {
      if (held) { const p = ground(e, held.y ?? 0); if (p) on()?.drag?.(held, p.add(off), e); s.dirty = true; } else if (e.pointerType === 'mouse' && !e.buttons) { c.style.cursor = on()?.grab?.(s.ray(e, caster), e, true) ? 'grab' : 'default'; on()?.hover?.(e, s.ray(e, caster)); }
    });
    const end = (e) => {
      const moved = !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7;
      if (held) { on()?.drop?.(held, moved); s.controls.enabled = true; c.style.cursor = 'default'; } else if (!moved && e.type === 'pointerup') { const p = ground(e); if (p) on()?.tap?.(p, s.ray(e, caster)); }
      held = down = null; s.dirty = true;
    };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    const typing = (e) => e.target.closest?.('input, textarea, dialog') || document.querySelector('dialog[open]');
    addEventListener('keydown', (e) => { if (s.paused || typing(e) || e.metaKey || e.ctrlKey || e.altKey) return; if (e.target.closest?.('button, a') && (e.key === ' ' || e.key === 'Enter')) return; if (on()?.key?.(e.key, true, e)) e.preventDefault(); });
    addEventListener('keyup', (e) => { if (!s.paused) this.world?.key?.(e.key, false, e); });
  }
  // The point of the ground (not the flat plane) under a ray.
  hitGround(ray) { const p = V(); for (let t = 5; t < 260; t += 0.7) { ray.at(t, p); const h = this.blocks.height(p.x, p.z); if (p.y <= h) return p.setY(h); } return null; }
  spots(items, anchor, onPick) { const el = document.createElement('div'); el.className = 'spots field-spots'; el.hidden = true; this.stage.host.append(el); const s = new Spots(el, this.stage, items, { anchor, onPick, focusable: true }); return s; }
}

// ---- small things several worlds use
export const std = (color, roughness = 0.6, metalness = 0, more = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
export const mesh = (g, m, p = [0, 0, 0], parent = null) => { const o = new THREE.Mesh(g, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; parent?.add(o); return o; };
export const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const step = (a, b, x) => ease((x - a) / (b - a));
const cell = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j); return (cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b; };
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
