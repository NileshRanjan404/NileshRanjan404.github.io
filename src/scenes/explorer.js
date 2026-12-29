// Rotating, hovering, selecting and taking the robot apart. Used by the hero and by the explorer section.
import * as THREE from 'three';
import { Stage, still } from '../lib/stage.js';
import { buildRover } from '../models/rover.js';
import { Spots } from '../lib/spots.js';
import { cursor } from '../lib/cursor.js';

const caster = new THREE.Raycaster();

export class Explorer {
  constructor(host, cad, { onSelect, onHover, spots, ...options }) {
    const stage = (this.stage = new Stage(host, options));
    this.rover = buildRover(cad); stage.scene.add(this.rover.root);
    this.rover.root.position.x = -0.7;                 // turn about the middle, not the rear axle
    stage.shadowSize(2.8);
    Object.assign(this, { onSelect, onHover, selected: null, hovered: null, hidden: new Set(), apart: 0, wanted: 0, time: 0, paint: {} });
    for (const id of this.rover.ids) this.paint[id] = [0, 0];
    stage.update = (dt) => this.update(dt);
    if (spots) { this.spots = new Spots(spots.el, stage, spots.items, { anchor: (id) => this.rover.anchors[id], onPick: (id) => this.select(this.selected === id ? null : id), focusable: spots.focusable }); stage.after = () => this.spots.place(); }

    let down = null;
    stage.canvas.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !e.buttons && !this.asleep) this.hover(this.pick(e), e);
    });
    stage.canvas.addEventListener('pointerleave', () => this.hover(null));
    stage.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    stage.canvas.addEventListener('pointerup', (e) => {
      if (this.onTap?.(e)) { down = null; return; }
      if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 7) this.select(this.pick(e));
      down = null;
    });
    stage.canvas.addEventListener('keydown', (e) => {
      const turn = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (turn) this.orbit(turn * 0.35);
      else if (e.key === '+' || e.key === '=') stage.zoom(0.85);
      else if (e.key === '-') stage.zoom(1.18);
      else if (e.key === 'Escape') this.select(null);
      else if (e.key === 'n' || e.key === 'N') { const i = this.rover.ids; this.select(i[(i.indexOf(this.selected) + 1) % i.length]); }
      else return;
      e.preventDefault();
    });
  }
  orbit(a) {
    const s = this.stage, t = s.controls.target, d = s.camera.position.clone().sub(t).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    s.look(d.add(t), t, 0.4);
  }
  pick(e) {
    const hits = this.stage.ray(e, caster).intersectObject(this.rover.root, true);
    return hits.find((h) => h.object.userData.part && !this.hidden.has(h.object.userData.part))?.object.userData.part ?? null;
  }
  hover(id, e) {
    if (id !== this.hovered) { this.hovered = id; this.stage.canvas.style.cursor = id ? 'pointer' : 'grab'; cursor.set(id ? 'use' : 'look'); }
    this.onHover?.(id, e);
  }
  select(id, focus = true) {
    if (id && this.hidden.has(id)) this.toggle(id);
    this.selected = id; this.friends = id && this.near ? this.near(id) : null; if (this.alone || !id) this.solo(id && this.alone); this.stage.dirty = true;
    this.spots?.mark(id, this.hidden); this.onSelect?.(id);
    if (!focus) return;
    if (id) this.focus(id); else (this.whole ?? (() => this.stage.goHome()))();
  }
  focus(id) {
    const s = this.stage, now = this.apart;            // aim at where the part will be, not where it is mid-move
    this.rover.explode(this.wanted); this.rover.root.updateWorldMatrix(true, true);
    const [c, size] = this.rover.centre(id);
    this.rover.explode(now);
    const side = this.best?.[id], from = side ? new THREE.Vector3(...side).transformDirection(this.rover.root.matrixWorld) : s.camera.position.clone().sub(s.controls.target).normalize(); from.y = Math.max(from.y, 0.32); from.normalize();
    const d = Math.max(s.controls.minDistance, Math.min(this.fit ?? 9, (this.alone ? 1.9 : this.near ? 3.6 : 2.6) + size * 1.7) * (s.wide ?? 1));
    s.look(from.multiplyScalar(d).add(c), c);
  }
  // Shows the chosen part and nothing else.
  solo(on) { const was = this.alone; this.alone = !!on && !!this.selected; if (was !== this.alone && this.selected) this.focus(this.selected); for (const id of this.rover.ids) this.rover.groups[id].visible = this.alone ? id === this.selected : !this.hidden.has(id); this.stage.dirty = true; }
  toggle(id) {
    if (this.hidden.has(id)) this.hidden.delete(id); else { this.hidden.add(id); if (this.selected === id) this.select(null, false); }
    this.rover.groups[id].visible = !this.hidden.has(id);
    this.stage.dirty = true; this.spots?.mark(this.selected, this.hidden);
    return !this.hidden.has(id);
  }
  // secs: how long the whole way takes. Without it the parts follow at once, as for a slider.
  setApart(k, secs = 0) { this.wanted = k; this.pace = secs; this.stage.dirty = true; }
  reset() {
    this.wanted = 0;
    for (const id of [...this.hidden]) this.toggle(id);
    this.select(null);
  }
  update(dt) {
    let busy = false;
    const k = still ? 1 : 1 - Math.exp(-dt * 7);
    if (Math.abs(this.wanted - this.apart) > 0.001) { this.apart = this.pace && !still ? this.apart + Math.sign(this.wanted - this.apart) * Math.min(Math.abs(this.wanted - this.apart), dt / this.pace) : this.apart + (this.wanted - this.apart) * k; this.rover.explode(this.apart); busy = true; }
    for (const id of this.rover.ids) {
      const p = this.paint[id], ghost = this.selected && this.selected !== id ? (this.friends?.includes(id) ? 0.7 : 1) : 0, glow = Math.max(id === this.selected ? 0.2 : id === this.hovered ? 0.8 : 0, this.lit ? 0.35 : 0, this.pulse?.(id) ?? 0);
      if (Math.abs(p[0] - ghost) + Math.abs(p[1] - glow) < 0.01) continue;
      p[0] += (ghost - p[0]) * k; p[1] += (glow - p[1]) * k;
      if (Math.abs(p[0] - ghost) + Math.abs(p[1] - glow) < 0.02) { p[0] = ghost; p[1] = glow; }
      this.rover.paint(id, p[0], p[1]); busy = true;
    }
    if (!still) { this.time += dt; this.idle?.(dt, this.time); }
    return busy;
  }
}
