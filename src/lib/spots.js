// Clickable dots that stick to parts of a 3D model. They are ordinary buttons laid over the canvas.
import * as THREE from 'three';

const v = new THREE.Vector3();

export class Spots {
  // items: [{ id, name, label }]. anchor(id) returns the 3D object that a dot follows.
  constructor(el, stage, items, { anchor, onPick, focusable }) {
    Object.assign(this, { el, stage, anchor, items: [] });
    for (const { id, name, label } of items) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'spot'; b.dataset.spot = id; b.title = name; b.setAttribute('aria-label', name);
      if (!focusable) b.tabIndex = -1;
      if (label) { const s = document.createElement('span'); s.textContent = name; b.append(s); }
      b.addEventListener('click', () => onPick(id));
      el.append(b); this.items.push({ id, b });
    }
  }
  // Marks the chosen part, and drops the dots of hidden parts.
  mark(selected, hidden) {
    for (const { id, b } of this.items) { b.classList.toggle('on', id === selected); b.hidden = hidden.has(id); }
    this.el.classList.toggle('picked', !!selected);
  }
  // With `skip` or `top` set, dots that would only be in the way stay hidden. With `tidy`, no two names overlap.
  place() {
    const taken = [];
    const { camera, host } = this.stage, w = host.clientWidth, h = host.clientHeight;
    camera.updateMatrixWorld();
    for (const { id, b } of this.items) {
      this.anchor(id).getWorldPosition(v).project(camera);
      const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const clash = this.tidy && taken.some(([a, c]) => Math.abs(a - x) < 150 && Math.abs(c - y) < 30), on = v.z < 1 && x > 8 && x < w - 8 && y > (this.top ?? 8) && y < h - 8 && !clash && !this.skip?.(id); if (on) taken.push([x, y]);
      b.classList.toggle('left', x > w - 190);
      b.style.visibility = on ? '' : 'hidden';
    }
  }
}
