// "The lab thinks": a film of about half a minute made from the parts of this site. The robot starts up, drives out of the
// lab to the arena, and its planner makes one real decision there. Nothing in it is recorded: every step waits for the last to finish.
import { still } from './lib/stage.js';
import { panel } from './universe.js';
import { BOOT } from './scenes/laboratory.js';

const el = (tag, set = {}, ...kids) => { const e = Object.assign(document.createElement(tag), set); e.append(...kids); return e; };
const until = (test, ok) => new Promise((done, stop) => { const look = () => { if (!ok()) stop(new Error('stopped')); else if (test()) done(); else setTimeout(look, 40); }; look(); });

export class Show {
  constructor(universe, lab, field) {
    Object.assign(this, { universe, lab, field, n: 0 });
    this.line = el('p', { className: 'say' }); this.line.setAttribute('aria-live', 'polite'); this.end = el('div', { className: 'end', hidden: true });
    const stop = el('button', { type: 'button', className: 'stop', textContent: 'Stop the film' }); stop.addEventListener('click', () => this.stop());
    this.box = el('section', { id: 'show', hidden: true }, this.line, this.end, stop); this.box.setAttribute('aria-label', 'Short film: the lab thinks'); document.body.append(this.box);
    const again = el('button', { type: 'button', textContent: 'Watch again' }), mine = el('button', { type: 'button', className: 'main', textContent: 'Get in its way yourself' }), look = el('a', { className: 'button', href: '#/robot', textContent: 'Look at the robot' });
    this.end.append(el('h2', { textContent: 'The lab thinks' }), el('p', { textContent: 'You just watched one decision. At full speed the planner makes 20 of them every second.' }), el('div', { className: 'btns' }, mine, again, look));
    mine.addEventListener('click', () => this.stop()); again.addEventListener('click', () => { location.hash = '#/show'; }); look.addEventListener('click', () => this.stop());
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.on) { e.preventDefault(); e.stopImmediatePropagation(); this.stop(); } }, true);
    addEventListener('hashchange', (e) => { if (this.on && !['#/show', this.want].includes(location.hash)) { e.stopImmediatePropagation(); this.stop(); universe.route(); } }, true);
  }
  say(t) { this.line.hidden = !t; if (this.line.textContent !== t) this.line.textContent = t; }
  // Changing the address is what moves the visitor, here as everywhere else.
  go(hash) { this.want = hash; if (location.hash === hash) this.universe.route(); else location.replace(hash); }
  stop() {
    if (!this.on) return; this.on = false; this.n++; document.body.classList.remove('show'); this.box.hidden = true; const lab = this.lab(true), W = this.field(true)?.worlds.arena; if (lab) { lab.pace = 1; if (lab.booting) lab.ready(); } if (W) { W.scene = null; W.unstage(); }
    const { at } = this.universe, w = at === 'arena' ? W : null; if (w && this.field(true).world === w) panel(w);
  }
  async run() {
    if (still) { this.go('#/arena'); return; }             // no film for people who asked for less motion: the arena explains the same thing step by step
    const n = ++this.n, ok = () => this.n === n; this.on = true; this.end.hidden = true; this.box.hidden = false; document.body.classList.add('show'); this.say(''); const u = this.universe;
    try {
      // the machine wakes up
      const lab = await this.lab(); if (!ok()) return; if (lab.intro !== null) lab.finish(); this.field(); if (lab.awake) lab.wake(false, true); lab.pace = 1.75;
      if (u.at === 'robot') { this.go('#/robot'); lab.wake(true); } else this.go('#/robot');
      await until(() => { this.field(true)?.roam.skip(); return lab.booting; }, ok); await until(() => { this.say(BOOT[lab.step]?.say ?? ''); return !lab.booting; }, ok); lab.pace = 1;
      const f = await this.field(), W = f.worlds.arena; if (!ok()) return; W.scene = () => {}; await until(() => !u.busy, ok);
      // out of the door and down the test road
      this.say('Now it needs somewhere to go.'); await new Promise((r) => setTimeout(r, 900)); let staged = false; if (W.mode !== 'avoid') W.set('avoid');
      let moving = 0; W.scene = () => { staged = true; W.stage(() => this.say(''), () => { moving = performance.now(); }); }; this.go('#/arena');
      await until(() => document.body.classList.contains('in-field') || staged, ok); this.say('Out of the lab, onto the test road.'); await until(() => f.world === W, ok); this.say('Three blocks in the way. The room goes dark: from here on you see only what its LiDAR sees.'); panel(null);
      await until(() => staged, ok); await until(() => moving, ok); await until(() => performance.now() - moving > 4400, ok);
      this.say(''); this.end.hidden = false; this.end.querySelector('button').focus({ preventScroll: true });
    } catch (e) { if (e.message !== 'stopped') throw e; }
  }
}
