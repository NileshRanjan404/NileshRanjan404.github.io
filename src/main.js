// Cursor effects: one dot field behind the whole page. World units are CSS pixels at z = 0.
import * as T from 'three';
import DOTS from './dots.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hover = matchMedia('(hover: hover)').matches;
const ease = (dt, k) => 1 - Math.exp(-dt * k);

const vert = `
uniform vec2 mouse, slow; uniform float time, px, build, burst, push, radius; uniform vec2 burstAt;
attribute vec3 seed; attribute float size; varying float glow; varying float fade;
void main() {
  vec3 p = position;
  #ifdef GROUND
    p.y += sin(p.x * .0062 + time * .55) * 20. + sin(p.z * .0085 - time * .7 + p.x * .003) * 24.;
  #endif
  #ifdef DUST
    p.y += sin(time * .3 + seed.x * 9.) * 14.; p.x += cos(time * .24 + seed.y * 9.) * 14.;
  #endif
  float b = clamp(build * 1.7 - seed.z * .7, 0., 1.); b = 1. - pow(1. - b, 3.);
  p += (seed - .5) * vec3(1500., 1000., 1300.) * (1. - b);
  vec4 w = modelMatrix * vec4(p, 1.);
  // meet the cursor where this dot appears on screen, whatever its depth
  float persp = (cameraPosition.z - w.z) / cameraPosition.z;
  vec2 m = cameraPosition.xy + (mouse - cameraPosition.xy) * persp, l = cameraPosition.xy + (slow - cameraPosition.xy) * persp;
  float r = radius * persp;
  vec2 d = w.xy - m, e = w.xy - l;
  float a = exp(-dot(d, d) / (r * r)), c = exp(-dot(e, e) / (r * r * 1.7));
  #ifdef GROUND
    w.y += (a * .6 + c * .6) * 120. * push;
  #else
    vec2 dir = normalize(d + (seed.xy - .5) * 14. + .001);
    w.xy += dir * a * radius * .85 * push + (l - m) * c * .22 * push;
    w.z += (a * 150. + c * 60.) * push * (.4 + seed.z);
  #endif
  float ring = length(w.xy - burstAt) - burst * 1500., k = exp(-ring * ring / 5000.) * (1. - burst);
  w.xy += normalize(w.xy - burstAt + .001) * k * 60.; w.z += k * 130.;
  glow = clamp(a * 1.1 + c * .5 + k * 1.3, 0., 1.);
  vec4 v = viewMatrix * w;
  fade = b;
  #ifdef GROUND
    fade *= smoothstep(-3300., -900., v.z);
  #endif
  gl_Position = projectionMatrix * v;
  gl_PointSize = size * px * (1. + glow * .75) * cameraPosition.z / -v.z;
}`;
const frag = `
uniform vec3 base; uniform float alpha; varying float glow; varying float fade;
void main() {
  float r = length(gl_PointCoord - .5); float s = smoothstep(.5, .36, r); if (s <= 0.) discard;
  gl_FragColor = vec4(mix(base, vec3(1., .824, .247), glow), s * fade * mix(alpha, 1., glow));
}`;

function start() {
  const renderer = new T.WebGLRenderer({ canvas: $('#field'), antialias: false, alpha: true });
  const dpr = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(dpr);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, 1, 10, 6000);
  const shared = { mouse: { value: new T.Vector2() }, slow: { value: new T.Vector2() }, time: { value: 0 }, px: { value: dpr }, build: { value: still ? 1 : 0 }, burst: { value: 1 }, burstAt: { value: new T.Vector2() }, push: { value: 0 } };

  function cloud(pos, size, base, alpha, radius, define) {
    const n = pos.length / 3, g = new T.BufferGeometry(), seed = new Float32Array(n * 3).map(() => Math.random());
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('seed', new T.BufferAttribute(seed, 3)); g.setAttribute('size', new T.Float32BufferAttribute(size, 1));
    const o = new T.Points(g, new T.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, depthTest: false, defines: define ? { [define]: 1 } : {}, uniforms: { ...shared, base: { value: new T.Color().setRGB(...base, T.LinearSRGBColorSpace) }, alpha: { value: alpha }, radius: { value: radius } } }));
    o.frustumCulled = false; scene.add(o); return o;
  }

  // Robot: photo dots given depth, so it turns like a solid thing. Low parts sit nearer, the LiDAR further back.
  const rp = [], rs = [];
  for (let i = 0; i < DOTS.length; i += 3) {
    const x = DOTS[i] - 277, y = 215 - DOTS[i + 1], v = DOTS[i + 2] / 99;
    rp.push(x, y, -y * 0.34 + 85 * Math.cos((x / 280) * 1.5) + v * 26 - 50); rs.push(0.9 + 4.6 * v ** 1.1);
  }
  const robot = cloud(rp, rs, [0.86, 0.9, 0.96], 1, 74);

  let W, H, page, dust, ground, home = new T.Vector3();
  function layout() {
    W = innerWidth; H = innerHeight; page = document.documentElement.scrollHeight;
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.position.z = H / 2 / Math.tan((25 * Math.PI) / 180); cam.updateProjectionMatrix();
    const box = $('#robot').getBoundingClientRect(), k = Math.min(box.width / 600, box.height / 480);
    home.set(box.left + box.width / 2 - W / 2, H / 2 - (box.top + scrollY + box.height / 2), 0); robot.scale.setScalar(k);
    robot.material.uniforms.px = { value: dpr * k }; robot.material.uniforms.radius.value = 58 * k;
    for (const o of [dust, ground]) if (o) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    const hero = $('.hero').offsetHeight, gp = [], gs = [], dp = [], ds = [], step = W < 700 ? 36 : 42;
    for (let z = 260; z > -2400; z -= step) for (let x = -W * 0.62 - (260 - z) * 0.75; x < W * 0.62 + (260 - z) * 0.75; x += step) { gp.push(x, H / 2 - hero * 0.965, z); gs.push(3.1); }
    ground = cloud(gp, gs, [0.31, 0.46, 0.72], 0.85, 130, 'GROUND');
    for (let i = 0; i < Math.min(1500, (W * page) / 2400); i++) { const z = -900 + Math.random() * 1150; dp.push((Math.random() - 0.5) * W * 1.9, H / 2 + 100 - Math.random() * (page + 500), z); ds.push(1.3 + Math.random() * 2.2); }
    dust = cloud(dp, ds, [0.36, 0.5, 0.75], 0.6, 120, 'DUST');
  }
  layout(); let to; new ResizeObserver(() => { clearTimeout(to); to = setTimeout(layout, 120); }).observe(document.body); addEventListener('resize', layout);

  const P = { x: W * 0.7, y: H * 0.4, seen: -1e9, on: 0 }, M = new T.Vector2(P.x, P.y), L = M.clone(), tilt = new T.Vector2();
  addEventListener('pointermove', (e) => { if (P.on < 0.01) { M.set(e.clientX, e.clientY); L.copy(M); } P.x = e.clientX; P.y = e.clientY; P.seen = performance.now(); }, { passive: true });
  addEventListener('pointerdown', (e) => { P.x = e.clientX; P.y = e.clientY; P.seen = performance.now(); if (!still) { shared.burst.value = 0; shared.burstAt.value.set(e.clientX - W / 2, H / 2 - e.clientY - scrollY); } }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { P.seen = -1e9; });

  const mark = $('#mark'), intro = $('.intro');
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const active = now - P.seen < (hover ? 60000 : 1400);
    P.on += ((active ? 1 : 0) - P.on) * ease(dt, 5);
    M.x += (P.x - M.x) * ease(dt, 16); M.y += (P.y - M.y) * ease(dt, 16); L.x += (P.x - L.x) * ease(dt, 4); L.y += (P.y - L.y) * ease(dt, 4);
    const sy = scrollY; cam.position.y = -sy;
    shared.mouse.value.set(M.x - W / 2, H / 2 - M.y - sy); shared.slow.value.set(L.x - W / 2, H / 2 - L.y - sy);
    shared.push.value = P.on * (still ? 0.35 : 1);
    if (!still) { shared.time.value += dt; shared.build.value = Math.min(1, shared.build.value + dt / 1.9); shared.burst.value = Math.min(1, shared.burst.value + dt / 1.1); }
    const nx = active ? (P.x / W) * 2 - 1 : still ? 0 : Math.sin(now / 1700) * 0.6, ny = active ? (P.y / H) * 2 - 1 : still ? 0 : Math.sin(now / 2300) * 0.35;
    tilt.x += (nx - tilt.x) * ease(dt, 4); tilt.y += (ny - tilt.y) * ease(dt, 4);
    robot.rotation.set(tilt.y * 0.32, tilt.x * 0.62, 0); robot.position.set(home.x + tilt.x * 16, home.y - tilt.y * 10, 0);
    cam.position.x = still ? 0 : tilt.x * 26;
    if (hover) {
      mark.style.opacity = P.on; mark.style.transform = `translate(${M.x}px,${M.y}px) rotate(${(P.x - L.x) * 0.12}deg)`;
      if (!still) intro.style.transform = `perspective(1000px) rotateY(${tilt.x * 5}deg) rotateX(${-tilt.y * 4}deg) translate3d(${-tilt.x * 10}px,${-tilt.y * 7}px,0)`;
    }
    renderer.render(scene, cam);
  }
  renderer.setAnimationLoop(frame);
}

try { start(); } catch (err) { console.error(err); document.body.classList.add('flat'); }

// Cards lean toward the cursor, with a highlight that follows it. Buttons are pulled slightly.
if (hover && !still) {
  for (const c of $$('.card')) {
    c.addEventListener('pointermove', (e) => {
      const r = c.parentElement.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.transform = `rotateX(${(0.5 - y) * 16}deg) rotateY(${(x - 0.5) * 20}deg) translateZ(26px)`;
      c.style.setProperty('--x', `${x * 100}%`); c.style.setProperty('--y', `${y * 100}%`);
    });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; });
  }
  for (const b of $$('.button')) {
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.16}px,${(e.clientY - r.top - r.height / 2) * 0.25}px)`; });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  }
}
