// The 3D part of the page. Loaded after the page itself, and each scene is built only when it comes near the screen.
import * as THREE from 'three';
import { initRenderer, still, warm } from './lib/stage.js';
import { loadCad } from './models/rover.js';
import { Explorer } from './scenes/explorer.js';
import { AvoidScene } from './scenes/avoid.js';
import { FollowScene } from './scenes/follow.js';
import { beam } from './scenes/room.js';
import { explain, scores } from './sim/explain.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const part = (id) => $(`#parts [data-part="${id}"]`);
const name = (id) => $('.pick b', part(id)).textContent;
const near = (el, run) => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { rootMargin: '500px 0px' }); io.observe(el); };
const tools = (host, stage, more = {}) => $$('[data-do]', host).forEach((b) => b.addEventListener('click', () => ({ in: () => stage.zoom(0.8), out: () => stage.zoom(1.25), home: () => stage.goHome(), ...more })[b.dataset.do]()));

const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.append(tip);
const hint = (id, e) => { tip.hidden = !id; if (id) { tip.textContent = name(id); tip.style.left = `${e.clientX}px`; tip.style.top = `${e.clientY}px`; } };

const spotList = (ids, label) => ids.map((id) => ({ id, name: name(id), label }));

async function hero(cad) {
  const host = $('#hero3d'), box = $('#hero-part');
  const ex = new Explorer(host, cad, {
    from: [4.6, 2.35, 4.7], target: [0.05, 0.62, 0], fov: 30, min: 3, max: 13, floor: 9,
    label: '3D model of my robot. Arrow keys turn it, plus and minus zoom, N selects the next part.',
    onHover: hint, spots: { el: $('#hero-spots'), items: spotList(['lidar', 'camera', 'pi', 'steering'], true), focusable: true },
    onSelect: (id) => {
      box.hidden = !id;
      if (!id) return;
      const li = part(id), h = document.createElement('h2'), row = document.createElement('div'), more = document.createElement('button'), shut = document.createElement('button');
      h.textContent = name(id); row.className = 'row'; more.textContent = 'Take it apart'; shut.textContent = 'Close'; more.className = 'main';
      const model = document.createElement('p'); model.className = 'model'; model.textContent = $('.pick span', li).textContent;
      more.onclick = () => { $('#explorer').scrollIntoView(); pending = id; window.explorer?.select(id); };
      shut.onclick = () => ex.select(null);
      row.append(more, shut); box.replaceChildren(h, model, Object.assign(document.createElement('p'), { textContent: $$('.more dd', li)[1].textContent }), row);
    },
  });
  const { stage } = ex;
  stage.onResize = (w, h) => {
    // On wide screens the robot sits to the right of the text.
    const side = w > 760;
    const tall = side && w / h < 1.35;                  // tablets: below the text instead
    if (side) stage.camera.setViewOffset(w, h, tall ? 0 : -w * 0.225, tall ? -h * 0.19 : h * 0.01, w, h); else stage.camera.clearViewOffset();
    const k = side ? Math.max(tall ? 1.35 : 1.06, 1.62 / (w / h), tall ? 0 : 1400 / w) : 1.05;
    stage.home.from.set(4.6, 2.35, 4.7).multiplyScalar(k);
    if (!stage.touched && !stage.tween) stage.camera.position.copy(stage.home.from);
  };
  // The LiDAR's beam sweeps over the floor around the robot.
  const sweep = beam(6, 0.5); sweep.position.set(0.145, 0.01, 0); if (!still) stage.scene.add(sweep);
  // The idle motion fades out when nobody has touched the page for a while, so the 3D stops using power.
  let energy = 1, quiet = 0;
  for (const e of ['pointermove', 'pointerdown', 'scroll', 'keydown']) addEventListener(e, () => { quiet = 0; stage.dirty = true; }, { passive: true });
  // Idle: a slow turn until the visitor takes over, a slight steer, and a drift with the scroll.
  const start = stage.camera.position.clone(); let turn = 0, clock = 0;
  ex.idle = (dt) => {
    quiet += dt; energy = Math.max(0, Math.min(1, energy + (quiet > 45 ? -dt : dt) / 2)); stage.animate = energy > 0; dt *= energy;
    clock += dt; sweep.rotation.y = clock * 1.9; ex.rover.pose(Math.sin(clock * 0.7) * 7, 0);
    if (stage.touched || ex.selected || stage.tween) return;
    turn += dt; start.copy(stage.home.from).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(turn * 0.22) * 0.55 + scrollY * 0.0009);
    stage.camera.position.copy(start); stage.camera.position.y += scrollY * 0.0016;
  };
  stage.resize(); tools($('.hero-tools'), stage, { home: () => { ex.select(null); stage.touched = false; turn = 0; } });
  await warm(stage);
  window.hero = ex;
  // Start further away and glide in.
  if (!still && scrollY < 200) { const { from, target } = stage.home; stage.camera.position.copy(from).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.9).multiplyScalar(1.45); stage.look(from.clone(), target.clone(), 2.4); }
  requestAnimationFrame(() => document.body.classList.add('ready'));
}

let pending = null;
function explorer(cad) {
  const host = $('#explorer3d'), slider = $('#apart'), detail = $('#part-detail'), empty = detail.firstElementChild;
  const ex = new Explorer(host, cad, {
    from: [4.4, 2.7, 4.9], target: [0.05, 0.6, 0], fov: 34, min: 2.4, max: 16, floor: 8,
    label: '3D model of my robot. Arrow keys turn it, plus and minus zoom, N selects the next part.',
    onHover: hint, spots: { el: $('#explorer-spots'), items: spotList($$('#parts li').map((li) => li.dataset.part)) },
    onSelect: (id) => {
      $$('#parts li').forEach((li) => $('.pick', li).setAttribute('aria-pressed', li.dataset.part === id));
      if (!id) { detail.replaceChildren(empty); return; }
      const li = part(id), h = document.createElement('h3'), model = document.createElement('span'), all = $('.more', li).cloneNode(true);
      h.textContent = name(id); model.textContent = $('.pick span', li).textContent; h.append(model);
      h.append($('.origin', all)); detail.replaceChildren(h, $('dl', all));
    },
  });
  window.explorer = ex; ex.stage.animate = false;      // draws only when something changes
  const home = ex.stage.home, fit = () => Math.max(1, 1.12 / (host.clientWidth / host.clientHeight));
  const frame = () => { const k = slider.value / 100; home.from.set(4.4, 2.7, 4.9).multiplyScalar((1 + k * 0.4) * fit()); home.target.set(0.05, 0.6 + k * 0.45, 0); };
  const views = { '#view-normal': 0, '#view-apart': 100 };
  const pull = () => {
    ex.setApart(slider.value / 100); frame();
    for (const [b, v] of Object.entries(views)) $(b).setAttribute('aria-pressed', +slider.value === v);
    if (!ex.selected) ex.stage.look(home.from, home.target, 0.8); else ex.focus(ex.selected);
  };
  ex.stage.onResize = () => { if (ex.stage.touched) return; frame(); if (!ex.stage.tween && !ex.selected) { ex.stage.camera.position.copy(home.from); ex.stage.controls.target.copy(home.target); } };
  ex.stage.resize();
  slider.addEventListener('input', pull);
  for (const [b, v] of Object.entries(views)) $(b).addEventListener('click', () => { slider.value = v; if (v) ex.select(null, false); pull(); });
  $('#explorer-reset').addEventListener('click', () => { slider.value = 0; ex.reset(); pull(); $$('#parts .eye').forEach((b) => b.setAttribute('aria-pressed', 'true')); });
  for (const li of $$('#parts li')) {
    const id = li.dataset.part;
    $('.pick', li).addEventListener('click', () => { const on = ex.selected === id ? null : id; ex.select(on); $('.eye', li).setAttribute('aria-pressed', !ex.hidden.has(id)); });
    $('.eye', li).addEventListener('click', (e) => e.currentTarget.setAttribute('aria-pressed', ex.toggle(id)));
  }
  tools(host, ex.stage); host.classList.add('loaded');
  if (pending) ex.select(pending);
}

// Live values: shown under each simulation, and in "The numbers" for the one used last.
const hud = (el, rows) => { el.replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; })); };
function live(el, source, scene, rows) {
  setInterval(() => {
    if (!scene.stage.visible) return;
    const r = rows(); hud(el, r); hud($('#live'), r); $('#live-source').textContent = `From the ${source} simulation. Not data from the real robot.`;
  }, 200);
}
const rate = (sim) => { let n = 0, from = sim.t, hz = 0; const think = sim.think.bind(sim); sim.think = () => { n++; think(); }; return () => { if (sim.t < from) from = sim.t; if (sim.t - from >= 1) { hz = n / (sim.t - from); n = 0; from = sim.t; } return hz ? `${Math.round(hz)} Hz` : '–'; }; };
const angle = (d) => (Math.abs(d) < 0.3 ? 'straight' : `${Math.abs(d).toFixed(1)}° ${d > 0 ? 'left' : 'right'}`);

const heading = (a) => `${Math.round((((a * 180) / Math.PI) % 360 + 360) % 360) % 360}°`, spotAt = ([x, y]) => `${x.toFixed(1)}, ${y.toFixed(1)} m`;

function avoid(cad) {
  const play = $('#avoid-play'), add = $('#avoid-add'), host = $('#avoid3d');
  const scene = (window.avoid = new AvoidScene(host, cad, () => refresh())), { sim } = scene, hz = rate(sim);
  function refresh() { play.textContent = scene.playing ? 'Pause' : 'Start'; add.disabled = sim.room.boxes.length >= 8; $('#avoid-remove').disabled = !sim.room.boxes.length; }
  play.addEventListener('click', () => { scene.playing = !scene.playing; refresh(); });
  add.addEventListener('click', () => { scene.add(); refresh(); });
  $('#avoid-remove').addEventListener('click', () => { scene.remove(); refresh(); });
  $('#avoid-reset').addEventListener('click', () => { scene.reset(); refresh(); });
  tools(host, scene.stage, { top: () => { scene.stage.chase = null; scene.top(); }, ride: () => scene.ride(true), home: () => scene.ride(false) });
  // One bar per steering angle, from full left to full right, redrawn with every planner cycle shown.
  const bars = sim.plan.arcs.map(() => { const b = document.createElement('i'); $('#scores').append(b); return b; }), say = $('#decision');
  let said = 0;
  const show = () => {
    const { plan } = sim, value = scores(plan), order = plan.arcs.map((_, i) => i).sort((a, b) => plan.arcs[b].steer - plan.arcs[a].steer);
    order.forEach((i, n) => { bars[n].className = i === plan.best ? 'best' : plan.arcs[i].rejected ? 'no' : ''; bars[n].style.setProperty('--v', value[i] === null ? 0.06 : 0.12 + value[i] * 0.88); });
    if (scene.playing && performance.now() - said < 900) return;   // slow enough to read
    said = performance.now(); say.textContent = explain(plan, sim.mode);
  };
  setInterval(() => { if (scene.stage.visible) show(); }, 100); show();
  live($('#avoid-hud'), 'obstacle', scene, () => {
    const { arcs, best } = sim.plan, no = arcs.filter((a) => a.rejected).length;
    return [['Mode', !scene.playing ? 'Paused' : { DRIVE: 'Driving', SQUEEZE: 'Squeezing past', BLOCKED: 'Boxed in' }[sim.mode]], ['LiDAR points', String(sim.scan.hits.length)], ['Boxes seen', `${scene.seen ?? 0} of ${sim.room.boxes.length}`],
      ['Curves with room', `${arcs.length - no} of ${arcs.length}`], ['Steering', best < 0 ? 'stopped' : angle(arcs[best].steer)], ['Heading', heading(sim.car.yaw)], ['Speed', `${(sim.car.v * 100).toFixed(0)} cm/s`], ['Planner', hz()]];
  });
  refresh(); host.classList.add('loaded');
}

function follow(cad) {
  const track = $('#follow-track'), host = $('#follow3d');
  const scene = (window.follow = new FollowScene(host, cad, $('#eye'))), { sim } = scene, hz = rate(sim);
  const refresh = () => { track.textContent = sim.enabled ? 'Stop tracking' : 'Start tracking'; };
  track.addEventListener('click', () => { scene.track(!sim.enabled); refresh(); });
  $('#follow-mask').addEventListener('change', (e) => { scene.showMask = e.target.checked; scene.first = true; scene.stage.dirty = true; });
  $('#follow-hop').addEventListener('click', () => scene.hop());
  $('#follow-reset').addEventListener('click', () => { scene.reset(); refresh(); });
  tools(host, scene.stage, { ride: () => scene.ride(true), home: () => scene.ride(false) });
  live($('#follow-hud'), 'ball-following', scene, () => {
    const mode = { FOLLOW: 'Following', MEMORY: 'Going by memory', ARRIVED: 'Arrived', WAIT_CLOSE: 'Waiting by the ball', SQUEEZE: 'Squeezing past', BLOCKED: 'Boxed in', SEARCH: 'Searching', STOPPED: 'Stopped' }[sim.mode];
    const gap = Number.isFinite(sim.gap) ? sim.gap : sim.mode === 'WAIT_CLOSE' ? sim.lastGap : null;
    const guess = scene.estimate();
    return [['Mode', mode], ['Camera', sim.enabled ? (sim.measured ? 'sees the ball' : 'no ball') : 'off'], ['Camera distance', sim.measured ? `${sim.measured.depth.toFixed(2)} m` : '–'], ['Gap to ball', gap == null || !sim.enabled ? '–' : `${Math.max(0, gap * 100).toFixed(0)} cm`],
      ['Ball is at', spotAt(sim.ball)], ['Tracker says', guess ? spotAt(guess.at) : '–'], ['Tracker error', guess ? `${guess.error.toFixed(guess.error < 9.5 ? 1 : 0)} cm` : '–'], ['Steering', angle(sim.car.steer)], ['Speed', `${(sim.car.v * 100).toFixed(0)} cm/s`], ['Planner', sim.enabled ? hz() : 'off']];
  });
  refresh(); host.classList.add('loaded');
}

// A scene that fails must not take the page down with it.
const guard = (run, host) => async (cad) => { try { await run(cad); } catch (err) { console.error(err); const w = $('.wait', host); if (w) w.textContent = 'This 3D scene could not start in your browser.'; } };

(async () => {
  try {
    if (!$('#hero3d')) return;
    initRenderer();
    const cad = await loadCad('assets/models/robot.glb');
    await guard(hero, $('#hero3d'))(cad);
    for (const [id, run] of [['#explorer3d', explorer], ['#avoid3d', avoid], ['#follow3d', follow]]) near($(id), () => guard(run, $(id))(cad));
  } catch (err) { console.error(err); document.body.classList.add('flat'); }
})();
