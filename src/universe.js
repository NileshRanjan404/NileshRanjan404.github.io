// Ties the facility together: one address per place, the panel with a place's controls, and the way between places.
import { still } from './lib/stage.js';
import { TITLES } from './places.js';
import { icon } from './icons.js';
import { sound } from './lib/sound.js';

const $ = (s, r = document) => r.querySelector(s), el = (tag, set = {}, ...kids) => { const e = Object.assign(document.createElement(tag), set); e.append(...kids); return e; };
export const LAB = ['lab', 'robot'];
export const ORDER = ['lab', 'robot', 'drive', 'world', 'arena', 'terrarover', 'rover-arm', 'control', 'object-seeking-robot', 'space-invaders', 'real-robot', 'eureka-lite'];
export const NAMES = { lab: 'The lab', arena: 'Test arena', terrarover: 'TerraROVER', 'rover-arm': 'Arm control', control: 'Control room', 'object-seeking-robot': 'Object search', 'space-invaders': 'Arcade', 'real-robot': 'The real robot', 'eureka-lite': 'Eureka-lite' };

// ---- the panel
const touch = matchMedia('(pointer: coarse)').matches; let current = null, ticks = [], about = false, shut = false;
const pad = (press, keys) => {
  const names = { up: ['Forward', 'M12 5l7 8H5z'], down: ['Back', 'M12 19l7-8H5z'], left: ['Left', 'M5 12l8-7v14z'], right: ['Right', 'M19 12l-8-7v14z'], fire: ['Fire', 'M12 4a8 8 0 100 16 8 8 0 000-16z'] };
  return el('div', { className: `pad ${keys.length === 3 ? 'line' : ''}` }, ...keys.map((k) => {
    const b = el('button', { type: 'button', className: `k-${k}`, innerHTML: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${names[k][1]}"/></svg>` }); b.setAttribute('aria-label', names[k][0]);
    const on = (v) => (e) => { e.preventDefault(); if (v) b.setPointerCapture?.(e.pointerId); press(k, v); }; b.addEventListener('pointerdown', on(true)); for (const n of ['pointerup', 'pointercancel']) b.addEventListener(n, on(false)); b.addEventListener('contextmenu', (e) => e.preventDefault());
    b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); press(k, true); } }); b.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.stopPropagation(); press(k, false); } }); return b;
  }));
};
export const build = {
  buttons: ({ buttons }) => el('div', { className: 'btns' }, ...buttons.map(([label, on, cls = '', off]) => { const b = el('button', { type: 'button', textContent: label, className: cls, disabled: !!off }); b.addEventListener('click', on); return b; })),
  links: ({ links }) => el('div', { className: 'btns stack' }, ...links.map(([label, href, cls = '']) => el('a', { className: `button ${cls}`, textContent: label, href }))),
  switch: (r) => { const g = el('div', { className: `switch ${['', '', 'two', 'three', 'four'][r.options.length]}` }, ...r.options.map(([v, label]) => { const b = el('button', { type: 'button', textContent: label }); b.setAttribute('aria-pressed', v === r.value); b.addEventListener('click', () => r.on(v)); return b; })); g.setAttribute('role', 'group'); g.setAttribute('aria-label', r.switch); return g; },
  choices: (r) => { const g = el('div', { className: 'choices' }, ...r.choices.map((v) => { const b = el('button', { type: 'button', textContent: v }); b.setAttribute('aria-pressed', v === r.value); b.addEventListener('click', () => r.on(v)); return b; })); g.setAttribute('role', 'group'); g.setAttribute('aria-label', r.label ?? 'Object to find'); return g; },
  range: (r) => { const show = r.show ?? ((v) => `${v}${r.unit}`), out = el('output', { textContent: show(r.value) }), i = el('input', { type: 'range', min: r.min, max: r.max, value: r.value }); i.addEventListener('input', () => { out.textContent = show(+i.value); r.on(+i.value); }); if (r.live) ticks.push(() => { if (document.activeElement !== i || !i.matches(':active')) { i.value = r.live(); out.textContent = show(+i.value); } }); return el('label', { className: 'dial' }, el('span', { textContent: r.range }), out, i); },
  figure: (r) => el('figure', { className: 'cam' }, r.figure, el('figcaption', { textContent: r.caption })),
  pad: (r) => pad(r.pad, r.keys ?? ['up', 'left', 'down', 'right']),
  bars: (r) => {
    const g = el('div', { className: 'scores' }), p = el('p', { className: 'say' }); g.setAttribute('aria-hidden', 'true'); let said = 0, was = null; let rows = [];
    const walk = (d) => { const i = rows.findIndex((a) => a.n === r.pickAt); r.pick(rows[(i < 0 ? rows.findIndex((a) => a.best) : i + d + rows.length) % rows.length]?.n ?? 0); }, b = (d, t, l) => { const x = el('button', { type: 'button', textContent: t }); x.setAttribute('aria-label', l); x.addEventListener('click', () => walk(d)); return x; }; g.addEventListener('click', (e) => { const i = [...g.children].indexOf(e.target.closest('i')); if (i >= 0) r.pick(rows[i].n); });
    const at = el('p'), steps = el('div', { className: 'stepper' }, b(-1, '‹', 'Curve to the left'), at, b(1, '›', 'Curve to the right'));
    ticks.push(() => { const v = (rows = r.bars()), i = v.findIndex((a) => a.on), t = i < 0 ? 'Look at one curve' : `Curve ${i + 1} of 18`; if (at.textContent !== t) at.textContent = t; if (was !== i) { was = i; said = 0; } while (g.children.length < v.length) g.append(el('i')); v.forEach((a, i) => { const b = g.children[i]; b.className = `${a.best ? 'best' : a.v == null ? 'no' : ''} ${a.on ? 'on' : ''}`; b.style.setProperty('--v', a.v == null ? 0.06 : 0.12 + a.v * 0.88); }); if (performance.now() - said > 900) { said = performance.now(); p.textContent = r.say(); } });
    return el('div', {}, g, el('p', { className: 'cap', textContent: 'The 18 curves it is choosing from, left to right. Taller is better, red would hit something. Click one to look at it.' }), steps, p);
  },
  say: (r) => { const p = el('p', { className: 'say' }); p.setAttribute('aria-live', 'polite'); let was; ticks.push(() => { const t = r.say(); if (t !== was) p.textContent = was = t; }); return p; },
  more: (r) => { const d = el('details', { className: 'more-about', open: !!r.open }, el('summary', { textContent: r.more }), ...r.rows.map((q) => build[kind(q)](q))); d.addEventListener('toggle', () => r.on(d.open)); return d; },
  pipe: (r) => { const o = el('ol', { className: 'pipe' }); ticks.push(() => { const v = r.pipe(); while (o.children.length < v.length) o.append(el('li')); v.forEach(([t, on], i) => { const l = o.children[i]; if (l.textContent !== t) l.textContent = t; l.classList.toggle('on', on); }); }); return o; },
  code: (r) => { const c = el('code', { className: 'block' }); ticks.push(() => { const t = r.code(); if (c.textContent !== t) c.textContent = t; }); return c; },
  list: (r) => el('div', {}, el('h3', { textContent: r.title }), el('ul', {}, ...r.list.map((t) => el('li', { textContent: t })))),
};
const kind = (row) => ['more', 'facts', 'stepper', 'switch', 'choices', 'range', 'figure', 'pad', 'bars', 'buttons', 'links', 'list', 'code', 'pipe', 'say'].find((k) => k in row);
// Each place has a page of its own under /see/, with its own title and preview picture, that opens the place.
export const address = (id) => `https://nileshranjan404.github.io/see/${location.hash === '#/robot/apart' ? 'robot-apart' : id}/`;
const share = (id) => {
  const b = el('button', { type: 'button', className: 'share', textContent: 'Share' }); b.setAttribute('aria-live', 'polite');
  b.addEventListener('click', async () => { const url = address(id); try { if (touch && navigator.share) await navigator.share({ url, title: document.title }); else { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; setTimeout(() => { b.textContent = 'Share'; }, 2200); } } catch (e) { if (e.name !== 'AbortError') prompt_(b, url); } }); return b;
};
const prompt_ = (b, url) => { const i = el('input', { value: url, readOnly: true }); i.setAttribute('aria-label', 'Link to this place'); b.replaceWith(i); i.select(); };
export function panel(place) {
  const box = $('#world-panel'), was = document.activeElement, label = box.contains(was) ? was.textContent : null, top = current === place ? box.scrollTop : 0; current = place; ticks = [];
  if (!place) { box.hidden = true; return; }
  const ui = place.ui(), read = el('dl', { className: 'read' }); place.changed = () => { if (current === place) panel(place); };
  const stops = ORDER.filter((id) => id !== 'world'), next = stops[(stops.indexOf(place.id) + 1) % stops.length];
  const more = el('details', { className: 'more-about', open: about }, el('summary', { textContent: ui.read ? 'Readings and how it works' : 'How it works' }), ...(ui.read ? [read] : []), ...[ui.text, ui.note].filter(Boolean).map((t) => el('p', { className: 'fine', textContent: t }))); more.addEventListener('toggle', () => { about = more.open; });
  const fold = el('button', { type: 'button', className: 'fold', innerHTML: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>' }), folded = () => { box.classList.toggle('folded', shut); fold.setAttribute('aria-expanded', !shut); fold.setAttribute('aria-label', shut ? 'Show the controls' : 'Hide the controls'); }; fold.addEventListener('click', () => { shut = !shut; folded(); });
  box.replaceChildren(fold, el('p', { className: 'where', textContent: ui.kind }), el('h2', { textContent: place.title }), el('p', { className: 'hint', textContent: touch ? (ui.hint ?? ui.text).replace(/\bclick\b/g, 'tap').replace(/\bClick\b/g, 'Tap') : ui.hint ?? ui.text }), ...ui.rows.filter(Boolean).map((r) => build[kind(r)](r)), ...(ui.hint && (ui.text || ui.note) ? [more] : ui.note ? [el('p', { className: 'fine', textContent: ui.note })] : []),
    el('p', { className: 'go' }, ...(ui.href ? [el('a', { href: ui.href, textContent: 'Case study' })] : []), ...(ui.code ? [el('a', { href: ui.code, textContent: 'Code on GitHub' })] : []), ...(place.id === 'robot' ? [] : [el('a', { href: '#/drive', textContent: 'Drive on', className: 'on' }), el('a', { href: '#/world', textContent: 'See it from above' })]), share(place.id), el('a', { href: '#/lab', textContent: 'Back to the lab' }), ...(place.id === 'robot' ? [] : [el('a', { href: `#/${next}`, textContent: 'Next place', className: 'next' })]))); folded();
  if (ui.read) ticks.push(() => { const rows = ui.read(); if (read.children.length !== rows.length) read.replaceChildren(...rows.map(() => el('div', {}, el('dt'), el('dd')))); rows.forEach(([k, v], i) => { const [a, b] = read.children[i].children; if (a.textContent !== k) a.textContent = k; if (b.textContent !== v) b.textContent = v; }); });
  box.hidden = false; box.scrollTop = top; ticks.forEach((t) => t()); if (label) [...box.querySelectorAll('button, a, summary')].find((b) => b.textContent === label)?.focus({ preventScroll: true });
}
setInterval(() => { if (current && !$('#world-panel').hidden) ticks.forEach((t) => t()); }, 120);

// ---- travelling
export class Universe {
  constructor({ lab, field, isWorld }) { Object.assign(this, { getLab: lab, getField: field, isWorld, at: null, busy: false }); addEventListener('hashchange', () => this.route()); addEventListener('popstate', () => this.route()); addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) this.back(); }); document.addEventListener('click', (e) => this.leaveWorld(e), true); }
  // Escape steps back once: out of a part or a curve, then out of the place.
  back() { const lab = this.getLab(true), W = window.field?.world; if (this.busy || !this.isWorld() || document.body.classList.contains('roaming')) return; if (this.at === 'robot') { if (window.hero?.selected) window.hero.select(null); else location.hash = '#/lab'; } else if (this.at === 'arena' && W?.curve != null) W.inspect(null); else if (!LAB.includes(this.at) && this.at) location.hash = '#/drive'; void lab; }
  place() { const h = location.hash; if (!h) return 'lab'; if (!h.startsWith('#/')) return null; const [id, more] = h.slice(2).split('/'); this.more = more; return ORDER.includes(id) ? id : id === 'text' ? 'text' : 'lab'; }
  // A link to a section of the text page switches to the text page first.
  leaveWorld(e) { const a = e.target.closest?.('a[href^="#"]'); if (!a || !this.isWorld() || a.hash.startsWith('#/') || a.hash.length < 2) return; const t = document.getElementById(a.hash.slice(1)); if (t?.closest('main')) this.text(); }
  text() { document.body.classList.remove('world', 'roaming'); panel(null); this.show('lab', true); this.getLab(true)?.quiet?.(); }
  mark(id) {
    const at = id === 'robot' && this.more === 'apart' ? '#/robot/apart' : `#/${id}`; document.querySelectorAll('#ways a').forEach((a) => { if (a.hash === (id === 'world' && this.more === 'free' ? '#/world/free' : at)) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); const b = $('#where b'), text = at === '#/robot/apart' ? 'In pieces' : this.title(id); let now = null;
    document.querySelectorAll('#index .places-list a, #rail a').forEach((a) => { if (a.hash === at) { a.setAttribute('aria-current', 'page'); if (a.parentElement.id === 'rail') now = a; } else a.removeAttribute('aria-current'); });
    if (b.textContent !== text) { b.textContent = text; b.classList.remove('new'); void b.offsetWidth; b.classList.add('new'); } $('#where > .ico')?.remove(); $('#where').insertAdjacentHTML('afterbegin', icon(at.endsWith('apart') ? 'apart' : id)); $('#to-lab').hidden = id === 'lab'; this.rail(now, true);
  }
  hint(id) { this.getLab(true)?.point?.(id); this.getField(true)?.chart?.point?.(id); }
  // The lit bar under the row of places. It slides to what is pointed at and comes home to the place you are in.
  rail(a, stay) { if (stay) this.here = a; const to = a ?? this.here, bar = $('#rail em'); if (to && bar) bar.style.transform = `translateX(${to.offsetLeft + 8}px)`; }
  title(id) { return { lab: 'The lab', robot: 'My robot', drive: 'Outside', world: this.more === 'free' ? 'Exploring' : 'Campus' }[id] ?? NAMES[id] ?? id; }
  name(id) { document.title = id === 'lab' ? 'Nilesh Ranjan Bharti | Robotics projects' : `${TITLES[id === 'robot' && this.more === 'apart' ? 'robot-apart' : id] ?? this.title(id)} | Nilesh Ranjan Bharti`; }
  show(which, instant) { const lab = which === 'lab', f = this.getField(true); document.body.classList.toggle('in-field', !lab); if (lab) sound.room('lab'); if (f) f.stage.paused = lab; const l = this.getLab(true); if (l) l.stage.paused = !lab; void instant; }
  wait(on, text = 'Building this place') { document.body.classList.toggle('building', on); if (on) $('#hero-load').lastChild.textContent = text; }
  async route() {
    if (location.hash === '#/show') { this.film?.(); return; } const id = this.place(); if (id === null) return; if (id === 'text') { this.text(); this.at = null; scrollTo(0, 0); return; }
    if (!document.body.classList.contains('world')) { document.body.classList.add('world'); scrollTo(0, 0); }
    if (this.busy) { this.queued = true; return; } if (id === this.at) { if (LAB.includes(id)) { const lab = this.getLab(true); if (id === 'robot') { lab?.inspect(this.more); this.name(id); this.mark(id); } } else this.enter?.(this.more); return; }
    this.busy = true; const from = this.at; this.at = id; if (id !== 'world') this.enter = null; this.mark(id);
    try { if (LAB.includes(id)) await this.toLab(id, from); else await this.toWorld(id, from); } catch (err) { console.error(err); this.wait(false); document.body.classList.remove('world'); }
    this.busy = false; this.name(id); if (this.queued) { this.queued = false; if (this.place() !== this.at) this.route(); }
  }
  async toLab(id, from) {
    const f = this.getField(true), inField = document.body.classList.contains('in-field'); panel(null);
    const back = this.dived && from === this.dived && id === 'lab' ? this.dived : null; this.dived = null;
    const air = inField && f?.fly.on; if (air && !still) { this.roaming(true); await new Promise((ok) => f.fly.home(ok)); }
    if (inField && f && !still) { if (air) this.dived = null; else if (!back) { if (f.world !== f.roam) f.leave(); this.roaming(true); await new Promise((ok) => { this.home = ok; f.roam.travel('lab'); }); this.home = null; if (this.place() !== id && !LAB.includes(this.place())) { this.at = null; this.queued = true; return; } }
      if (!this.getLab(true)) this.wait(true, 'Powering up the lab'); await this.getLab(); this.wait(false);   // the yellow comes when the lab is ready, or the land would show again after it
      const u = f.film.last.uniforms.flood; await new Promise((ok) => { const t0 = performance.now(); const go = () => { const k = Math.min(1, (performance.now() - t0) / 260); u.value = k * k; f.stage.dirty = true; if (k < 1) setTimeout(go, 12); else ok(); }; go(); }); u.value = 0; }
    if (!this.getLab(true)) this.wait(true, 'Powering up the lab'); const lab = await this.getLab(); this.wait(false); if (inField) { if (f?.fly.on) f.fly.home(); f?.world?.stop?.(); this.roaming(false); this.show('lab'); lab.arrive(back); lab.stage.frame(0); } if (id === 'robot') lab.inspect(this.more); else { lab.workshop(false); lab.wake(false); } if (id === 'lab' && from === null) lab.open();
  }
  async toWorld(id, from) {
    const inField = document.body.classList.contains('in-field'), lab = this.getLab(true); panel(null);
    if (inField) { const f = await this.getField(), { fly } = f; if (id === 'world') { if (f.world !== f.roam) f.leave(); this.aloft(f); return; } if (fly.on) { this.roaming(true); if (id === 'drive') fly.land(); else this.arrive(id, fly.dive(id)); return; } if (f.world !== f.roam) f.leave(); this.roaming(true); if (id !== 'drive') f.roam.travel(id); return; }
    document.body.classList.add('leaving'); const via = lab?.via === id && id !== 'arena' ? id : null, out = lab && from !== null && !via, gone = out || via ? new Promise((ok) => lab.exit(via ?? 'arena', ok)) : null; if (lab) lab.via = null; this.dived = via; if (!gone) this.wait(true); const [f] = await Promise.all([this.getField(), gone]).finally(() => document.body.classList.remove('leaving')); this.wait(false); this.show('field');
    if (!still) f.film.last.uniforms.flood.value = 1; if (id === 'world') { f.roam.begin(0, -80); this.aloft(f); } else if (out || id === 'drive') { f.roam.begin(0, -80); this.roaming(true); if (id !== 'drive') f.roam.travel(id); } else { f.settle(...f.map[id]); this.arrive(id, null); } lab?.arrive(); f.stage.dirty = true; f.stage.frame(0);   // drawn before the browser shows the change, so there is never an empty frame
  }
  // Up into the air. The address says which of the two ways of looking: #/world from above, #/world/free all around.
  aloft(f) { this.roaming(true); const mode = () => (this.more === 'free' ? 'free' : 'above'); this.enter = () => { this.name('world'); this.mark('world'); if (f.fly.on && f.fly.mode !== mode()) f.fly.start(mode()); }; f.fly.start(mode()); }
  // The robot has reached a place.
  arrive(id, pose) {
    if (id === 'lab') { this.home?.(); return; } const f = this.getField(true) ?? window.field; if (this.place() !== id) return; f.enter(id, pose); this.roaming(false); sound.room(id === 'terrarover' ? 'yard' : 'hall'); const w = f.worlds[id];
    this.enter = (more) => { if (id === 'arena' && ['avoid', 'ball', 'drive'].includes(more) && more !== w.mode) w.set(more); }; this.enter(this.more); setTimeout(() => { if (this.at === id && f.world === w) panel(w); }, still ? 0 : 1000);
  }
  roaming(on) { document.body.classList.toggle('roaming', on); if (on) { panel(null); if (document.body.classList.contains('in-field')) sound.room('yard'); } }
}
