// The 3D part of the page. Loaded after the page itself, and each scene is built only when it comes near the screen.
import * as THREE from 'three';
import { initRenderer, still, warm } from './lib/stage.js';
import { loadCad } from './models/rover.js';
import { Explorer } from './scenes/explorer.js';
import { AvoidScene } from './scenes/avoid.js';
import { FollowScene } from './scenes/follow.js';
import { Spots } from './lib/spots.js';
import { laboratory, PLACES } from './scenes/laboratory.js';
import { explain, scores } from './sim/explain.js';
import { Universe, ORDER, NAMES, panel, build } from './universe.js';
import { hud as driveHud } from './hud.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const part = (id) => $(`#parts [data-part="${id}"]`);
const name = (id) => $('.pick b', part(id)).textContent;
const near = (el, run) => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { rootMargin: '500px 0px' }); io.observe(el); };
const tools = (host, stage, more = {}) => $$('[data-do]', host).forEach((b) => b.addEventListener('click', () => ({ in: () => stage.zoom(0.8), out: () => stage.zoom(1.25), home: () => stage.goHome(), ...more })[b.dataset.do]()));

const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.append(tip);
const hint = (id, e) => { tip.hidden = !id; if (id) { tip.textContent = name(id); tip.style.left = `${e.clientX}px`; tip.style.top = `${e.clientY}px`; } };

const spotList = (ids, label) => ids.map((id) => ({ id, name: name(id), label }));

// The hero is the laboratory itself: the robot on its turntable, and the stations around it.
const HALL = 1;                                             // raise when the files in assets/lab change
async function hero(cad) {
  const host = $('#hero3d'), box = $('#hero-part'), top = $('#top'), small = innerWidth < 760, title3d = $('.intro h1');
  let lab = null;
  const el = (tag, set) => Object.assign(document.createElement(tag), set);
  const card = (title, sub, text, buttons) => {
    const row = el('div', { className: 'row' });
    row.append(...buttons.map(([label, act, cls = '']) => (typeof act === 'string'
      ? el('a', { textContent: label, href: act, className: `button ${cls}` })
      : el('button', { type: 'button', textContent: label, onclick: act, className: cls }))));
    box.replaceChildren(el('h2', { textContent: title }), el('p', { className: 'model', textContent: sub }), el('p', { textContent: text }), row);
    box.hidden = false;
  };
  const ex = new Explorer(host, cad, {
    from: [-1.9, 1.75, 8.1], target: [0, 0.95, 0], fov: 31, min: 3.4, max: 11.5, floor: 0,
    label: 'My robot in a 3D laboratory. Arrow keys turn the view, plus and minus zoom, N selects the next part of the robot.',
    onHover: hint, spots: { el: $('#hero-spots'), items: spotList($$('#parts li').map((li) => li.dataset.part), true), focusable: true },
    onSelect: (id) => {
      top.classList.toggle('busy', !!id); box.hidden = !id;
      if (!id) return;
      const li = part(id);
      card(name(id), $('.pick span', li).textContent, $$('.more dd', li)[1].textContent, [
        ...(lab.apart ? [] : [['Take it apart', () => { location.hash = '#/robot'; }, 'main']]),
        ['Close', () => ex.select(null)],
      ]);
    },
  });
  const { stage } = ex;
  stage.controls.maxPolarAngle = 1.55; stage.camera.far = 90;
  stage.onResize = (w, h) => {
    // The robot stands right of the text, or under it on narrow screens.
    const side = w > 760, tall = side && w / h < 1.25, c = stage.camera;
    c.fov = side ? 31 : 40;
    // At a station the text is away and the panel is on the right (below, on phones), so the picture moves over.
    const m = lab?.shift ?? 0, mix = (a, b) => a + (b - a) * m;
    c.setViewOffset(w, h, mix(side && !tall ? -w * 0.2 : 0, side ? Math.max(w * 0.1, lab?.apart && w > 900 ? 186 : 0) : 0), mix(side ? (tall ? -h * 0.2 : -h * 0.05) : -h * 0.14, side ? 0 : h * 0.12), w, h);
    if (side) stage.home.from.set(-1.9, 1.75, 8.1).multiplyScalar(tall ? 1.3 : Math.max(1, 1.5 / (w / h)));
    else stage.home.from.set(-2.6, 1.9, 7.6).multiplyScalar(1.05 * Math.max(1, 0.5 / (w / h)));
    if (!stage.touched && !stage.tween && lab && !lab.place && lab.intro === null) stage.camera.position.copy(stage.home.from);
  };
  stage.resize();

  const texts = {
    bench: ['Electronics bench', 'The software side', 'How the robots sense, plan and steer, drawn from their real code.', '#architecture', 'Architecture'],
    arena: ['Test arena', 'Browser simulation', 'A dark room lit only by the robot’s LiDAR. Get in its way, lead it with a ball, or drive it yourself.', '#/arena', 'Ride there'],
    control: ['Control room', 'About me', 'Who I am, what I study, how to reach me, and a map of this place.', '#/control', 'Go up'],
  };
  const project = (id) => {
    const c = $(`#projects a[href="#${id}"]`).closest('.card');
    return [$('h3', c).textContent, $('.kind', c).textContent, $('p:not(.kind):not(.tools):not(.go)', c)?.textContent ?? '', `#/${id}`, 'Enter this world', `#${id}`, 'Case study'];
  };
  const info = Object.fromEntries(Object.keys(PLACES).map((id) => [id, texts[id] ?? project(id)]));
  const anchors = Object.fromEntries(Object.entries(PLACES).map(([id, p]) => {
    const o = new THREE.Object3D(); o.position.copy(p.at); o.updateMatrixWorld(); return [id, o];
  }));
  const marks = new Spots($('#places'), stage, Object.keys(PLACES).map((id) => ({ id, name: info[id][0], label: true })), {
    anchor: (id) => anchors[id], focusable: true, onPick: (id) => { if (ex.selected) ex.select(null); if (ORDER.includes(id)) location.hash = `#/${id}`; else lab.go(id); },
  });

  lab = await laboratory(ex, 'assets/lab/', HALL, {
    small,
    onIntro: (k) => {
      title3d.style.setProperty('--lit', `${k * 112 - 6}%`); top.classList.toggle('opening', k < 1);
      if (k >= 1) sessionStorage.setItem('lab', '1');
    },
    onPlace: (id) => {
      top.classList.toggle('away', !!id); marks.mark(id, new Set());
      if (!id) { box.hidden = !ex.selected; return; }
      const [title, sub, text, href, label, href2, label2] = info[id];
      card(title, sub, text, [[label, href, 'main'], ...(href2 ? [[label2, href2]] : []), ['Next stop', () => { const all = Object.keys(PLACES); lab.go(all[(all.indexOf(id) + 1) % all.length]); }], ['Back', () => lab.leave()]]);
    },
    onScanned: () => { $('#tour').hidden = false; $('.hero-tools p').textContent = 'The dots show every surface the beam can reach. The real robot’s LiDAR reads only the bright flat line.'; },
  });

  // The idle motion fades out when nobody has touched the page for a while, so the 3D stops using power.
  const parts = stage.update, start = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let energy = 1, quiet = 0, turn = 0;
  for (const e of ['pointermove', 'pointerdown', 'scroll', 'keydown']) addEventListener(e, () => { quiet = 0; stage.dirty = true; }, { passive: true });
  stage.update = (dt) => {
    const a = parts(dt), b = lab.update(dt); if (!still && Math.abs(wish - steer) > 0.02) { steer += (wish - steer) * (1 - Math.exp(-dt * 5)); ex.rover.pose(steer, 0); stage.dirty = true; }
    if (!still) {
      quiet += dt; energy = Math.max(0, Math.min(1, energy + (quiet > 45 ? -dt : dt) / 2));
      stage.animate = energy > 0 || lab.intro !== null;
      if (!stage.touched && !ex.selected && !stage.tween && !lab.place && !lab.apart && lab.intro === null) {
        turn += dt * energy;
        stage.camera.position.copy(start.copy(stage.home.from).applyAxisAngle(up, Math.sin(turn * 0.16) * 0.2 + scrollY * 0.0005));
        stage.camera.position.y += scrollY * 0.0022;
      }
    }
    top.classList.toggle('scanning', lab.scanTime != null);
    for (const m of marks.items) m.b.classList.toggle('seen', lab.seen.has(m.id));
    return a || b;
  };
  const after = stage.after;
  // Markers behind the text would be unreadable, so they wait until the view turns.
  const words = $('.intro');
  stage.after = () => {
    after?.(); marks.place();
    if (lab.place || top.classList.contains('opening')) return;
    const w = host.clientWidth, edge = w > 760 ? words.offsetLeft + words.offsetWidth - 40 : 0, base = w > 760 ? 0 : words.offsetHeight + 10;
    for (const { b } of marks.items) { const [, x, y] = b.style.transform.match(/\(([-\d.]+)px, ?([-\d.]+)px/) ?? [0, 0, 0]; if (+x < edge || +y < base) b.style.visibility = 'hidden'; }
  };

  // The robot notices you: its front wheels turn towards the pointer.
  let steer = 0, wish = 0; host.addEventListener('pointermove', (e) => { const b = host.getBoundingClientRect(); wish = Math.max(-11, Math.min(11, -(((e.clientX - b.left) / b.width) * 2 - 1 - 0.3) * 13)); });
  // Clicking the arena door opens it.
  let press = null; stage.canvas.addEventListener('pointerdown', (e) => { press = [e.clientX, e.clientY]; }); const ray = new THREE.Raycaster(), door = new THREE.Plane(new THREE.Vector3(0, 0, 1), 35.2), atDoor = (e) => { if (lab.apart || lab.intro !== null || ex.pick(e)) return false; const q = stage.ray(e, ray).ray.intersectPlane(door, new THREE.Vector3()); return !!q && Math.abs(q.x) < 6.3 && q.y > 0 && q.y < 9.1; };
  stage.canvas.addEventListener('pointerup', (e) => { if (press && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 7 && atDoor(e)) location.hash = '#/drive'; });
  stage.canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons && atDoor(e)) stage.canvas.style.cursor = 'pointer'; });

  const fresh = () => { ex.select(null); lab.leave(); stage.touched = false; turn = 0; };
  tools($('.hero-tools'), stage, { home: () => { if (lab.apart) { ex.select(null, false); lab.fit(); return; } fresh(); stage.goHome(); } });
  $('#scan').addEventListener('click', () => { if (ex.selected) ex.select(null); box.hidden = true; $('#tour').hidden = true; lab.scan(); scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' }); });
  $('#tour').addEventListener('click', () => { if (ex.selected) ex.select(null); lab.go(Object.keys(PLACES)[0]); });
  $('#skip-intro').addEventListener('click', () => lab.finish());
  $('#replay').addEventListener('click', () => { if (lab.apart) location.hash = '#/lab'; fresh(); lab.play(); });
  host.classList.add('live');
  stage.canvas.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (lab.intro !== null) lab.finish(); else lab.leave(); } });
  await warm(stage); stage.resize(); top.classList.add('has-lab');
  window.hero = ex; window.lab = lab;
  // ---- the workshop view: what the panel offers while the robot is in pieces
  const workshop = lab.workshop, slide = { id: 'robot', title: 'My robot, in pieces', ui: () => ({
    kind: 'Real CAD, with stand-ins for the electronics', href: '#ball-following-robot', code: 'https://github.com/NileshRanjan404/obstacle-avoidance-target-following',
    text: 'Every plate, wheel, clamp and red steering part is from my Fusion 360 files. Pick a part to see what it does and what it talks to.',
    rows: [{ choices: ex.rover.ids.map(name), value: ex.selected && name(ex.selected), on: (n) => { const id = ex.rover.ids.find((q) => name(q) === n); ex.select(ex.selected === id ? null : id); } }, ...(ex.selected ? [{ facts: ex.selected }] : []), { range: 'Pull apart', min: 0, max: 100, value: Math.round(ex.wanted * 100), unit: ' %', on: (v) => ex.setApart(v / 100) }],
    note: ex.selected ? '' : 'The electronics are simple shapes sized from photos. Drag to turn the robot, scroll to zoom.',
  }) };
  build.facts = ({ facts }) => { const d = $('.more dl', part(facts)).cloneNode(true), o = $('.more .origin', part(facts)).cloneNode(true), box_ = el('div', { className: 'facts' }); box_.append(o, d); return box_; };
  const select = ex.onSelect; ex.onSelect = (id) => { if (!lab.apart) { select(id); return; } box.hidden = true; slide.changed?.(); };
  lab.workshop = (on) => { const was = !!lab.apart; if (on) ex.select(null, false); workshop(on); if (on === was) return; top.classList.toggle('apart', on); box.hidden = true; top.classList.remove('busy'); if (on) setTimeout(() => { if (lab.apart) panel(slide); }, still ? 0 : 700); else panel(null); };
  lab.stage = stage; lab.quiet = () => { lab.workshop(false); lab.leave(); if (lab.intro !== null) lab.finish(); };
  // The opening plays once per visit, and only when the visitor arrives at the lab.
  lab.open = () => { if (still || scrollY > 300 || sessionStorage.getItem('lab') || !document.body.classList.contains('world')) lab.finish(); else lab.play(); };
  lab.finish();
  return lab;
}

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

// Everything is built only when somebody goes there.
const once = (make) => { let p = null, v = null; return (peek) => { if (peek) return v; p ??= make().then((r) => (v = r)); return p; }; };

(async () => {
  try {
    if (!$('#hero3d')) return;
    initRenderer();
    const cad = await loadCad('assets/models/robot.glb'), small = matchMedia('(max-width: 760px)').matches;
    const getLab = once(async () => { await hero(cad); return window.lab; });
    const getField = once(async () => { const { facility } = await import('./world/index.js'); window.field = await facility($('#world3d'), cad, { small, names: NAMES, onArrive: (id, pose) => window.universe.arrive(id, pose), onTell: (t) => driveHud.tell(t) }); driveHud.start(window.field, build.pad); return window.field; });
    const go = (window.universe = new Universe({ lab: getLab, field: getField, isWorld: () => document.body.classList.contains('world') }));
    if (go.isWorld()) { const id = go.place(); if (id === null) { go.at = 'lab'; await getLab(); window.lab.finish(); } else await go.route(); } else await getLab();
    requestAnimationFrame(() => document.body.classList.add('ready'));
    for (const [id, run] of [['#explorer3d', explorer], ['#avoid3d', avoid], ['#follow3d', follow]]) near($(id), () => guard(run, $(id))(cad));
    if (go.isWorld() && !getLab(true)) return; if (go.isWorld() && !navigator.connection?.saveData) setTimeout(getField, 2500);      // ready before the visitor asks for it
  } catch (err) { console.error(err); document.body.classList.add('flat'); }
})();
