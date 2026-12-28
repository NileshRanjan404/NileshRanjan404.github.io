// All 3D scenes on the page share one WebGL renderer. Each stage owns an ordinary 2D canvas, and only
// the stages on screen are drawn: the renderer draws a stage, then the picture is copied to its canvas.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stages = [];
let renderer, env, quality = Math.min(devicePixelRatio, 2), slow = 0, fast = 0, last = 0, bufW = 1, bufH = 1, stale = false;

export function initRenderer() {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setScissorTest(true);
  const pmrem = new THREE.PMREMGenerator(renderer);
  env = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  pmrem.dispose();
  renderer.domElement.addEventListener('webglcontextlost', () => document.body.classList.add('flat'));
  requestAnimationFrame(loop);
  return renderer;
}

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000), gap = now - last;
  last = now;
  const visible = stages.filter((s) => s.visible && s.w > 0);
  if (!visible.length) return;
  if (stale) { stale = false; stages.forEach((s) => s.resize()); }   // here, so the cleared canvas is redrawn in the same frame
  let drew = false;
  for (const s of visible) drew = s.frame(dt) || drew;
  // Lower the resolution when frames are slow, and raise it again when there is room.
  if (drew && gap < 250) {
    if (gap > 26) { slow++; fast = 0; } else if (gap < 18) { fast++; slow = Math.max(0, slow - 1); }
    const top = Math.min(devicePixelRatio, 2);
    if (slow > 24 && quality > 0.6) { quality = Math.max(0.6, quality * 0.8); slow = 0; stale = true; }
    if (fast > 400 && quality < top) { quality = Math.min(top, quality * 1.2); fast = 0; stale = true; }
  }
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
    this.ctx = this.canvas.getContext('2d', { alpha: false });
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
    const W = Math.round(w * quality), H = Math.round(h * quality);
    if (!W || !H) { this.w = this.h = 0; return; }
    if (W === this.w && H === this.h && this.canvas.width === W) { this.onResize?.(w, h); this.camera.updateProjectionMatrix(); this.dirty = true; return; }
    this.w = W; this.h = H;
    this.canvas.width = this.w; this.canvas.height = this.h;
    this.camera.aspect = w / h;
    this.onResize?.(w, h);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
    if (this.visible) this.draw();                     // resizing clears a canvas, so fill it again before it is shown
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
      this.camera.position.lerpVectors(w.a, w.b, k); this.controls.target.lerpVectors(w.c, w.d, k);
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
    renderInto(this.scene, this.camera, this.w, this.h);
    this.ctx.drawImage(renderer.domElement, 0, bufH - this.h, this.w, this.h, 0, 0, this.w, this.h);
    this.after?.();
  }

  // Converts a pointer event to a ray.
  ray(e, caster) {
    const r = this.canvas.getBoundingClientRect();
    caster.layers.enableAll();
    caster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    return caster;
  }
}

function renderInto(scene, camera, w, h) {
  if (w > bufW || h > bufH) { bufW = Math.max(bufW, w); bufH = Math.max(bufH, h); renderer.setSize(bufW, bufH, false); }
  renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h);
  renderer.render(scene, camera);
}

// Renders a small picture, copies it to ctx and returns its pixels (bottom row first).
export function snapshot(scene, camera, w, h, ctx) {
  renderer.shadowMap.autoUpdate = false;               // reuse the shadows just drawn for the main view
  renderInto(scene, camera, w, h);
  renderer.shadowMap.autoUpdate = true;
  const gl = renderer.getContext(), px = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  ctx.drawImage(renderer.domElement, 0, bufH - h, w, h, 0, 0, w, h);
  return px;
}

// Compiles shaders ahead of time so that the first frame does not stall.
export const warm = (stage) => renderer.compileAsync(stage.scene, stage.camera);
