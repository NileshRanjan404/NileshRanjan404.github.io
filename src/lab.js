// The 3D part of the page. Loaded after the page itself, and each scene is built only when it comes near the screen.
import * as THREE from 'three';
import { initRenderer, still, warm } from './lib/stage.js';
import { loadCad } from './models/rover.js';
import { Explorer } from './scenes/explorer.js';
import { AvoidScene } from './scenes/avoid.js';
import { FollowScene } from './scenes/follow.js';
import { PLAN } from './sim/config.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const part = (id) => $(`#parts [data-part="${id}"]`);
const name = (id) => $('.pick b', part(id)).textContent;
const near = (el, run) => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { rootMargin: '500px 0px' }); io.observe(el); };
const tools = (host, stage, more = {}) => $$('[data-do]', host).forEach((b) => b.addEventListener('click', () => ({ in: () => stage.zoom(0.8), out: () => stage.zoom(1.25), home: () => stage.goHome(), ...more })[b.dataset.do]()));

const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.append(tip);
const hint = (id, e) => { tip.hidden = !id; if (id) { tip.textContent = name(id); tip.style.left = `${e.clientX}px`; tip.style.top = `${e.clientY}px`; } };

async function hero(cad) {
  const host = $('#hero3d'), box = $('#hero-part');
  const ex = new Explorer(host, cad, {
    from: [4.6, 2.35, 4.7], target: [0.05, 0.62, 0], fov: 30, min: 3, max: 13, floor: 9,
    label: '3D model of my robot. Arrow keys turn it, plus and minus zoom, N selects the next part.',
    onHover: hint,
    onSelect: (id) => {
      box.hidden = !id;
      if (!id) return;
      const li = part(id), h = document.createElement('h2'), row = document.createElement('div'), more = document.createElement('button'), shut = document.createElement('button');
      h.textContent = name(id); row.className = 'row'; more.textContent = 'Take it apart'; shut.textContent = 'Close'; more.className = 'main';
      const model = document.createElement('p'); model.className = 'model'; model.textContent = $('.pick span', li).textContent;
      more.onclick = () => { $('#explorer').scrollIntoView(); pending = id; window.explorer?.select(id); };
      shut.onclick = () => ex.select(null);
      row.append(more, shut); box.replaceChildren(h, model, $('.more p', li).cloneNode(true), row);
    },
  });
  const { stage } = ex;
  stage.onResize = (w, h) => {
    // On wide screens the robot sits to the right of the text.
    const side = w > 760;
    const tall = side && w / h < 1.35;                  // tablets: below the text instead
    if (side) stage.camera.setViewOffset(w, h, tall ? 0 : -w * 0.2, tall ? -h * 0.19 : h * 0.01, w, h); else stage.camera.clearViewOffset();
    const k = side ? Math.max(tall ? 1.35 : 1, 1.5 / (w / h)) : 1.05;
    stage.home.from.set(4.6, 2.35, 4.7).multiplyScalar(k);
    if (!stage.touched && !stage.tween) stage.camera.position.copy(stage.home.from);
  };
  // Idle: a slow turn until the visitor takes over, a slight steer, and a drift with the scroll.
  const start = stage.camera.position.clone(); let turn = 0;
  ex.idle = (dt, t) => {
    ex.rover.pose(Math.sin(t * 0.7) * 7, 0);
    if (stage.touched || ex.selected || stage.tween) return;
    turn += dt; start.copy(stage.home.from).applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(turn * 0.22) * 0.55 + scrollY * 0.0009);
    stage.camera.position.copy(start); stage.camera.position.y += scrollY * 0.0016;
  };
  stage.resize(); tools($('.hero-tools'), stage, { home: () => { ex.select(null); stage.touched = false; turn = 0; } });
  await warm(stage);
  window.hero = ex;
  requestAnimationFrame(() => document.body.classList.add('ready'));
}

let pending = null;
function explorer(cad) {
  const host = $('#explorer3d'), slider = $('#apart');
  const ex = new Explorer(host, cad, {
    from: [4.4, 2.7, 4.9], target: [0.05, 0.6, 0], fov: 34, min: 2.4, max: 16, floor: 8,
    label: '3D model of my robot. Arrow keys turn it, plus and minus zoom, N selects the next part.',
    onHover: hint,
    onSelect: (id) => $$('#parts li').forEach((li) => { const on = li.dataset.part === id; li.classList.toggle('open', on); $('.pick', li).setAttribute('aria-pressed', on); }),
  });
  window.explorer = ex;
  const home = ex.stage.home;
  const pull = () => {
    const k = slider.value / 100, w = host.clientWidth, h = host.clientHeight; ex.setApart(k);
    const fit = Math.max(1, 1.12 / (w / h));
    home.from.set(4.4, 2.7, 4.9).multiplyScalar((1 + k * 0.6) * fit); home.target.set(0.05, 0.6 + k * 0.45, 0);
    if (!ex.selected) ex.stage.look(home.from, home.target, 0.5); else ex.focus(ex.selected);
  };
  ex.stage.onResize = () => { if (!ex.stage.touched) { const k = slider.value / 100, fit = Math.max(1, 1.12 / (host.clientWidth / host.clientHeight)); home.from.set(4.4, 2.7, 4.9).multiplyScalar((1 + k * 0.6) * fit); if (!ex.stage.tween) ex.stage.camera.position.copy(home.from); } };
  ex.stage.resize();
  slider.addEventListener('input', pull);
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

function avoid(cad) {
  const play = $('#avoid-play'), add = $('#avoid-add'), host = $('#avoid3d');
  const scene = (window.avoid = new AvoidScene(host, cad, () => refresh())), { sim } = scene, hz = rate(sim);
  function refresh() { play.textContent = scene.playing ? 'Pause' : 'Start'; add.disabled = sim.room.boxes.length >= 8; $('#avoid-remove').disabled = !sim.room.boxes.length; }
  play.addEventListener('click', () => { scene.playing = !scene.playing; refresh(); });
  add.addEventListener('click', () => { scene.add(); refresh(); });
  $('#avoid-remove').addEventListener('click', () => { scene.remove(); refresh(); });
  $('#avoid-reset').addEventListener('click', () => { scene.reset(); refresh(); });
  tools(host, scene.stage, { top: () => { scene.stage.chase = null; scene.top(); }, ride: () => scene.ride(true), home: () => scene.ride(false) });
  live($('#avoid-hud'), 'obstacle', scene, () => {
    const { arcs, best } = sim.plan, no = arcs.filter((a) => a.rejected).length;
    return [['Mode', !scene.playing ? 'Paused' : { DRIVE: 'Driving', SQUEEZE: 'Squeezing past', BLOCKED: 'Boxed in' }[sim.mode]], ['LiDAR points', String(sim.scan.hits.length)], ['Boxes seen', `${scene.seen ?? 0} of ${sim.room.boxes.length}`],
      ['Curves with room', `${arcs.length - no} of ${arcs.length}`], ['Chosen curve', best < 0 ? 'none' : angle(arcs[best].steer)], ['Speed', `${(sim.car.v * 100).toFixed(0)} cm/s`], ['Planner', hz()]];
  });
  refresh(); host.classList.add('loaded');
}

function follow(cad) {
  const track = $('#follow-track'), host = $('#follow3d');
  const scene = (window.follow = new FollowScene(host, cad, $('#eye'))), { sim } = scene, hz = rate(sim);
  const refresh = () => { track.textContent = sim.enabled ? 'Stop tracking' : 'Start tracking'; };
  track.addEventListener('click', () => { scene.track(!sim.enabled); refresh(); });
  $('#follow-hop').addEventListener('click', () => scene.hop());
  $('#follow-reset').addEventListener('click', () => { scene.reset(); refresh(); });
  tools(host, scene.stage, { ride: () => scene.ride(true), home: () => scene.ride(false) });
  live($('#follow-hud'), 'ball-following', scene, () => {
    const mode = { FOLLOW: 'Following', MEMORY: 'Going by memory', ARRIVED: 'Arrived', WAIT_CLOSE: 'Waiting by the ball', SQUEEZE: 'Squeezing past', BLOCKED: 'Boxed in', SEARCH: 'Searching', STOPPED: 'Stopped' }[sim.mode];
    const gap = Number.isFinite(sim.gap) ? sim.gap : sim.mode === 'WAIT_CLOSE' ? sim.lastGap : null;
    return [['Mode', mode], ['Camera', sim.enabled ? (sim.measured ? 'sees the ball' : 'no ball') : 'off'], ['Camera distance', sim.measured ? `${sim.measured.depth.toFixed(2)} m` : '–'], ['Gap to ball', gap == null || !sim.enabled ? '–' : `${Math.max(0, gap * 100).toFixed(0)} cm`],
      ['Steering', angle(sim.car.steer)], ['Speed', `${(sim.car.v * 100).toFixed(0)} cm/s`], ['Planner', sim.enabled ? hz() : 'off']];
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
