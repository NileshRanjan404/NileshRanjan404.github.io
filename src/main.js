// Cursor effects: one dot field behind the whole page, in plain WebGL. World units are CSS pixels at z = 0.
import DOTS from './dots.js';
import { startUi } from './ui.js';
import { dress } from './icons.js';
import { sound } from './lib/sound.js';
import { startCutting } from './cut.js';
import CODE from './lib/code.js';
import SIZES from './lib/sizes.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hover = matchMedia('(hover: hover)').matches;
const ease = (dt, k) => 1 - Math.exp(-dt * k);

const vert = `
precision highp float;
uniform mat4 projection, model; uniform vec3 eye; uniform vec2 mouse, slow; uniform float time, px, build, burst, push, radius; uniform vec2 burstAt;
attribute vec3 position, seed; attribute float size; varying float glow; varying float fade;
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
  vec4 w = model * vec4(p, 1.);
  // meet the cursor where this dot appears on screen, whatever its depth
  float persp = (eye.z - w.z) / eye.z;
  vec2 m = eye.xy + (mouse - eye.xy) * persp, l = eye.xy + (slow - eye.xy) * persp;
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
  vec4 v = vec4(w.xyz - eye, 1.);
  fade = b;
  #ifdef GROUND
    fade *= smoothstep(-3300., -900., v.z);
  #endif
  gl_Position = projection * v;
  gl_PointSize = size * px * (1. + glow * .75) * eye.z / -v.z;
}`;
const frag = `
precision highp float;
uniform vec3 base; uniform float alpha; varying float glow; varying float fade;
void main() {
  float r = length(gl_PointCoord - .5); float s = smoothstep(.5, .36, r); if (s <= 0.) discard;
  gl_FragColor = vec4(mix(base, vec3(1., .831, .231), glow), s * fade * mix(alpha, 1., glow));
}`;

function start() {
  const canvas = $('#field'), gl = canvas.getContext('webgl', { antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL is not available');
  canvas.addEventListener('webglcontextlost', () => document.body.classList.add('flat'));
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const dpr = Math.min(devicePixelRatio, 2), eye = [0, 0, 1], projection = new Float32Array(16);
  const shared = { mouse: [0, 0], slow: [0, 0], time: 0, build: still ? 1 : 0, burst: 1, burstAt: [0, 0], push: 0 };
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  function program(define) {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, `#define ${define}\n${vert}`], [gl.FRAGMENT_SHADER, frag]]) {
      const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(p, sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
    }
    ['position', 'seed', 'size'].forEach((name, i) => gl.bindAttribLocation(p, i, name)); gl.linkProgram(p);
    const at = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const { name } = gl.getActiveUniform(p, i); at[name] = gl.getUniformLocation(p, name); }
    return { p, at };
  }
  const programs = { ROBOT: program('ROBOT'), GROUND: program('GROUND'), DUST: program('DUST') };

  function cloud(pos, size, base, alpha, radius, kind) {
    const n = size.length, data = new Float32Array(n * 7), buffer = gl.createBuffer();
    for (let i = 0; i < n; i++) data.set([pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], Math.random(), Math.random(), Math.random(), size[i]], i * 7);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { n, buffer, base, alpha, radius, px: dpr, model: identity, ...programs[kind] };
  }

  function draw(o) {
    const { at } = o; gl.useProgram(o.p); gl.bindBuffer(gl.ARRAY_BUFFER, o.buffer);
    [[3, 0], [3, 12], [1, 24]].forEach(([count, offset], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, count, gl.FLOAT, false, 28, offset); });
    gl.uniformMatrix4fv(at.projection, false, projection); gl.uniformMatrix4fv(at.model, false, o.model);
    gl.uniform3fv(at.eye, eye); gl.uniform3fv(at.base, o.base);
    for (const k of ['mouse', 'slow', 'burstAt']) gl.uniform2fv(at[k], shared[k]);
    for (const k of ['time', 'build', 'burst', 'push']) gl.uniform1f(at[k] ?? null, shared[k]);
    for (const k of ['alpha', 'radius', 'px']) gl.uniform1f(at[k], o[k]);
    gl.drawArrays(gl.POINTS, 0, o.n);
  }

  // Robot: photo dots given depth, so it turns like a solid thing. Low parts sit nearer, the LiDAR further back.
  const rp = [], rs = [];
  for (let i = 0; i < DOTS.length; i += 3) {
    const x = DOTS[i] - 277, y = 215 - DOTS[i + 1], v = DOTS[i + 2] / 99;
    rp.push(x, y, -y * 0.34 + 85 * Math.cos((x / 280) * 1.5) + v * 26 - 50); rs.push(0.9 + 4.6 * v ** 1.1);
  }
  const robot = cloud(rp, rs, [0.86, 0.9, 0.96], 1, 74, 'ROBOT');

  let W, H, page, dust, ground, home = [0, 0], scale = 1;
  function layout() {
    W = innerWidth; H = innerHeight; page = document.documentElement.scrollHeight;
    canvas.width = W * dpr; canvas.height = H * dpr; gl.viewport(0, 0, canvas.width, canvas.height);
    const f = 1 / Math.tan((25 * Math.PI) / 180), near = 10, far = 6000; eye[2] = (H / 2) * f;
    projection.set([(f * H) / W, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]);
    const box = $('#robot').getBoundingClientRect(), top = box.top + scrollY + box.height / 2;
    scale = Math.min(box.width / 600, box.height / 480); home = [box.left + box.width / 2 - W / 2, H / 2 - top];
    robot.px = dpr * scale; robot.radius = 58 * scale;
    for (const o of [dust, ground]) if (o) gl.deleteBuffer(o.buffer);
    const hero = $('.hero').offsetHeight, gp = [], gs = [], dp = [], ds = [], step = W < 700 ? 36 : 42;
    for (let z = 260; z > -2400; z -= step) for (let x = -W * 0.62 - (260 - z) * 0.75; x < W * 0.62 + (260 - z) * 0.75; x += step) { gp.push(x, H / 2 - hero * 0.965, z); gs.push(3.1); }
    ground = cloud(gp, gs, [0.31, 0.46, 0.72], 0.85, 130, 'GROUND');
    for (let i = 0; i < Math.min(1500, (W * page) / 2400); i++) { const z = -900 + Math.random() * 1150; dp.push((Math.random() - 0.5) * W * 1.9, H / 2 + 100 - Math.random() * (page + 500), z); ds.push(1.3 + Math.random() * 2.2); }
    dust = cloud(dp, ds, [0.36, 0.5, 0.75], 0.6, 120, 'DUST');
  }
  layout(); let to; new ResizeObserver(() => { clearTimeout(to); to = setTimeout(layout, 120); }).observe(document.body); addEventListener('resize', layout);

  const P = { x: W * 0.7, y: H * 0.4, seen: -1e9, on: 0 }, M = { x: P.x, y: P.y }, L = { ...M }, tilt = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => { if (P.on < 0.01) { M.x = L.x = e.clientX; M.y = L.y = e.clientY; } P.x = e.clientX; P.y = e.clientY; P.seen = performance.now(); }, { passive: true });
  addEventListener('pointerdown', (e) => { P.x = e.clientX; P.y = e.clientY; P.seen = performance.now(); if (!still) { shared.burst = 0; shared.burstAt = [e.clientX - W / 2, H / 2 - e.clientY - scrollY]; } }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { P.seen = -1e9; });

  const mark = $('#mark'), intro = $('.intro');
  let last = performance.now(), gone = 0, skip = false, used = last;
  for (const e of ['pointermove', 'pointerdown', 'scroll', 'keydown', 'resize']) addEventListener(e, () => { used = performance.now(); }, { passive: true });
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    // With nobody there for a while, the dots slow down and stop, which saves battery.
    if (document.body.classList.contains('world') && !document.body.classList.contains('flat')) { gone = 1; requestAnimationFrame(frame); return; }
    const pace = Math.max(0, Math.min(1, 1 - (now - used - 45000) / 2000));
    if (!pace) { requestAnimationFrame(frame); return; }
    const active = now - P.seen < (hover ? 60000 : 1400);
    P.on += ((active ? 1 : 0) - P.on) * ease(dt, 5);
    M.x += (P.x - M.x) * ease(dt, 16); M.y += (P.y - M.y) * ease(dt, 16); L.x += (P.x - L.x) * ease(dt, 4); L.y += (P.y - L.y) * ease(dt, 4);
    const sy = scrollY; eye[1] = -sy;
    shared.mouse = [M.x - W / 2, H / 2 - M.y - sy]; shared.slow = [L.x - W / 2, H / 2 - L.y - sy];
    shared.push = P.on * (still ? 0.35 : 1);
    if (!still) { shared.time += dt * pace; shared.build = Math.min(1, shared.build + dt / 1.9); shared.burst = Math.min(1, shared.burst + dt / 1.1); }
    const nx = active ? (P.x / W) * 2 - 1 : still ? 0 : Math.sin(now / 1700) * 0.6, ny = active ? (P.y / H) * 2 - 1 : still ? 0 : Math.sin(now / 2300) * 0.35;
    tilt.x += (nx - tilt.x) * ease(dt, 4); tilt.y += (ny - tilt.y) * ease(dt, 4);
    const cx = Math.cos(tilt.y * 0.32) * scale, sx = Math.sin(tilt.y * 0.32) * scale, cy = Math.cos(tilt.x * 0.62), sn = Math.sin(tilt.x * 0.62);
    robot.model = new Float32Array([cy * scale, sx * sn, -cx * sn, 0, 0, cx, sx, 0, sn * scale, -sx * cy, cx * cy, 0, home[0] + tilt.x * 16, home[1] - tilt.y * 10, 0, 1]);
    eye[0] = still ? 0 : tilt.x * 26;
    if (hover) {
      mark.style.opacity = P.on; mark.style.transform = `translate(${M.x}px,${M.y}px) rotate(${(P.x - L.x) * 0.12}deg)`;
      if (!still) intro.style.transform = `perspective(1000px) rotateY(${tilt.x * 2}deg) rotateX(${-tilt.y * 1.6}deg) translate3d(${-tilt.x * 6}px,${-tilt.y * 4}px,0)`;
    }
    // The dots stand in for the robot until the 3D model is ready, then clear away.
    if (document.body.classList.contains('ready')) gone = Math.min(1, gone + dt / 0.9);
    robot.alpha = 1 - gone;
    // Dots move at half rate while a 3D scene is being drawn, which keeps that scene smooth.
    if (gone < 1 || (skip = !skip)) { gl.clear(gl.COLOR_BUFFER_BIT); draw(ground); draw(dust); if (gone < 1) draw(robot); }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

dress(); startUi();
// Sound is on from the start, and the switch says so. Until the browser lets it through, the switch beats softly.
{ const b = $('#sound'); sound.start(); sound.listen(() => { const w = sound.waiting; $('span', b).textContent = sound.on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', sound.on); b.classList.toggle('waits', w); b.title = w ? 'The browser starts the sound with your first click or key' : ''; }); b.addEventListener('click', () => { const w = b.dataset.waited; delete b.dataset.waited; if (w) return; sound.set(!sound.on); if (sound.on) sound.play('yes'); }); b.addEventListener('pointerdown', () => { if (sound.waiting) b.dataset.waited = '1'; }, true); }
if (document.body.classList.contains('world')) startCutting($('#cutting'), still); else $('#cutting').remove();
try { start(); } catch (err) { console.error(err); document.body.classList.add('flat'); }

// The cursor mark would cover what you point at in the 3D scenes.
document.addEventListener('pointerover', (e) => document.body.classList.toggle('on3d', !!e.target.closest?.('.view')), { passive: true });

// The 3D scenes are a separate, larger file. It is fetched once the page itself is up.
if (!document.body.classList.contains('flat')) {
  const VERSION = '?v=25', add = () => { const s = document.createElement('script'); s.type = 'module'; s.src = `assets/lab.js${VERSION}`; s.onerror = () => document.body.classList.add('flat'); document.body.append(s); };
  // Fetched first, so that every byte counts on the loading screen. The browser then takes the code out of its cache.
  const load = async () => {
    const c = window.cutting, code = Object.values(CODE).reduce((a, b) => a + b, 0), rest = Object.values(SIZES).reduce((a, b) => a + b, 0); if (!c) { add(); return; } let n = 0; c.code = code; const mb = (v) => (v / 1048576).toFixed(1);
    const show = () => { const k = Math.min(1, n / (code + rest)); c.to(k); $('#hero-load').style.setProperty('--got', k); $('#hero-load').lastChild.textContent = `${c.name(k)}: ${mb(n)} of ${mb(code + rest)} MB`; }; show();
    try { await Promise.all(Object.keys(CODE).map(async (f) => { const r = (await fetch(f + (f.endsWith('/lab.js') ? VERSION : ''))).body?.getReader(); if (r) for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; show(); } })); } catch { /* the script tag tries again and reports a real failure */ } add();
  };
  if (document.readyState === 'complete') load(); else addEventListener('load', load);
}

// Cards lean toward the cursor, with a highlight that follows it. Buttons are pulled slightly.
if (hover && !still) {
  for (const c of $$('.card')) {
    c.addEventListener('pointermove', (e) => {
      const r = c.parentElement.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      c.style.transform = `rotateX(${(0.5 - y) * 7}deg) rotateY(${(x - 0.5) * 9}deg) translateZ(14px)`;
      c.style.setProperty('--x', `${x * 100}%`); c.style.setProperty('--y', `${y * 100}%`);
    });
    c.addEventListener('pointerleave', () => { c.style.transform = ''; });
  }
  for (const b of $$('.links .button')) {
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.16}px,${(e.clientY - r.top - r.height / 2) * 0.25}px)`; });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  }
}

// One clip plays at a time, because two at once halve the frame rate of the effects in Chrome.
// It is the clip under the cursor, or else the one nearest the middle of the screen.
const clips = $$('.card video'), toggle = $('#clips');
let playing = !still, over = null, wait;
function update() {
  const middle = innerHeight / 2;
  const off = (v) => { const r = v.getBoundingClientRect(); return r.bottom < 40 || r.top > innerHeight - 40 ? Infinity : Math.abs(r.top + r.height / 2 - middle); };
  const near = clips.map((v) => [off(v), v]).filter(([d]) => d < Infinity).sort((a, b) => a[0] - b[0])[0];
  const pick = playing ? over ?? near?.[1] : null;
  for (const v of clips) if (v !== pick) v.pause();
  if (pick?.paused) pick.play().catch(() => {});
}
const later = () => { clearTimeout(wait); wait = setTimeout(update, 120); };
addEventListener('scroll', later, { passive: true }); addEventListener('resize', later);
if (hover) for (const c of $$('.card')) {
  c.addEventListener('pointerenter', () => { over = c.querySelector('video'); update(); });
  c.addEventListener('pointerleave', () => { over = null; });
}
const label = () => { toggle.textContent = playing ? 'Pause clips' : 'Play clips'; };
toggle.addEventListener('click', () => { playing = !playing; label(); update(); });
label(); toggle.hidden = false; update();
