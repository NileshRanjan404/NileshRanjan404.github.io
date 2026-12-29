// All 3D scenes on the page share one WebGL renderer, and only the stages on screen are drawn.
// In the 3D world one stage fills the window, so the renderer's own canvas is shown directly beneath that stage.
// The text page shows several stages at once: there each picture is copied to the stage's own canvas, which costs more.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Quality } from './quality.js';

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const live = () => document.body.classList.contains('world');
const stages = [], quality = new Quality(Math.min(devicePixelRatio, 2));
export const gl = () => renderer;
let renderer, env, last = 0, bufW = 1, bufH = 1, stale = false;

export function initRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setScissorTest(true);
  const pmrem = new THREE.PMREMGenerator(renderer);
  env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  pmrem.dispose();
  renderer.domElement.className = 'view under'; renderer.domElement.setAttribute('aria-hidden', 'true');
  renderer.domElement.addEventListener('webglcontextlost', () => document.body.classList.add('flat'));
  requestAnimationFrame(loop);
  return renderer;
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000), gap = now - last;
  last = now;
  const visible = stages.filter((s) => s.visible && !s.paused && s.w > 0);
  if (!visible.length) return;
  // A new resolution waits until no camera is on its way. It is set here, so the cleared canvas is redrawn in the same frame.
  const moving = visible.some((s) => s.tween || s.busy?.()); if (moving) quality.rest();
  if (stale && !moving) { stale = false; stages.forEach((s) => s.resize()); }
  let drew = false;
  for (const s of visible) drew = s.frame(dt) || drew;
  if (drew && !moving && quality.frame(gap)) stale = true;
}

const smooth = (t) => t * t * (3 - 2 * t);

export class Stage {
  // host: the element the canvas goes into. update(dt) runs before each drawn frame.
  constructor(host, { target = [0, 0, 0], from = [4, 3, 4], fov = 32, min = 2, max = 14, label = '', floor = 7, light = 1 } = {}) {
    this.host = host;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'view';
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute('role', 'application');
    this.canvas.setAttribute('aria-label', label);
    this.ctx = this.canvas.getContext('2d');
    host.prepend(this.canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b0f17');
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.55 * light;
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 120);
    this.camera.layers.enable(1);                      // layer 1: drawings the robot's camera must not see
    this.camera.position.set(...from);
    this.home = { from: new THREE.Vector3(...from), target: new THREE.Vector3(...target) };

    const c = (this.controls = new OrbitControls(this.camera, this.canvas));
    c.target.set(...target); c.enableDamping = !still; c.dampingFactor = 0.08; c.enablePan = false;
    c.minDistance = min; c.maxDistance = max; c.maxPolarAngle = 1.5; c.minPolarAngle = 0.05; c.enableZoom = false;
    c.addEventListener('change', () => { this.dirty = true; });
    c.addEventListener('start', () => { this.tween = null; this.touched = true; });
    this.canvas.style.touchAction = 'pan-y';           // one finger still scrolls the page
    // The wheel zooms only after the visitor has clicked into the scene, so scrolling past never gets stuck.
    this.canvas.addEventListener('pointerdown', () => { c.enableZoom = true; }, true);
    this.canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') c.enableZoom = false; });

    this.lights(light);
    if (floor) this.floor(floor);
    this.visible = false; this.dirty = true; this.animate = !still; this.update = null; this.after = null;
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.dirty = true; }, { rootMargin: '60px' }).observe(host);
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    stages.push(this);
  }

  lights(k) {
    const key = new THREE.DirectionalLight('#fff3e0', 2.6), rim = new THREE.DirectionalLight('#8fb4ff', 2.2), fill = new THREE.DirectionalLight('#ffffff', 0.7);
    key.position.set(4, 8, 5); rim.position.set(-6, 4, -6); fill.position.set(-3, 3, 7);
    for (const l of [key, rim, fill]) l.intensity *= k;
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.radius = 5; key.shadow.bias = -0.0008; key.shadow.normalBias = 0.02;
    this.key = key; this.shadowSize(2.4);
    this.scene.add(key, key.target, rim, fill);
  }
  shadowSize(s) { Object.assign(this.key.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 0.5, far: 30 }); this.key.shadow.camera.updateProjectionMatrix(); }

  floor(radius) {
    const grid = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { r: { value: radius } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 p; uniform float r;
        float line(float s, float w){ vec2 g = abs(fract(p / s - .5) - .5) * s, f = fwidth(p); vec2 a = 1. - smoothstep(vec2(0.), f * w, g); return max(a.x, a.y); }
        void main(){ float fade = 1. - smoothstep(r * .25, r, length(p));
          float a = line(1., 1.2) * .34 + line(5., 1.6) * .3; vec3 c = vec3(.29, .39, .55);
          gl_FragColor = vec4(mix(vec3(.055, .078, .12), c, a), fade * (.55 + a * .45)); }`,
    });
    const base = new THREE.Mesh(new THREE.CircleGeometry(radius, 64), grid);
    const shade = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.ShadowMaterial({ opacity: 0.5, depthWrite: false }));
    for (const [m, y, o] of [[base, -0.004, -3], [shade, 0, -2]]) { m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = o; this.scene.add(m); }
    shade.receiveShadow = true;
  }

  resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight;
    const q = Math.min(quality.value, this.cap ? Math.sqrt(this.cap / Math.max(1, w * h)) : 9), W = Math.round(w * q), H = Math.round(h * q);
    if (!W || !H) { this.w = this.h = 0; return; }
    if (W === this.w && H === this.h && this.canvas.width === W) { this.onResize?.(w, h); this.camera.updateProjectionMatrix(); this.dirty = true; return; }
    this.w = W; this.h = H;
    this.canvas.width = this.w; this.canvas.height = this.h;
    this.camera.aspect = w / h;
    this.onResize?.(w, h);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    if (this.visible && !this.paused) this.draw();                     // resizing clears a canvas, so fill it again before it is shown
  }

  // Glide the camera to a new position and target.
  look(from, target, seconds = 1.1) {
    if (still) { this.camera.position.copy(from); this.controls.target.copy(target); this.controls.update(); this.dirty = true; return; }
    this.tween = { t: 0, seconds, a: this.camera.position.clone(), b: from.clone(), c: this.controls.target.clone(), d: target.clone() };
  }
  goHome() { this.look(this.home.from, this.home.target); }
  zoom(k) {
    const t = this.controls.target, d = this.camera.position.clone().sub(t);
    d.setLength(Math.max(this.controls.minDistance, Math.min(this.controls.maxDistance, d.length() * k)));
    this.look(d.add(t), t, 0.35);
  }

  frame(dt) {
    if (this.tween) {
      const w = this.tween; w.t = Math.min(1, w.t + dt / w.seconds); const k = smooth(w.t);
      this.camera.position.lerpVectors(w.a, w.b, k); this.route?.(this.camera.position, k); this.controls.target.lerpVectors(w.c, w.d, k);
      if (w.t === 1) this.tween = null;
      this.dirty = true;
    }
    const chase = this.chase?.();                      // a point to keep in view, or nothing
    if (chase && !this.tween) { const d = chase.sub(this.controls.target); this.controls.target.add(d); this.camera.position.add(d); }
    this.controls.update();
    if (this.update?.(dt)) this.dirty = true;
    if (!this.dirty && !this.animate) return false;
    this.dirty = false;
    this.draw();
    return true;
  }
  draw() {
    const el = renderer.domElement;
    if (this.solo && live()) {
      if (el.parentNode !== this.host) { this.host.insertBefore(el, this.canvas); this.canvas.width = this.canvas.width; }   // resetting the width clears the copy above it
      if (bufW !== this.w || bufH !== this.h) { bufW = this.w; bufH = this.h; renderer.setSize(bufW, bufH, false); }
      this.before?.(); this.picture();
    } else {
      if (el.parentNode) el.remove();
      this.picture(); this.ctx.drawImage(el, 0, bufH - this.h, this.w, this.h, 0, 0, this.w, this.h); this.before?.();
    }
    this.after?.();
  }
  picture() { if (this.compose) this.compose(this.w, this.h); else plain(this.scene, this.camera, this.w, this.h); }

  // Converts a pointer event to a ray.
  ray(e, caster) {
    const r = this.canvas.getBoundingClientRect();
    caster.layers.enableAll();
    caster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    return caster;
  }
}

export function renderInto(scene, camera, w, h) {
  if (w > bufW || h > bufH) { bufW = Math.max(bufW, w); bufH = Math.max(bufH, h); renderer.setSize(bufW, bufH, false); }
  renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h);
  renderer.render(scene, camera);
}

// Smooth edges for a stage without its own film: drawn into a multisampled picture first, then toned like any other material.
let soft = null;
function plain(scene, camera, w, h) {
  if (!soft) {
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 v; uniform sampler2D t; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    quad.frustumCulled = false; soft = { quad, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), to: new Map() };
  }
  const key = `${w}x${h}`; let to = soft.to.get(key);
  if (!to) { if (soft.to.size > 3) { soft.to.forEach((t) => t.dispose()); soft.to.clear(); } to = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }); soft.to.set(key, to); }
  renderer.setScissorTest(false); renderer.setRenderTarget(to); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.setScissorTest(true);
  soft.quad.material.uniforms.t.value = to.texture; renderInto(soft.quad, soft.cam, w, h);
}

// Renders a small picture, copies it to ctx and returns its pixels (bottom row first).
export function snapshot(scene, camera, w, h, ctx) {
  renderer.shadowMap.autoUpdate = false;               // reuse the shadows of the last main picture
  renderInto(scene, camera, w, h);
  renderer.shadowMap.autoUpdate = true;
  const gl = renderer.getContext(), px = new Uint8Array(w * h * 4), im = ctx.createImageData(w, h);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  ctx.putImageData(im, 0, 0);
  return px;
}

// Compiles shaders ahead of time so that the first frame does not stall. The scenes are drawn into a film first, and a shader
// for that differs from one that writes straight to the screen, so a small film is loaded while compiling.
let reel = null;
const loaded = (run) => { reel ??= new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType }); const was = renderer.getRenderTarget(); renderer.setRenderTarget(reel); try { return run(); } finally { renderer.setRenderTarget(was); } };
export const warm = (stage) => loaded(() => renderer.compileAsync(stage.scene, stage.camera));
// Draws the scene once where nobody sees it: its shapes and pictures go to the graphics chip, and the shadow shaders are made.
export const rehearse = (stage) => loaded(() => { const sc = renderer.getScissorTest(); renderer.setScissorTest(false); renderer.render(stage.scene, stage.camera); renderer.setScissorTest(sc); });
