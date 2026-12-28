import * as T from 'three';
import { buildRobot } from './robot.js';

const $ = (s) => document.querySelector(s);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function start() {
  const stage = $('#stage'), canvas = $('#scene');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  const BG = 0x0b0f17;
  const scene = new T.Scene(); scene.background = new T.Color(BG); scene.fog = new T.Fog(BG, 24, 48);
  const cam = new T.PerspectiveCamera(38, 1, 0.1, 120);

  scene.add(new T.HemisphereLight(0xbcd4ff, 0x1a2436, 1.6));
  const sun = new T.DirectionalLight(0xfff1d6, 3.2); sun.position.set(-7, 13, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, far: 40 }); scene.add(sun);
  const rim = new T.DirectionalLight(0x6fa0ff, 1.8); rim.position.set(8, 6, -10); scene.add(rim);

  const floor = new T.Mesh(new T.PlaneGeometry(140, 140), new T.MeshStandardMaterial({ color: 0x0c121d, roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);

  // Dot floor: rises around the ball and lights up as the LiDAR pulse passes.
  const dp = [];
  for (let x = -30; x <= 30; x += 0.5) for (let z = -26; z <= 14; z += 0.5) dp.push(x, 0.02, z);
  const dotGeo = new T.BufferGeometry(); dotGeo.setAttribute('position', new T.Float32BufferAttribute(dp, 3));
  const dotU = { bot: { value: new T.Vector2() }, ball: { value: new T.Vector2() }, ping: { value: 0 }, px: { value: 1 } };
  const dots = new T.Points(dotGeo, new T.ShaderMaterial({
    uniforms: dotU, transparent: true, depthWrite: false,
    vertexShader: `uniform vec2 bot,ball;uniform float ping,px;varying float g,f;
      void main(){vec3 p=position;float d=distance(p.xz,bot),b=distance(p.xz,ball);
      g=smoothstep(1.1,0.,abs(d-ping))*smoothstep(17.,5.,ping);float lift=exp(-b*b*.55);
      p.y+=lift*.5*smoothstep(.15,.9,b)+g*.14;g=max(g,lift*.9);
      vec4 v=modelViewMatrix*vec4(p,1.);f=smoothstep(40.,14.,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=px*(62.+g*46.)/-v.z;}`,
    fragmentShader: `varying float g,f;void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;
      gl_FragColor=vec4(mix(vec3(.25,.36,.55),vec3(1.,.8,.22),g),f*(.55+.45*g));}`,
  })); scene.add(dots);

  const bot = buildRobot(); scene.add(bot.group);
  const S = { x: -1, z: 2.5, th: 0, v: 0, k: 0, dir: 1, close: 0, slow: 0, px: 0, pz: 0, esc: 0, ek: 0, ed: 1 };

  const R = 0.34;
  const ball = new T.Mesh(new T.SphereGeometry(R, 32, 24), new T.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.45, emissive: 0x4a3200 }));
  ball.castShadow = true; scene.add(ball);
  const B = { x: 3, z: 1, tx: 3, tz: 1 };

  // Obstacles: rotated boxes, treated as circles by the planner.
  const obs = [], cardboard = new T.MeshStandardMaterial({ color: 0xc08d5a, roughness: 0.9 }), tape = new T.MeshStandardMaterial({ color: 0xe6cfa3, roughness: 0.7 });
  function addBox(x, z, s = 1.3, drop = true) {
    const g = new T.Group(), h = s * 0.85, d = s * 0.85, a = (x * 7.3 + z * 3.1) % Math.PI;
    const m = new T.Mesh(new T.BoxGeometry(s, h, d), cardboard), t = new T.Mesh(new T.BoxGeometry(s * 1.004, h * 1.004, d * 0.16), tape);
    m.position.y = t.position.y = h / 2; m.castShadow = m.receiveShadow = t.receiveShadow = true;
    g.add(m, t); g.position.set(x, drop && !still ? 7 : 0, z); g.rotation.y = -a; scene.add(g);
    obs.push({ x, z, a, hx: s / 2, hz: d / 2, r: Math.hypot(s, d) / 2, g, vy: 0 });
    if (obs.length > 9) scene.remove(obs.shift().g);
  }

  // 18 candidate arcs like the real robot: 17 spread evenly, plus one aimed exactly at the ball (pure pursuit)
  const N = 17, STEPS = 14, LOOK = 5.2, KMAX = 0.5, arcs = [];
  for (let i = 0; i <= N; i++) {
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(new Float32Array((STEPS + 1) * 3), 3));
    const l = new T.Line(geo, new T.LineBasicMaterial({ transparent: true, opacity: 0.3, color: 0x6f93cc })); l.frustumCulled = false; scene.add(l); arcs.push(l);
  }
  const best = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: 0xffd23f, side: T.DoubleSide, transparent: true, opacity: 0.85 }));
  best.geometry.setAttribute('position', new T.BufferAttribute(new Float32Array((STEPS + 1) * 6), 3));
  best.geometry.setIndex(Array.from({ length: STEPS }, (_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]).flat()); best.frustumCulled = false; scene.add(best);

  // LiDAR hits
  const RAYS = 240, hp = new Float32Array(RAYS * 3), lp = new Float32Array(RAYS * 6);
  const hits = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ color: 0xffd23f, size: 0.13, sizeAttenuation: true })); hits.geometry.setAttribute('position', new T.BufferAttribute(hp, 3));
  const rays = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.13, depthWrite: false })); rays.geometry.setAttribute('position', new T.BufferAttribute(lp, 3));
  hits.frustumCulled = rays.frustumCulled = false; scene.add(hits, rays);

  let A = { x: 9, z0: -5, z1: 5 }, ride = false, mouse = { x: 0, y: 0 }, lastMove = -1e9;
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight, narrow = w / h < 0.9;
    renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = narrow ? 50 : 38; cam.updateProjectionMatrix();
    dotU.px.value = renderer.getPixelRatio() * (h / 900);
    A = narrow ? { x: 3.6, z0: -5, z1: 5 } : { x: clamp(6.2 * cam.aspect, 5, 11), z0: -5.5, z1: 5 };
  }
  new ResizeObserver(resize).observe(stage); resize();
  (A.x > 5 ? [[1.5, -2.5, 1.5], [6.5, -1, 1.3], [5, 3.6, 1.2], [-3, -1.2, 1.2]] : [[1.8, -2, 1.2], [-1.8, 0.2, 1.1]]).forEach((o) => addBox(...o, false));
  if (A.x <= 5) { S.x = 0; S.z = 3.6; S.th = -1.2; }

  const ray = new T.Raycaster(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  function aim(e) {
    const r = canvas.getBoundingClientRect();
    mouse = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: 1 - ((e.clientY - r.top) / r.height) * 2 };
    if (ride) { // steer the ball left and right in front of the robot
      const a = S.th + mouse.x * 0.9, d = 5 + mouse.y * 2; B.tx = S.x + Math.cos(a) * d; B.tz = S.z + Math.sin(a) * d;
    } else {
      ray.setFromCamera(mouse, cam);
      if (!ray.ray.intersectPlane(plane, hit)) return;
      B.tx = hit.x; B.tz = hit.z;
    }
    B.tx = clamp(B.tx, -A.x, A.x); B.tz = clamp(B.tz, A.z0, A.z1); lastMove = performance.now();
  }
  stage.addEventListener('pointermove', aim);
  stage.addEventListener('pointerdown', (e) => { if (!e.target.closest('a,button')) aim(e); });

  $('#box').onclick = () => {
    let x, z, i = 0;
    do { const t = 0.35 + Math.random() * 0.4; x = S.x + (B.x - S.x) * t + (Math.random() - 0.5) * (1 + i * 0.3); z = S.z + (B.z - S.z) * t + (Math.random() - 0.5) * (1 + i * 0.3); }
    while (++i < 40 && (Math.hypot(x - S.x, z - S.z) < 2.6 || Math.hypot(x - B.x, z - B.z) < 1.3 || Math.abs(x) > A.x || z < A.z0 || z > A.z1 || obs.some((o) => Math.hypot(o.x - x, o.z - z) < 1.6)));
    if (i < 40) addBox(x, z, 1.1 + Math.random() * 0.4);
  };
  $('#ride').onclick = (e) => { ride = !ride; e.currentTarget.setAttribute('aria-pressed', ride); e.currentTarget.textContent = ride ? 'Leave the robot' : 'Ride on the robot'; stage.classList.toggle('riding', ride); };

  const clear = (x, z) => obs.reduce((m, o) => Math.min(m, Math.hypot(o.x - x, o.z - z) - o.r), 9);

  function rollout(k, dir) {
    let x = S.x, z = S.z, th = S.th, minc = 9, near = 1e9, blocked = 0; const ds = LOOK / STEPS, pts = [[x, z, th]];
    for (let i = 0; i < STEPS; i++) {
      th += k * ds * dir; x += Math.cos(th) * ds * dir; z += Math.sin(th) * ds * dir; pts.push([x, z, th]);
      const c = clear(x, z); minc = Math.min(minc, c); if (c < 0.92 && !blocked) blocked = STEPS - i;
      if (!blocked) near = Math.min(near, Math.hypot(B.x - x, B.z - z) + 0.7 * Math.abs(wrap(Math.atan2(B.z - z, B.x - x) - th)));
    }
    if (near > 1e8) near = 12;
    const out = Math.max(0, Math.abs(x) - A.x - 2) + Math.max(0, A.z0 - 2.5 - z, z - A.z1 - 2);
    return { k, dir, pts, cost: near + blocked * 1.6 + Math.max(0, 1.5 - minc) * 1.5 + out * 2 + Math.abs(k - S.k) * 0.9 + (dir < 0 ? 2.4 : 0) + (dir !== S.dir ? 1.1 : 0) };
  }

  function step(dt) {
    B.x += clamp((B.tx - B.x) * 7 * dt, -9 * dt, 9 * dt); B.z += clamp((B.tz - B.z) * 7 * dt, -9 * dt, 9 * dt);
    for (const o of obs) { // ball can't pass through a box
      const dx = B.x - o.x, dz = B.z - o.z, d = Math.hypot(dx, dz) || 1e-3, m = o.r * 0.9 + R; if (d < m) { B.x = o.x + (dx / d) * m; B.z = o.z + (dz / d) * m; }
    }
    { // nor through the robot
      const c = Math.cos(S.th), n = Math.sin(S.th), dx = B.x - S.x, dz = B.z - S.z; let u = dx * c + dz * n, v = -dx * n + dz * c;
      const ex = 1.35 + R - Math.abs(u), ez = 1.08 + R - Math.abs(v);
      if (ex > 0 && ez > 0) { if (ex < ez) u += ex * (u < 0 ? -1 : 1); else v += ez * (v < 0 ? -1 : 1); B.x = S.x + u * c - v * n; B.z = S.z + u * n + v * c; }
    }
    const dist = Math.hypot(B.x - S.x, B.z - S.z), ang = Math.abs(wrap(Math.atan2(B.z - S.z, B.x - S.x) - S.th));
    const fwd = [], back = []; let pick = null;
    const consider = (k, d) => { const p = rollout(k, d); (d > 0 ? fwd : back).push(p); if (!pick || p.cost < pick.cost) pick = p; };
    for (let i = 0; i < N; i++) for (const d of [1, -1]) consider((i / (N - 1) * 2 - 1) * KMAX, d);
    consider(clamp((2 * Math.sin(wrap(Math.atan2(B.z - S.z, B.x - S.x) - S.th))) / Math.max(dist, 0.5), -KMAX, KMAX), 1);
    // stop 30 cm from the ball (measured from the camera at the front)
    const gap = dist - 1.3 - R;
    // inside its turning circle it can't face the ball by driving on, so it settles after a moment
    if (Math.hypot(B.tx - B.x, B.tz - B.z) > 0.4 || gap > 3.4) S.close = 0; else if (gap < 3) S.close += dt;
    const arrived = gap < 3 && (ang < 0.9 || S.close > 2.2);
    // no progress for a while: back out the other way, then plan again
    S.slow += dt;
    if (arrived || Math.hypot(S.x - S.px, S.z - S.pz) > 1.3) { S.slow = 0; S.px = S.x; S.pz = S.z; }
    if (S.slow > 1.6) { S.slow = 0; S.esc = 1.3; S.ed = -S.dir; S.ek = (Math.random() * 2 - 1) * KMAX; }
    if (S.esc > 0 && !arrived) {
      S.esc -= dt;
      const opts = (S.ed > 0 ? fwd : back).map((q) => [q, q.pts.slice(0, 8).reduce((m, c) => Math.min(m, clear(c[0], c[1])), 3) * 3 - Math.abs(q.k - S.ek)]);
      pick = opts.sort((a, b) => b[1] - a[1])[0][0];
    }
    let want = arrived ? 0 : pick.dir * clamp(1.2 + (gap - 3) * 0.9, 1.4, 4.6) * (pick.dir < 0 ? 0.6 : 1);
    if (gap < 1.2 && ang < 0.9 && S.esc <= 0 && clear(S.x - Math.cos(S.th) * 1.2, S.z - Math.sin(S.th) * 1.2) > 1) want = -1.6;
    S.k += clamp((arrived ? 0 : pick.k) - S.k, -1.6 * dt, 1.6 * dt); S.dir = pick.dir;
    S.v += clamp(want - S.v, -9 * dt, 6 * dt);
    const nx = S.x + Math.cos(S.th) * S.v * dt, nz = S.z + Math.sin(S.th) * S.v * dt;
    if (clear(nx, nz) > 0.75 || clear(nx, nz) > clear(S.x, S.z)) { S.x = nx; S.z = nz; S.th += S.k * S.v * dt; } else S.v = 0;
    return { plans: pick.dir > 0 ? fwd : back, pick, arrived };
  }

  function cast(px, pz, a) {
    const dx = Math.cos(a), dz = Math.sin(a); let t = 11;
    const inB = (B.x - px) * dx + (B.z - pz) * dz, off = Math.abs((B.x - px) * dz - (B.z - pz) * dx); if (inB > 0 && off < R) t = Math.min(t, inB - Math.sqrt(R * R - off * off));
    for (const o of obs) {
      const c = Math.cos(o.a), s = Math.sin(o.a), rx = px - o.x, rz = pz - o.z;
      const ox = rx * c + rz * s, oz = -rx * s + rz * c, ux = dx * c + dz * s, uz = -dx * s + dz * c;
      const a1 = (-o.hx - ox) / ux, a2 = (o.hx - ox) / ux, b1 = (-o.hz - oz) / uz, b2 = (o.hz - oz) / uz;
      const n = Math.max(Math.min(a1, a2), Math.min(b1, b2)), f = Math.min(Math.max(a1, a2), Math.max(b1, b2)); if (n > 0 && n < f) t = Math.min(t, n);
    }
    return t;
  }

  const look = new T.Vector3(0, 0, 0), goal = new T.Vector3(), lookGoal = new T.Vector3(); cam.position.set(0, 13, 17);
  function draw(p, dt, now) {
    bot.group.position.set(S.x, 0, S.z); bot.group.rotation.y = -S.th;
    for (const w of bot.wheels) w.rotation.z -= (S.v * dt) / 0.35;
    for (const w of bot.steer) w.rotation.y = -Math.atan(S.k * 1.4);
    if (!still) bot.lidar.rotation.y -= dt * 9;
    const ox = ball.position.x, oz = ball.position.z; ball.position.set(B.x, R, B.z);
    ball.rotation.z -= (B.x - ox) / R; ball.rotation.x += (B.z - oz) / R;
    for (const o of obs) if (o.g.position.y > 0) { o.vy -= 30 * dt; o.g.position.y += o.vy * dt; if (o.g.position.y < 0) { o.g.position.y = 0; o.vy = Math.abs(o.vy) > 3 ? -o.vy * 0.28 : 0; if (o.vy) o.g.position.y = 0.001; } }

    arcs.forEach((l) => { l.visible = false; });
    p.plans.forEach((q, i) => { const a = arcs[i].geometry.attributes.position; q.pts.forEach((c, j) => a.setXYZ(j, c[0], 0.05, c[1])); a.needsUpdate = true; arcs[i].visible = !p.arrived; });
    best.visible = !p.arrived; const a = best.geometry.attributes.position;
    p.pick.pts.forEach(([x, z, th], j) => { const nx = -Math.sin(th) * 0.05, nz = Math.cos(th) * 0.05; a.setXYZ(2 * j, x + nx, 0.07, z + nz); a.setXYZ(2 * j + 1, x - nx, 0.07, z - nz); }); a.needsUpdate = true;

    const lx = S.x + Math.cos(S.th) * 0.1, lz = S.z + Math.sin(S.th) * 0.1;
    for (let i = 0; i < RAYS; i++) {
      const an = (i / RAYS) * Math.PI * 2, t = cast(lx, lz, an), ok = t < 11, x = lx + Math.cos(an) * t, z = lz + Math.sin(an) * t;
      hp.set([x, ok ? 0.55 : -9, z], i * 3); lp.set(ok ? [lx, 1.5, lz, x, 0.55, z] : [0, -9, 0, 0, -9, 0], i * 6);
    }
    hits.geometry.attributes.position.needsUpdate = rays.geometry.attributes.position.needsUpdate = true;
    dotU.bot.value.set(S.x, S.z); dotU.ball.value.set(B.x, B.z); dotU.ping.value = still ? 4 : ((now / 1000) % 2.6) * 6.5;

    const narrow = cam.aspect < 0.9;
    if (ride) { const c = Math.cos(S.th), s = Math.sin(S.th); goal.set(S.x - c * 5.4, 4, S.z - s * 5.4); lookGoal.set(S.x + c * 3.5, 0.2, S.z + s * 3.5); }
    else { goal.set(mouse.x * 2.4, (narrow ? 17 : 11.5) + mouse.y * 1.4, narrow ? 17 : 15); lookGoal.set(mouse.x * 0.4, 0, narrow ? -1.5 : -0.9); }
    const e = 1 - Math.exp(-dt * (ride ? 4 : 3)); cam.position.lerp(goal, e); look.lerp(lookGoal, e); cam.lookAt(look);
    renderer.render(scene, cam);
  }

  let last = performance.now(), visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(stage);
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.04, (now - last) / 1000); last = now; if (!visible || dt <= 0) return;
    if (!still && now - lastMove > 5000) { const t = now / 1900; B.tx = A.x * 0.3 + Math.sin(t) * A.x * 0.55; B.tz = Math.sin(t * 2) * 2.6 + 0.6; }
    draw(step(dt), dt, now);
  });
  stage.classList.add('ready');
  if (location.hash === '#test') window.__sim = { S, B, A, obs, clear, step, addBox, stop: () => renderer.setAnimationLoop(null) };
}

try { start(); } catch (err) { console.error(err); $('#stage').classList.add('flat'); }

// Project cards lean toward the cursor.
if (!still && matchMedia('(hover: hover)').matches) for (const c of document.querySelectorAll('.card')) {
  c.addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    c.style.transform = `perspective(900px) rotateX(${-y * 12}deg) rotateY(${x * 14}deg) scale(1.02)`;
  });
  c.addEventListener('pointerleave', () => { c.style.transform = ''; });
}
