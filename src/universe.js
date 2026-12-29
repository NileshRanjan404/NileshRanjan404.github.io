// Ties the facility together: one address per place, the panel with a place's controls, and the way between places.
import { still } from './lib/stage.js';

const $ = (s, r = document) => r.querySelector(s), el = (tag, set = {}, ...kids) => { const e = Object.assign(document.createElement(tag), set); e.append(...kids); return e; };
export const LAB = ['lab', 'robot'];
export const ORDER = ['lab', 'robot', 'arena', 'terrarover', 'rover-arm', 'space-invaders', 'object-seeking-robot', 'eureka-lite', 'control'];

// ---- the panel
let current = null, ticks = [];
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
  switch: (r) => { const g = el('div', { className: 'switch three' }, ...r.options.map(([v, label]) => { const b = el('button', { type: 'button', textContent: label }); b.setAttribute('aria-pressed', v === r.value); b.addEventListener('click', () => r.on(v)); return b; })); g.setAttribute('role', 'group'); g.setAttribute('aria-label', r.switch); return g; },
  choices: (r) => { const g = el('div', { className: 'choices' }, ...r.choices.map((v) => { const b = el('button', { type: 'button', textContent: v }); b.setAttribute('aria-pressed', v === r.value); b.addEventListener('click', () => r.on(v)); return b; })); g.setAttribute('role', 'group'); g.setAttribute('aria-label', 'Object to find'); return g; },
  range: (r) => { const show = r.show ?? ((v) => `${v}${r.unit}`), out = el('output', { textContent: show(r.value) }), i = el('input', { type: 'range', min: r.min, max: r.max, value: r.value }); i.addEventListener('input', () => { out.textContent = show(+i.value); r.on(+i.value); }); if (r.live) ticks.push(() => { if (document.activeElement !== i || !i.matches(':active')) { i.value = r.live(); out.textContent = show(+i.value); } }); return el('label', { className: 'dial' }, el('span', { textContent: r.range }), out, i); },
  figure: (r) => el('figure', { className: 'cam' }, r.figure, el('figcaption', { textContent: r.caption })),
  pad: (r) => pad(r.pad, r.keys ?? ['up', 'left', 'down', 'right']),
  bars: (r) => {
    const g = el('div', { className: 'scores' }), p = el('p', { className: 'say' }); g.setAttribute('aria-hidden', 'true'); let said = 0;
    ticks.push(() => { const v = r.bars(); while (g.children.length < v.length) g.append(el('i')); v.forEach((a, i) => { const b = g.children[i]; b.className = a.best ? 'best' : a.v == null ? 'no' : ''; b.style.setProperty('--v', a.v == null ? 0.06 : 0.12 + a.v * 0.88); }); if (performance.now() - said > 900) { said = performance.now(); p.textContent = r.say(); } });
    return el('div', {}, g, el('p', { className: 'cap', textContent: 'The 18 curves it is choosing from, left to right. Taller is better, red would hit something.' }), p);
  },
  say: (r) => { const p = el('p', { className: 'say' }); p.setAttribute('aria-live', 'polite'); let was; ticks.push(() => { const t = r.say(); if (t !== was) p.textContent = was = t; }); return p; },
  code: (r) => { const c = el('code', { className: 'block' }); ticks.push(() => { const t = r.code(); if (c.textContent !== t) c.textContent = t; }); return c; },
  list: (r) => el('div', {}, el('h3', { textContent: r.title }), el('ul', {}, ...r.list.map((t) => el('li', { textContent: t })))),
};
const kind = (row) => ['facts', 'switch', 'choices', 'range', 'figure', 'pad', 'bars', 'buttons', 'links', 'list', 'code', 'say'].find((k) => k in row);
export function panel(place) {
  const box = $('#world-panel'), was = document.activeElement, label = box.contains(was) ? was.textContent : null, top = current === place ? box.scrollTop : 0; current = place; ticks = [];
  if (!place) { box.hidden = true; return; }
  const ui = place.ui(), read = el('dl', { className: 'read' }); place.changed = () => { if (current === place) panel(place); };
  const next = ORDER[(ORDER.indexOf(place.id) + 1) % ORDER.length];
  box.replaceChildren(el('p', { className: 'where', textContent: ui.kind }), el('h2', { textContent: place.title }), el('p', { textContent: ui.text }), ...ui.rows.filter(Boolean).map((r) => build[kind(r)](r)), ...(ui.read ? [read] : []), el('p', { className: 'fine', textContent: ui.note ?? '' }),
    el('p', { className: 'go' }, ...(ui.href ? [el('a', { href: ui.href, textContent: 'Case study' })] : []), ...(ui.code ? [el('a', { href: ui.code, textContent: 'Code on GitHub' })] : []), el('a', { href: '#/lab', textContent: 'Back to the lab' }), el('a', { href: `#/${next}`, textContent: 'Next place', className: 'next' })));
  if (ui.read) ticks.push(() => { const rows = ui.read(); if (read.children.length !== rows.length) read.replaceChildren(...rows.map(() => el('div', {}, el('dt'), el('dd')))); rows.forEach(([k, v], i) => { const [a, b] = read.children[i].children; if (a.textContent !== k) a.textContent = k; if (b.textContent !== v) b.textContent = v; }); });
  box.hidden = false; box.scrollTop = top; ticks.forEach((t) => t()); if (label) [...box.querySelectorAll('button, a')].find((b) => b.textContent === label)?.focus({ preventScroll: true });
}
setInterval(() => { if (current && !$('#world-panel').hidden) ticks.forEach((t) => t()); }, 120);

// ---- travelling
export class Universe {
  constructor({ lab, field, isWorld }) { Object.assign(this, { getLab: lab, getField: field, isWorld, at: null, busy: false }); addEventListener('hashchange', () => this.route()); addEventListener('popstate', () => this.route()); document.addEventListener('click', (e) => this.leaveWorld(e), true); }
  place() { const h = location.hash; if (!h) return 'lab'; if (!h.startsWith('#/')) return null; const [id, more] = h.slice(2).split('/'); this.more = more; return ORDER.includes(id) ? id : id === 'text' ? 'text' : 'lab'; }
  // A link to a section of the text page switches to the text page first.
  leaveWorld(e) { const a = e.target.closest?.('a[href^="#"]'); if (!a || !this.isWorld() || a.hash.startsWith('#/') || a.hash.length < 2) return; const t = document.getElementById(a.hash.slice(1)); if (t?.closest('main')) this.text(); }
  text() { document.body.classList.remove('world'); panel(null); this.show('lab', true); this.getLab(true)?.quiet?.(); }
  mark(id) { document.querySelectorAll('.rail a').forEach((a) => { if (a.hash === `#/${id}`) { a.setAttribute('aria-current', 'page'); const s = a.parentElement; if (s.scrollWidth > s.clientWidth) s.scrollTo({ left: a.offsetLeft - s.clientWidth / 2 + a.offsetWidth / 2, behavior: still ? 'auto' : 'smooth' }); } else a.removeAttribute('aria-current'); }); }
  show(which, instant) { const lab = which === 'lab', f = this.getField(true); document.body.classList.toggle('in-field', !lab); if (f) f.stage.paused = lab; const l = this.getLab(true); if (l) l.stage.paused = !lab; void instant; }
  wait(on, text = 'Building this place') { document.body.classList.toggle('building', on); if (on) $('#hero-load').lastChild.textContent = text; }
  async route() {
    const id = this.place(); if (id === null) return; if (id === 'text') { this.text(); this.at = null; scrollTo(0, 0); return; }
    if (!document.body.classList.contains('world')) { document.body.classList.add('world'); scrollTo(0, 0); }
    if (this.busy) { this.queued = true; return; } if (id === this.at) { this.enter?.(this.more); return; }
    this.busy = true; const from = this.at; this.at = id; this.mark(id);
    try { if (LAB.includes(id)) await this.toLab(id, from); else await this.toWorld(id, from); } catch (err) { console.error(err); this.wait(false); document.body.classList.remove('world'); }
    this.busy = false; document.title = id === 'lab' ? 'Nilesh Ranjan Bharti | Robotics projects' : `${$(`.rail a[href="#/${id}"]`)?.textContent ?? id} | Nilesh Ranjan Bharti`; if (this.queued) { this.queued = false; if (this.place() !== this.at) this.route(); }
  }
  async toLab(id, from) {
    const f = this.getField(true), inField = document.body.classList.contains('in-field'); panel(null);
    if (inField && f && !still) { const u = f.film.last.uniforms.flood; await new Promise((ok) => { const t0 = performance.now(); const go = () => { const k = Math.min(1, (performance.now() - t0) / 380); u.value = k * k; f.stage.dirty = true; if (k < 1) setTimeout(go, 12); else ok(); }; go(); }); u.value = 0; }
    if (!this.getLab(true)) this.wait(true, 'Powering up the lab'); const lab = await this.getLab(); this.wait(false); if (inField) { if (f) { f.world?.stop?.(); } this.show('lab'); lab.arrive(); } lab.workshop(id === 'robot'); if (id === 'lab' && from === null) lab.open();
  }
  async toWorld(id, from) {
    const inField = document.body.classList.contains('in-field'), lab = this.getLab(true); if (inField) panel(null);
    if (!inField) { const gone = lab && from !== null ? new Promise((ok) => lab.exit(id, ok)) : null; if (!gone) this.wait(true); document.body.classList.add('leaving'); const [field] = await Promise.all([this.getField(), gone]).finally(() => document.body.classList.remove('leaving')); this.wait(false); this.show('field'); if (field.world) field.world.stop?.(); field.world && (field.world.group.visible = false); field.world = null; field.next = null; field.go(id, { flood: 1 }); this.after(field, id); lab?.arrive(); }
    else { const field = await this.getField(); field.go(id); this.after(field, id); }
  }
  after(field, id) { const w = field.worlds[id]; this.enter = (more) => { if (id === 'arena' && ['avoid', 'ball', 'drive'].includes(more)) w.set(more); }; this.enter(this.more); setTimeout(() => { if (this.at === id) panel(w); }, still ? 0 : 900); }
}
