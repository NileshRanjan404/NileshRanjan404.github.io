// Winter on the campus. The flakes are one set of points in a box that travels with the camera: each one falls, drifts and
// comes back in on the other side, all worked out on the graphics card. The snow that lies is part of the ground's own
// materials (SNOW below), so it lies only where it would: on open earth, roofs and level tops, never on Mars.
import * as THREE from 'three';
import { still, gl } from '../lib/stage.js';
import { LAMPS } from './light.js';

export const SPAN = 176, SIZE = 1024;                                  // the picture of the tyre tracks: how much land it covers, and its size
// Sets `white`: how much of this point is covered. bP is the point, bN the way it faces, `zero` where the land's middle is.
export const SNOW = (kind) => /* glsl */`
  float white = 0.; ${kind === 'soil' ? PATH : ''} if (snow > .001) {
    vec2 q0 = bP.xz + zero; vec4 s1 = texture2D(soilMap, q0 * .0061 + .13), s2 = texture2D(soilMap, q0 * .031 + .7), s3 = texture2D(soilMap, q0 * .21 + .3); float drift = s1.r * .45 + s2.b * .35 + s3.a * .2, fill = 1.35 - snow * .9;
    vec2 m = abs(q0 - vec2(-176., -191.)) - vec2(82., 74.); float mars = smoothstep(-7., 3., max(m.x, m.y) + (s2.r - .5) * 9.);
    float trod = distance(bP.xz, trail) < 86. ? texture2D(tracks, q0 / ${SPAN}.).r : 0.;
    ${{ soil: 'white = smoothstep(fill - .12, fill + .16, drift + .08) * smoothstep(.62, .9, bN.y) * mars; white = max(white, smoothstep(fill - .16, fill + .1, drift) * .45 * mars * smoothstep(.6, .85, bN.y)); white *= 1. - .85 * trod; white *= 1. - walk * (.72 + .28 * s3.b); white = max(white, kerb * .8 * smoothstep(.62, .85, bN.y));',
      road: 'float e_ = abs(bW.x); float lie = bW.z > .5 && bW.z < 1.5 ? .1 : max(smoothstep(4.5, 6., e_ + (s2.b - .5) * 2.6), .6 * smoothstep(2.5, 1.5, e_)) + .14; white = lie * smoothstep(fill - .3, fill + .12, drift + s3.b * .12) * (1. - .95 * trod) * .9; paint *= 1. - white;',
      prop: 'white = smoothstep(.55, .86, bN.y) * smoothstep(.5, 1.1, bP.y) * smoothstep(fill - .35, fill - .05, drift);',
      '': 'white = step(.9, bN.y) * smoothstep(10., 12., bP.y) * smoothstep(fill - .2, fill, drift);' }[kind]}
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40, .455, .54) * (.86 + .22 * s3.a) * (.9 + .2 * s2.r), white);
  }`;

// Footpaths: one round every plot and a short one out to each avenue, swept clear, with the snow pushed to both sides.
const PATH = /* glsl */`
  float walk = 0., kerb = 0.; {
    vec2 g_ = bP.xz + zero, l_ = vec2(mod(g_.x + 88., 176.) - 88., mod(g_.y + 111., 160.) - 80.), c_ = floor((g_ + vec2(88., 111.)) / vec2(176., 160.));
    if (abs(g_.x) < 264. && g_.y > -431. && g_.y < 49. && !(c_.x == -1. && c_.y == -1.)) {
      vec2 r_ = abs(l_) - vec2(67., 61.) + 16.; float d_ = abs(length(max(r_, 0.)) + min(max(r_.x, r_.y), 0.) - 16.); d_ = min(d_, max(abs(l_.y), 67. - abs(l_.x)));
      float w_ = fwidth(d_), rough_ = (texture2D(soilMap, g_ * .09).r - .5) * .5; walk = 1. - smoothstep(1.7 - w_, 1.75 + w_, d_ + rough_ * .3); kerb = smoothstep(1.6, 2., d_) * (1. - smoothstep(2.4, 3.4, d_ + rough_));
      vec2 j_ = abs(fract(g_ / 3.4) - .5) * 3.4; float seam_ = smoothstep(1.62, 1.68, max(j_.x, j_.y)) * (1. - smoothstep(.05, .5, w_)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.105, .115, .13) * (.8 + .5 * texture2D(soilMap, g_ * .17).g) * (1. - .45 * seam_), walk * .92); bump *= 1. - walk * .8;
    }
  }`;

export class Snow {
  constructor(F, small) {
    this.F = F; const u = F.blocks.u, n = (this.n = small ? 2600 : 9000), pos = new Float32Array(n * 3), kind = new Float32Array(n * 2); for (let i = 0; i < n; i++) { pos.set([Math.random(), Math.random(), Math.random()], i * 3); kind.set([Math.random(), Math.random()], i * 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 2));
    this.u = { zero: u.zero, lamps: u.lamps, box: { value: new THREE.Vector3(84, 46, 84) }, wind: { value: new THREE.Vector3() }, px: { value: 900 }, air: { value: 0 }, clock: u.clock, low: F.skyU.low, puff: u.puff };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: /* glsl */`
      attribute vec2 kind; uniform vec3 box, wind; uniform float px, clock, lamps; uniform vec2 zero; uniform vec4 puff; varying float a, lit; ${LAMPS}
      void main() {
        float w = kind.x; vec3 p = position * box + wind * vec3(.7 + .6 * kind.y, .72 + .75 * w, .7 + .6 * kind.y);
        p.x += sin(clock * (.5 + kind.y * .8) + kind.x * 40.) * (.35 + .5 * kind.y); p.z += cos(clock * (.4 + kind.x * .7) + kind.y * 40.) * .5;
        p = mod(p - cameraPosition, box) - box * .5 + cameraPosition; { vec3 f_ = p - puff.xyz; float l_ = length(f_); p += vec3(f_.x, abs(f_.y) * .4 + 1., f_.z) / max(l_, .5) * puff.w * 5. * exp(-l_ * l_ * .02); } vec4 v = viewMatrix * vec4(p, 1.); float d = -v.z, s = box.y / 46.;
        gl_Position = projectionMatrix * v; float size = (.045 + .1 * w * w) * s; gl_PointSize = clamp(size * px / max(d, .1), 1.2, 13.);
        a = smoothstep(1.2 * s, 5. * s, d) * (1. - smoothstep(box.x * .3, box.x * .5, d)) * step(.02, p.y) * min(1., size * px / max(d, .1) / 1.6); lit = .3 + street(p, vec3(0., 1., 0.)) * lamps * 1.6;
      }`, fragmentShader: 'varying float a, lit; uniform float air; void main() { float r = length(gl_PointCoord - .5) * 2., k = smoothstep(1., .25, r) * a * air; if (k < .01) discard; gl_FragColor = vec4(vec3(.72, .8, .95) * min(lit, 1.5), k * .85); }' });
    const o = (this.flakes = new THREE.Points(g, m)); o.frustumCulled = false; o.renderOrder = 6; o.layers.set(1); o.visible = false; F.stage.scene.add(o);
    let want = '1'; try { want = localStorage.getItem('snow') ?? '1'; } catch { /* private mode */ } this.on = want !== '0'; this.lie = u.snow; this.lie.value = this.on ? 1 : 0; this.t = 0;
    // The tracks: a picture of the ground in which every wheel leaves a mark and the falling snow slowly fills it again.
    const T = (this.rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: false })); T.texture.wrapS = T.texture.wrapT = THREE.RepeatWrapping; u.tracks.value = T.texture;
    this.cam = new THREE.OrthographicCamera(0, SPAN, SPAN, 0, -1, 1); this.ink = new THREE.Scene(); this.dots = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, vertexShader: 'varying vec2 v; void main(){ v = uv - .5; gl_Position = projectionMatrix * instanceMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; void main(){ float k = 1. - smoothstep(.36, .5, abs(v.y)); gl_FragColor = vec4(k * .95); }' }), 64); this.dots.frustumCulled = false; this.ink.add(this.dots);
    this.veil = new THREE.Scene(); const f = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN).translate(SPAN / 2, SPAN / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'void main(){ gl_Position = projectionMatrix * vec4(position, 1.); }', fragmentShader: 'void main(){ gl_FragColor = vec4(.0118); }' })); this.veil.add(f); this.M = new THREE.Matrix4(); this.last = null; this.age = 0; this.fresh = true;
  }
  set(on) { this.on = on; try { localStorage.setItem('snow', on ? '1' : '0'); } catch { /* private mode */ } this.F.stage.dirty = true; }
  // The robot at (x, z) on the land. Marks the ground between here and where the wheels were last time.
  roll(car, gx, gz) {
    const now = [[0, 0.122], [0, -0.122], [0.14, 0.122], [0.14, -0.122]].map(([a, b]) => { const [x, y] = car.toWorld(a, b); return [x * 10 + gx, -y * 10 + gz]; }), was = this.last; if (was && Math.hypot(now[0][0] - was[0][0], now[0][1] - was[0][1], now[2][0] - was[2][0], now[2][1] - was[2][1]) < 0.12) return; this.last = now; if (!was || !this.lie.value) return; let n = 0;
    now.forEach(([x, z], i) => { const [a, b] = was[i], l = Math.hypot(x - a, z - b); if (l > 9) return; const t = Math.atan2(z - b, x - a), mx = (((x + a) / 2 % SPAN) + SPAN) % SPAN, mz = (((z + b) / 2 % SPAN) + SPAN) % SPAN, c = Math.cos(t), s = Math.sin(t), L = l + 0.25, W = 0.36; for (const ox of [0, mx < 9 ? SPAN : mx > SPAN - 9 ? -SPAN : null]) for (const oz of [0, mz < 9 ? SPAN : mz > SPAN - 9 ? -SPAN : null]) { if (ox === null || oz === null || n > 60) continue; this.dots.setMatrixAt(n++, this.M.set(c * L, -s * W, 0, mx + ox, s * L, c * W, 0, mz + oz, 0, 0, 1, 0, 0, 0, 0, 1)); } });
    if (n) { this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true; this.draw(this.ink); }
  }
  // Builds the shader of the tracks before the first track is needed.
  ready() { const n = this.dots.count; this.dots.count = 0; this.draw(this.ink); this.dots.count = n; }
  // One straight stroke pressed into the snow, `w` wide.
  press(a, b, x, z, w) {
    if (!this.lie.value) return; const l = Math.hypot(x - a, z - b); if (l > 12) return; const t = Math.atan2(z - b, x - a), c = Math.cos(t), s = Math.sin(t), L = l + w * 0.6, W = w * 1.25, wrap = (v) => ((v % SPAN) + SPAN) % SPAN, mx = wrap((x + a) / 2), mz = wrap((z + b) / 2); let n = 0;
    for (const ox of [0, mx < 9 ? SPAN : mx > SPAN - 9 ? -SPAN : null]) for (const oz of [0, mz < 9 ? SPAN : mz > SPAN - 9 ? -SPAN : null]) if (ox !== null && oz !== null) this.dots.setMatrixAt(n++, this.M.set(c * L, -s * W, 0, mx + ox, s * L, c * W, 0, mz + oz, 0, 0, 1, 0, 0, 0, 0, 1)); this.dots.count = n; this.dots.instanceMatrix.needsUpdate = true; this.draw(this.ink); this.last ??= null; this.drawn = true;
  }
  draw(scene, clear) { const r = gl(), sc = r.getScissorTest(), a = r.autoClear; r.setScissorTest(false); r.setRenderTarget(this.rt); r.autoClear = false; if (clear) { r.setClearColor(0, 0); r.clearColor(); } if (scene) r.render(scene, this.cam); r.setRenderTarget(null); r.autoClear = a; r.setScissorTest(sc); }
  // `out`: the visitor is outside, not in one of the places. `high`: 0 on the ground, 1 far above it.
  update(dt, out, high) {
    if (this.fresh) { this.fresh = false; this.draw(null, true); } const s = this.F.stage, { u, lie } = this, goal = this.on ? 1 : 0; let busy = false;
    if (lie.value !== goal) { lie.value = still ? goal : lie.value + Math.sign(goal - lie.value) * Math.min(Math.abs(goal - lie.value), dt / 2.6); busy = true; }
    const air = this.on && out && !still ? 1 : 0; u.air.value += (air - u.air.value) * Math.min(1, dt * 2.2); this.flakes.visible = u.air.value > 0.02; if (this.on && (this.age += dt) > 1.2) { this.age = 0; if (this.last || this.drawn) this.draw(this.veil); }
    if (!this.flakes.visible) return busy; this.t += dt; const w = u.wind.value, gust = 1 + 0.55 * Math.sin(this.t * 0.23) + 0.3 * Math.sin(this.t * 0.61 + 2), k = 1 + high * 7; u.box.value.set(84 * k, 46 * k, 84 * k); w.x += dt * 1.15 * gust * k; w.z += dt * 0.55 * gust * k; w.y -= dt * 2.7 * k; u.px.value = s.h / (2 * Math.tan((s.camera.fov * Math.PI) / 360));
    // fewer flakes where the picture has already been made smaller to keep up
    if ((this.tick = (this.tick ?? 0) + 1) % 40 === 0) this.flakes.geometry.setDrawRange(0, Math.round(this.n * Math.max(0.35, Math.min(1, s.w / (s.host.clientWidth * Math.min(devicePixelRatio, 1.3)))))); return true;
  }
}
