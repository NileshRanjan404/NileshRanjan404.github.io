// The 3D part of the page. Loaded after the page itself, and each scene is built only when it comes near the screen.
import * as THREE from 'three';
import { initRenderer, still, warm } from './lib/stage.js';
import { onProgress } from './lib/progress.js';
import { loadCad } from './models/rover.js';
import { Explorer } from './scenes/explorer.js';
import { AvoidScene } from './scenes/avoid.js';
import { FollowScene } from './scenes/follow.js';
import { Spots } from './lib/spots.js';
import { laboratory, BOOT, PLACES } from './scenes/laboratory.js';
import { explain, scores } from './sim/explain.js';
import { Universe, ORDER, NAMES, panel, build } from './universe.js';
import { hud as driveHud } from './hud.js';
import { Walk, ROBOT } from './scenes/walk.js';
import { Inspect, SPECS, joined } from './scenes/inspect.js';
import { cursor } from './lib/cursor.js';
import { sound } from './lib/sound.js';
import { Show } from './show.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const part = (id) => $(`#parts [data-part="${id}"]`);
const name = (id) => $('.pick b', part(id)).textContent;
const near = (el, run) => { const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); run(); } }, { rootMargin: '500px 0px' }); io.observe(el); };
const tools = (host, stage, more = {}) => $$('[data-do]', host).forEach((b) => b.addEventListener('click', () => ({ in: () => stage.zoom(0.8), out: () => stage.zoom(1.25), home: () => stage.goHome(), ...more })[b.dataset.do]()));

const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; document.body.append(tip);
const hint = (id, e) => { tip.hidden = !id || !e; tip.classList.toggle('aim', !!e); if (id && e) { tip.textContent = name(id); tip.style.left = `${e.clientX}px`; tip.style.top = `${e.clientY}px`; } };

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
  const { stage } = ex; ex.asleep = true;
  stage.controls.maxPolarAngle = 1.55; stage.camera.far = 90;
  // The robot stands right of the text (under it on narrow screens). Elsewhere the picture makes room for the panel.
  const layout = (w, h) => {
    const side = w > 760, tall = side && w / h < 1.25; if (lab?.awake || lab?.apart) return [w > 900 ? 186 : 0, w > 900 ? 0 : h * 0.15]; if (lab?.place) return [side ? w * 0.1 : 0, side ? 0 : h * 0.12]; if (lab?.walk?.active) return [0, 0];
    return [side && !tall ? -w * 0.2 : 0, side ? (tall ? -h * 0.2 : -h * 0.05) : -h * 0.14];
  };
  stage.onResize = (w, h) => {
    const side = w > 760, tall = side && w / h < 1.25, c = stage.camera; c.fov = side ? 31 + (lab?.wide ?? 0) : 40 + (lab?.wide ?? 0) * 0.8;
    c.setViewOffset(w, h, ...(lab?.pan ?? layout(w, h)), w, h);
    if (side) stage.home.from.set(-1.9, 1.75, 8.1).multiplyScalar(tall ? 1.3 : Math.max(1, 1.5 / (w / h)));
    else stage.home.from.set(-2.6, 1.9, 7.6).multiplyScalar(1.05 * Math.max(1, 0.5 / (w / h)));
    if (!stage.touched && !stage.tween && lab && !lab.place && lab.intro === null) stage.camera.position.copy(stage.home.from);
  };
  stage.resize();

  const texts = {
    'real-robot': ['The real robot', 'Photos and films', 'The robot I built, beside recordings of my simulations.', '#/real-robot', 'Go there'],
    arena: ['Test arena', 'Browser simulation', 'A dark room lit only by the robot’s LiDAR. Get in its way, lead it with a ball, or drive it yourself.', '#/arena', 'Go there'],
    control: ['Control room', 'About me', 'Who I am, what I study, how to reach me, and a map of this place.', '#/control', 'Go up'],
  };
  const project = (id) => {
    const c = $(`#projects a[href="#${id}"]`).closest('.card');
    return [$('h3', c).textContent, $('.kind', c).textContent, $('p:not(.kind):not(.tools):not(.go)', c)?.textContent ?? '', `#/${id}`, 'Go there', `#${id}`, 'Case study'];
  };
  const info = Object.fromEntries(Object.keys(PLACES).map((id) => [id, texts[id] ?? project(id)]));
  const anchors = Object.fromEntries(Object.entries(PLACES).map(([id, p]) => {
    const o = new THREE.Object3D(); o.position.copy(p.at); o.updateMatrixWorld(); return [id, o];
  }));
  const marks = new Spots($('#places'), stage, Object.keys(PLACES).map((id) => ({ id, name: info[id][0], label: true })), {
    anchor: (id) => anchors[id], focusable: true, onPick: (id) => { const o = lab.things.items.find((q) => q.id === id); walk.by = 'touch'; walk.focus(o); approach(o); prompt.focus({ preventScroll: true }); },
  });

  let walk = null; const prompt = $('#prompt');
  lab = await laboratory(ex, 'assets/lab/', HALL, {
    small,
    onIntro: (k) => {
      title3d.style.setProperty('--lit', `${k * 112 - 6}%`); top.classList.toggle('opening', k < 1);
    },
    onPlace: (id) => {
      top.classList.toggle('away', !!id); marks.mark(id, new Set());
      if (!id) { box.hidden = !ex.selected; return; } walk?.focus(null);
      const [title, sub, text, href, label, href2, label2] = info[id];
      card(title, sub, text, [[label, href, 'main'], ...(href2 ? [[label2, href2]] : []), ['Next stop', () => { const all = Object.keys(PLACES); lab.go(all[(all.indexOf(id) + 1) % all.length]); }], ['Back', () => lab.leave()]]);
    },
  });

  const inspect = (lab.inspector = new Inspect(ex, host, name, (id) => ex.select(ex.selected === id ? null : id)));
  lab.pan = layout(host.clientWidth, host.clientHeight); lab.panTo = layout; lab.wide = 0;
  // ---- the objects: what you point at or stand in front of says what it does, and E or a click does it
  const say = { key: $('kbd', prompt), verb: $('b', prompt), line: $('span', prompt) }, fingers = matchMedia('(pointer: coarse)').matches, v3 = new THREE.Vector3(); let shown = null;
  const free = () => lab.free !== false && !lab.apart && !lab.awake && lab.intro === null && document.body.classList.contains('world') && !stage.paused;
  const approach = (o) => {                                 // stand in front of it
    const p = PLACES[o.id], first = !walk.active; walk.lend(); if (first) top.classList.add('away'); const c = stage.camera.position, look = p ? p.look : o.centre, d = c.clone().sub(look).setY(0); if (d.lengthSq() < 1) d.set(0, 0, 1);
    const from = p ? p.from.clone() : look.clone().add(d.normalize().multiplyScalar(5.5)).setY(2.6); if (host.clientWidth < 700 && p) from.sub(look).multiplyScalar(1.25).add(look); stage.touched = true; stage.look(from, look, 1.2);
  };
  const note = (o) => { const [title, text, origin] = o.t.note; approach(o); card(title, origin, text, [['Got it', () => { box.hidden = true; top.classList.remove('noted'); }, 'main'], ...(o.id === 'console' ? [['How the robot decides', '#architecture']] : [])]); top.classList.add('noted'); };
  const use = (o) => { if (!free()) return; walk.focus(null); sound.play('use'); if (o === ROBOT) location.hash = '#/robot'; else if (o.t.to) { lab.via = o.t.to; location.hash = `#/${o.t.to}`; } else note(o); };
  walk = lab.walk = new Walk(ex, lab.things, {
    free, use, approach, sight: lab.sight, start: () => { top.classList.add('away'); box.hidden = true; top.classList.remove('noted'); if (lab.place) { lab.place = null; marks.mark(null, new Set()); lab.calm(); } },
    prompt: (o) => { shown = o; prompt.hidden = !o; if (!o) return; say.key.textContent = fingers ? 'Tap' : 'E'; say.verb.textContent = o.t.verb; say.line.textContent = o.t.line; },
  });
  // Pointed at from the row of places at the top: the thing itself lights up, and its marker shows its name.
  lab.point = (id) => { const o = id && free() ? lab.things.items.find((q) => q.id === id) : null; ex.lit = !!id && free() && (id === 'robot' || id === 'robot/apart'); lab.things.focus(o); for (const m of marks.items) m.b.classList.toggle('pointed', m.id === id); stage.dirty = true; };
  const quit = walk.stop.bind(walk); walk.stop = () => { quit(); walk.focus(null); top.classList.remove('away', 'noted'); };
  prompt.addEventListener('click', () => { if (shown) use(shown); });
  const hold = () => { if (!shown) return; if (!free() || stage.host.clientWidth === 0) { prompt.hidden = true; return; } prompt.hidden = false; const w = host.clientWidth, h = host.clientHeight; v3.copy(shown.top).project(stage.camera); const pw = prompt.offsetWidth, ph = prompt.offsetHeight, near = v3.z < 1; const x = near ? Math.max(14, Math.min(w - pw - 14, ((v3.x + 1) / 2) * w - pw / 2)) : (w - pw) / 2, up = ((1 - v3.y) / 2) * h - ph - 14, y = near && up > 130 && shown.id !== 'arena' ? Math.min(h - ph - (fingers ? 96 : 74), up) : h * (h > w ? 0.68 : 0.7); prompt.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };

  // The idle motion fades out when nobody has touched the page for a while, so the 3D stops using power.
  const parts = stage.update, start = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let energy = 1, quiet = 0, turn = 0;
  for (const e of ['pointermove', 'pointerdown', 'scroll', 'keydown']) addEventListener(e, () => { quiet = 0; stage.dirty = true; }, { passive: true });
  stage.update = (dt) => {
    const a = parts(dt), b = lab.update(dt); if (!still && Math.abs(wish - steer) > 0.02) { steer += (wish - steer) * (1 - Math.exp(-dt * 5)); turned = true; } const pace = lab.drive(); if (pace || turned) { turned = false; rolled += pace * dt; ex.rover.pose(steer, rolled); stage.dirty = true; } if (lab.awake || pace) sound.drive(pace / 6);
    walk.update(dt) && (stage.dirty = true); const wide = walk.active && walk.close ? 17 : host.clientWidth < 700 && lab.apart ? (ex.selected ? 0 : 26) : host.clientWidth < 700 && lab.awake ? 9 : 0; if (Math.abs(wide - lab.wide) > 0.05) { lab.wide += (wide - lab.wide) * (still ? 1 : 1 - Math.exp(-dt * 4)); stage.onResize(host.clientWidth, host.clientHeight); stage.camera.updateProjectionMatrix(); stage.dirty = true; } if (inspect.update(dt)) stage.dirty = true; if (lab.awake) check();
    if (!still) {
      quiet += dt; energy = Math.max(0, Math.min(1, energy + (quiet > 45 ? -dt : dt) / 2));
      stage.animate = energy > 0 || lab.intro !== null;
      if (!stage.touched && !ex.selected && !stage.tween && !lab.place && !lab.apart && !lab.awake && !walk.active && lab.intro === null) {
        turn += dt * energy;
        stage.camera.position.copy(start.copy(stage.home.from).applyAxisAngle(up, Math.sin(turn * 0.16) * 0.2 + scrollY * 0.0005));
        stage.camera.position.y += scrollY * 0.0022;
      }
    }
    // The turning beam points out what there is to find: a marker flares up as it passes.
    for (const m of marks.items) { m.b.classList.toggle('seen', lab.seen.has(m.id)); const p = PLACES[m.id].at, gone = (((lab.now.phase - Math.atan2(p.z, p.x)) % 6.2832) + 6.2832) % 6.2832; m.b.style.setProperty('--ping', still ? 0.5 : Math.exp(-gone * 1.4).toFixed(2)); }
    return a || b;
  };
  const after = stage.after;
  // Markers behind the text would be unreadable, so they wait until the view turns.
  const words = $('.intro');
  stage.after = () => {
    after?.(); marks.place(); hold(); inspect.place();
    if (lab.place || walk.active) return;
    const w = host.clientWidth, edge = w > 760 ? words.offsetLeft + words.offsetWidth - 40 : 0, base = w > 760 ? 0 : words.offsetHeight + 10;
    for (const { b } of marks.items) { const [, x, y] = b.style.transform.match(/\(([-\d.]+)px, ?([-\d.]+)px/) ?? [0, 0, 0]; if (+x < edge || +y < base) b.style.visibility = 'hidden'; }
  };

  // The robot notices you: its front wheels turn towards the pointer.
  let steer = 0, wish = 0, rolled = 0, turned = false; host.addEventListener('pointermove', (e) => { if (lab.booting) return; const b = host.getBoundingClientRect(); wish = Math.max(-11, Math.min(11, -(((e.clientX - b.left) / b.width) * 2 - 1 - 0.3) * 13)); });
  const fresh = () => { box.hidden = true; ex.select(null, false); walk.stop(); lab.leave(); stage.touched = false; turn = 0; };
  tools($('.hero-tools'), stage, { home: () => { fresh(); stage.goHome(); } });
  $('#walk').addEventListener('click', () => { walk.step(); walk.go(new THREE.Vector3(-3.2, 0, -5.2)); stage.canvas.focus({ preventScroll: true }); });
  $('#tour').addEventListener('click', () => { walk.stop(); lab.go(Object.keys(PLACES)[0]); });
  $('#skip-intro').addEventListener('click', () => lab.finish());
  $('#replay').addEventListener('click', () => { if (lab.apart) location.hash = '#/lab'; fresh(); lab.play(); });
  host.classList.add('live');
  stage.canvas.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (lab.intro !== null) lab.finish(); else if (walk.active) { fresh(); stage.goHome(); } else lab.leave(); } });
  await warm(stage); stage.resize(); top.classList.add('has-lab');
  window.hero = ex; window.lab = lab;
  // ---- the robot, awake and in pieces: the panel, the names around it and the steps between
  const workshop = lab.workshop, wake = lab.wake;
  const link = { href: '#ball-following-robot', code: 'https://github.com/NileshRanjan404/obstacle-avoidance-target-following' };
  const place_ = () => (lab.apart ? slide : awake), step = (d) => { const o = ex.rover.order; ex.select(o[(o.indexOf(ex.selected) + d + o.length) % o.length]); };
  const chosen = () => (ex.selected ? [{ stepper: ex.selected, on: step, at: `${ex.rover.order.indexOf(ex.selected) + 1} of ${ex.rover.order.length}` }, { buttons: [[ex.alone ? 'Show the rest again' : 'Show it alone', () => { ex.solo(!ex.alone); place_().changed(); }, 'main'], ['Close', () => ex.select(null)]] }, { facts: ex.selected }] : []);
  ex.best = { motor: [1, 0.35, 0.3], driver: [-1, 0.4, 0.45], steering: [1, 0.55, 0.5], battery: [0.35, 0.4, 1] };       // sides from which nothing is in the way
  ex.near = (id) => joined(id).map(([o]) => o);
  // The start-up lives in laboratory.js. Here: the words for each step, the glow of the part that reports, and the steering test.
  const check = () => { if (!lab.booting) return; const t = lab.woke - BOOT[7].at; if (t > 0) wish = 11 * Math.sin(Math.min(1, t / 2.1) * Math.PI * 2); else wish = 0; };
  ex.pulse = (id) => { if (!lab.booting) return 0; const s = BOOT.find((q) => q.id === id), t = s ? lab.woke - s.at : -1; return t > 0 && t < 0.7 ? 1.7 * (1 - t / 0.7) : 0; };
  inspect.only = () => (lab.booting ? BOOT[lab.step]?.id ?? 'none' : null); lab.onStep = () => { inspect.write(); if (!lab.booting && lab.awake) awake.changed?.(); };
  const awake = { id: 'robot', get title() { return lab.booting ? 'My robot, waking up' : 'My robot, awake'; }, ui: () => ({
    ...link, kind: 'Real CAD, with stand-ins for the electronics', hint: lab.booting ? 'Power first, then the computers, the sensors and the wheels.' : { parts: 'Pick any part to see what it is for.', signals: 'Follow the light: this is who talks to whom.', senses: 'Dots: what the LiDAR reaches. Blue wedge: what the camera sees.' }[inspect.view],
    text: 'The plates, wheels and red steering parts are from my Fusion 360 files. The electronics and the tyre tread are modelled from photos.', note: 'The start-up is staged for this page. The lines show which parts are connected, not where the cables run.',
    rows: lab.booting ? [{ say: () => BOOT[lab.step]?.say ?? 'Everything is off.' }, { buttons: [['Skip the start-up', () => lab.ready(), 'main']] }] : [{ switch: 'What to show', value: inspect.view, options: [['parts', 'Parts'], ['signals', 'Signals'], ['senses', 'Senses']], on: (v) => { inspect.look(v); ex.select(null, false); lab.senses(v === 'senses'); if (v === 'senses') stage.look(new THREE.Vector3(-7.6, 5.2, 8.6).multiplyScalar(host.clientWidth < 700 ? 1.3 : 1), new THREE.Vector3(-1, 0.4, 1.2), 1.4); else lab.closer(); awake.changed(); } },
      ...(ex.selected ? chosen() : [{ say: () => 'Ready. Every part has reported.' }]),
      { buttons: [['Take it apart', () => { location.hash = '#/robot/apart'; }, 'main'], ...(still ? [] : [['Start it again', () => { lab.wake(false, true); lab.wake(true); }]]), ['Watch it think', () => { location.hash = '#/show'; }], ['Drive it', () => { location.hash = '#/drive'; }], ...(still ? [] : [['Race its planner', () => { location.hash = '#/drive/race'; }]]), ['Let it sleep', () => { location.hash = '#/lab'; }]] }],
  }) };
  const slide = { id: 'robot', title: 'My robot, in pieces', ui: () => ({
    ...link, kind: 'Real CAD, with stand-ins for the electronics', hint: 'The dashed lines show the way each part comes off.',
    text: 'Every plate, wheel, clamp and red steering part is from my Fusion 360 files. The electronics and the tyre tread are modelled from photos.', note: 'Drag to turn the robot, scroll to zoom.',
    rows: [...chosen(), ...(ex.selected ? [] : [{ say: () => { const k = ex.apart, o = ex.rover.order, n = Math.min(9, Math.floor((k - 0.02) / 0.075)); return k < 0.02 ? 'All ten parts in place.' : k > 0.99 ? 'Ten parts, taken off from the top down.' : `${n + 1} of 10: ${name(o[Math.max(0, n)])}`; } }]),
      { range: 'Pull apart', min: 0, max: 100, value: Math.round(ex.wanted * 100), unit: ' %', live: () => Math.round(ex.apart * 100), on: (q) => ex.setApart(q / 100) },
      { switch: 'Look from', value: lab.angle ?? 'corner', options: [['corner', 'Corner'], ['front', 'Front'], ['side', 'Side'], ['above', 'Above']], on: (q) => { ex.select(null, false); lab.see(q); slide.changed(); } },
      { buttons: [[ex.wanted > 0.5 ? 'Put it together' : 'Take it apart', () => { const on = ex.wanted < 0.5; ex.select(null, false); ex.setApart(on ? 1 : 0, 4.6); lab.cut = 1.5; lab.want.dots = 0.9; slide.changed(); }, 'main'], ['Wake it up', () => { location.hash = '#/robot'; }]] }],
  }) };
  build.facts = ({ facts }) => { const d = $('.more dl', part(facts)).cloneNode(true), o = $('.more .origin', part(facts)).cloneNode(true), box_ = el('div', { className: 'facts' }), nums = el('dl', { className: 'specs' }), ties = el('div', { className: 'ties' });
    for (const [k, v] of SPECS[facts] ?? []) { const r = el('div'); r.append(el('dt', { textContent: k }), el('dd', { textContent: v })); nums.append(r); }
    for (const [id, how] of joined(facts)) { const b = el('button', { type: 'button', title: `Go to: ${name(id)}` }); b.append(el('b', { textContent: name(id) }), ` ${how}`); b.addEventListener('click', () => ex.select(id)); b.addEventListener('pointerenter', () => ex.hover(id)); b.addEventListener('pointerleave', () => ex.hover(null)); ties.append(b); }
    box_.append(o, nums, el('h3', { textContent: 'Joined to' }), ties, d); return box_; };
  build.stepper = ({ stepper, on, at }) => { const b = (d, label, t) => { const x = el('button', { type: 'button', textContent: t }); x.setAttribute('aria-label', label); x.addEventListener('click', () => on(d)); return x; }, w = el('div', { className: 'stepper' }), m = el('p'); m.append(el('b', { textContent: name(stepper) }), el('span', { textContent: at })); w.append(b(-1, 'Previous part', '‹'), m, b(1, 'Next part', '›')); return w; };
  const select = ex.onSelect; ex.onSelect = (id) => { if (!lab.apart && !lab.awake) { select(id); return; } box.hidden = true; if (id) sound.play('part'); (lab.booting && id) && lab.ready(); (lab.apart ? slide : awake).changed?.(); };
  const face = (mode) => { inspect.set(mode); top.classList.toggle('inspecting', !!mode); box.hidden = true; top.classList.remove('busy'); walk.stop(); const p = mode === 'apart' ? slide : awake; if (mode) setTimeout(() => { if (inspect.mode === mode) panel(p); }, still ? 0 : 500); else panel(null); };
  lab.wake = (on, quiet) => { const was = !!lab.awake; if (on === was) return; if (on) ex.select(null, false); wake(on, quiet); if (!quiet) face(on ? 'awake' : null); else inspect.set(null); };
  lab.workshop = (on) => { const was = !!lab.apart; if (on === was) return; if (on) ex.select(null, false); workshop(on); ex.asleep = !on; face(on ? 'apart' : null); };
  // Which of the two, by address: #/robot wakes it, #/robot/apart takes it to pieces.
  ex.whole = () => { if (lab.apart) lab.fit(); else if (lab.awake) lab.closer(); else stage.goHome(); };
  lab.inspect = (more) => { if (more === 'apart') lab.workshop(true); else lab.wake(true); };
  lab.stage = stage; lab.quiet = () => { lab.workshop(false); lab.wake(false); walk.stop(); lab.leave(); if (lab.intro !== null) lab.finish(); };
  // The scan plays each time the page is opened at the lab, not when the visitor drives back to it.
  lab.open = () => { if (still || scrollY > 300 || !document.body.classList.contains('world')) lab.finish(); else lab.play(); };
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

// The small line at the top: where you are, the short way to everywhere, and the sound switch.
{
  const where = $('#where'), index = $('#index'), open = (v) => { index.hidden = !v; where.setAttribute('aria-expanded', v); };
  where?.addEventListener('click', () => { open(index.hidden); if (!index.hidden) $('[aria-current]', index)?.focus({ preventScroll: true }); }); index?.addEventListener('click', (e) => { if (e.target.closest('a')) open(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !index.hidden) { open(false); where.focus(); e.stopPropagation(); } }, true); addEventListener('pointerdown', (e) => { if (!index.hidden && !e.target.closest('#index, #where')) open(false); });
  // The row of places. Pointing at one also shows where it stands: in the lab the thing itself lights up.
  for (const a of $$('#rail a')) { const id = a.hash.slice(2), on = () => { window.universe?.rail(a); window.universe?.hint(id); }, off = () => { window.universe?.rail(); window.universe?.hint(null); }; a.addEventListener('pointerenter', on); a.addEventListener('focus', on); a.addEventListener('pointerleave', off); a.addEventListener('blur', off); }
  const b = $('#sound'), paint = () => { $('span', b).textContent = sound.on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', sound.on); }; b?.addEventListener('click', () => { sound.set(!sound.on); paint(); if (sound.on) sound.play('yes'); });
  // Browsers allow sound only after a click, so a visitor who had it on gets it back with their first one.
  let kept = ''; try { kept = localStorage.getItem('sound'); } catch { /* private window */ } if (kept) addEventListener('pointerdown', (e) => { if (!sound.on && !e.target.closest('#sound')) { sound.set(true); paint(); } }, { once: true });
}

// Everything is built only when somebody goes there.
const once = (make) => { let p = null, v = null; return (peek) => { if (peek) return v; p ??= make().then((r) => (v = r)); return p; }; };

(async () => {
  try {
    if (!$('#hero3d')) return;
    initRenderer(); cursor.start();
    const line = $('#hero-load'), mb = (n) => (n / 1048576).toFixed(1);
    onProgress((n, all) => { if (document.body.classList.contains('ready')) return; line.style.setProperty('--got', n / all); line.lastChild.textContent = n >= all ? 'Switching on the lights' : `Loading the lab: ${mb(n)} of ${mb(all)} MB`; });
    const cad = await loadCad('assets/models/robot.glb'), small = matchMedia('(max-width: 760px)').matches;
    const getLab = once(async () => { await hero(cad); return window.lab; });
    const getField = once(async () => { const { facility } = await import('./world/index.js'); window.field = await facility($('#world3d'), cad, { small, names: NAMES, onArrive: (id, pose) => window.universe.arrive(id, pose), onTell: (t) => driveHud.tell(t), onRace: (e) => driveHud.onRace?.(e) }); driveHud.start(window.field, build.pad); return window.field; });
    const go = (window.universe = new Universe({ lab: getLab, field: getField, isWorld: () => document.body.classList.contains('world') }));
    const film = new Show(go, getLab, getField); go.film = () => film.run();
    if (go.isWorld()) { const id = go.place(); if (id === null || location.hash === '#/show') { go.at = 'lab'; await getLab(); window.lab.finish(); } else await go.route(); } else await getLab();
    requestAnimationFrame(() => document.body.classList.add('ready')); if (location.hash === '#/show') film.run();
    for (const [id, run] of [['#explorer3d', explorer], ['#avoid3d', avoid], ['#follow3d', follow]]) near($(id), () => guard(run, $(id))(cad));
    if (go.isWorld() && !getLab(true)) return; if (go.isWorld() && !navigator.connection?.saveData) setTimeout(getField, 2500);      // ready before the visitor asks for it
  } catch (err) { console.error(err); document.body.classList.add('flat'); }
})();
