// What appears around the robot when it is awake or in pieces: names on leader lines, the signals between its parts,
// what its two sensors take in, and the axes along which the parts come off.
import * as THREE from 'three';
import { still } from '../lib/stage.js';

const V = (...a) => new THREE.Vector3(...a), v = V(), ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
// from, to, what goes along the line. These are the connections in the robot's README and code; the lines are not the real cable routes.
export const LINKS = [
  ['lidar', 'pi'], ['camera', 'pi'], ['pi', 'arduino'], ['arduino', 'steering'], ['arduino', 'driver'], ['driver', 'motor'], ['motor', 'arduino'], ['battery', 'driver', true],
];
export const SAYS = {
  lidar: ['YDLidar TG15', 'sends the Pi distances', 'sees all the way round'], camera: ['Logitech C270', 'sends the Pi pictures', 'sees 38° ahead'], pi: ['Finds, tracks and plans', 'sends speed and angle', ''],
  arduino: ['Runs servo and motor', 'runs servo and driver', ''], steering: ['Servo and linkage', 'turns the front wheels', ''], driver: ['BTS7960', 'feeds the motor', ''], motor: ['With an encoder', 'reports wheel counts', ''],
  battery: ['14.8 V', 'powers the driver', ''], chassis: ['Laser-cut plates', '', ''], wheels: ['7 cm across', '', ''],
};
// Numbers from the robot's README, firmware and agv.yaml. Nothing here is a measurement of how well the robot works.
export const SPECS = {
  lidar: [['Sits', '8 cm ahead of the rear axle'], ['Turned by', 'about 135° in its mount']], camera: [['Picture', '640 × 480'], ['View', '37.7° wide'], ['Sits', '20.5 cm ahead of the rear axle']],
  pi: [['System', 'Ubuntu 24.04, ROS 2 Jazzy'], ['Planner', '18 curves, set to 20 Hz'], ['Supply', 'its own 5 V']], arduino: [['Motor loop', '50 Hz'], ['Stops after', '0.3 s without commands'], ['Link to the Pi', 'USB serial, 115,200 baud']],
  steering: [['Servo', 'TowerPro MG946R, pin D9'], ['At the wheels', 'about 11° each way'], ['Turning circle', 'about 1.4 m']], driver: [['Speed', 'pins D5 and D6'], ['Enable', 'pins D7 and D8']], motor: [['Encoder', '2,340 counts a wheel turn'], ['Signal', 'channel A on pin D2']],
  battery: [['Pack', '4 Li-ion cells in series'], ['Rating', '14.8 V, 2,800 mAh']], chassis: [['Plates', '3, laser cut'], ['Wheelbase', '14 cm']], wheels: [['Across', '7 cm'], ['Robot width', '28 cm'], ['Front bearings', '2 × KFL08, 8 mm bore']],
};
// What each part is joined to, and how.
const JOINS = [['lidar', 'pi', 'USB'], ['camera', 'pi', 'USB'], ['pi', 'arduino', 'USB'], ['arduino', 'steering', 'servo angle'], ['arduino', 'driver', 'speed signals'], ['driver', 'motor', 'power'], ['motor', 'arduino', 'encoder counts'], ['battery', 'driver', 'power'], ['battery', 'steering', 'power, stepped down'], ['motor', 'wheels', 'turns the rear axle'], ['steering', 'wheels', 'turns the front pair'], ['chassis', 'lidar', 'carries it'], ['chassis', 'motor', 'clamps it']];
export const joined = (id) => JOINS.filter(([a, b]) => a === id || b === id).map(([a, b, how]) => [a === id ? b : a, how]);
const NS = 'http://www.w3.org/2000/svg';

export class Inspect {
  constructor(ex, host, names, onPick) {
    Object.assign(this, { ex, stage: ex.stage, mode: null, view: 'parts', t: 0, k: 0, labels: [] });
    const el = (this.el = document.createElement('div')); el.className = 'callouts'; el.hidden = true; this.svg = document.createElementNS(NS, 'svg'); this.svg.setAttribute('aria-hidden', 'true'); el.append(this.svg); host.append(el);
    for (const id of ex.rover.ids) {
      const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'), line = document.createElementNS(NS, 'polyline'), dot = document.createElementNS(NS, 'circle'); b.type = 'button'; b.dataset.call = id; n.textContent = names(id); b.append(n, s); dot.setAttribute('r', 3); this.svg.append(line, dot); el.append(b);
      b.addEventListener('click', () => onPick(id)); b.addEventListener('pointerenter', () => ex.hover(id)); b.addEventListener('pointerleave', () => ex.hover(null)); this.labels.push({ id, b, s, line, dot, x: null, y: 0 });
    }
    // signals: a thin tube per connection with light running along it
    this.wires = new THREE.Group(); ex.rover.root.add(this.wires); this.tubes = LINKS.map(([a, b, power]) => {
      const u = { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color(power ? '#ff6a4d' : '#ffc21a') } }, m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: 'varying float s; void main(){ s = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying float s; uniform float t, k; uniform vec3 c; void main(){ float p = fract(s * 2. - t); gl_FragColor = vec4(c * k * (.22 + 2.6 * pow(p, 7.)), 1.); }' }));
      m.renderOrder = 8; m.frustumCulled = false; this.wires.add(m); return { a, b, u, m };
    }); this.wires.visible = false;
    // senses: the camera's 38 degree wedge on the floor
    const half = (19 * Math.PI) / 180, sh = new THREE.Shape(); sh.moveTo(0, 0); for (let i = 0; i <= 24; i++) { const a = -half + (2 * half * i) / 24; sh.lineTo(Math.cos(a) * 9, Math.sin(a) * 9); } sh.lineTo(0, 0);
    this.wedge = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 p; uniform float k; void main(){ float r = length(p), a = abs(atan(p.y, p.x)), e = 1. - smoothstep(.0, .012, ${half.toFixed(4)} - a), g = 1. - smoothstep(.02, .05, abs(fract(r) - .5)); gl_FragColor = vec4(vec3(.42, .68, 1.) * k * (.16 + e * 1.1 + g * .3) * smoothstep(9., 5., r) * smoothstep(0., .3, r), 1.); }` }));
    this.wedge.rotation.x = -Math.PI / 2; this.wedge.position.set(2.03, 0.03, 0.12); ex.rover.root.add(this.wedge); this.wedge.visible = false;
    // the axes the parts travel along
    this.axes = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(16 * 6), 3)), new THREE.LineDashedMaterial({ color: '#b9c7da', transparent: true, opacity: 0.7, dashSize: 0.11, gapSize: 0.07, depthWrite: false })); this.axes.frustumCulled = false; this.axes.visible = false; ex.rover.root.add(this.axes);
    ex.rover.explode(0); ex.rover.root.updateWorldMatrix(true, true); this.homes = ex.rover.axes();
  }
  set(mode) { this.mode = mode; this.t = 0; this.el.hidden = !mode; this.el.dataset.mode = mode ?? ''; for (const l of this.labels) l.x = null; if (!mode) { this.view = 'parts'; this.wires.visible = this.wedge.visible = this.axes.visible = false; } this.write(); this.stage.dirty = true; }
  look(view) { this.view = view; this.write(); this.stage.dirty = true; }
  write() { const i = { parts: 0, signals: 1, senses: 2 }[this.view]; for (const { id, s } of this.labels) s.textContent = SAYS[id][i] || (i ? '' : ''); }
  // Which names are up. In the order the robot starts: sensors, computer, controller, then the things that move.
  wanted(id) { const one = this.only?.(); if (one && !this.ex.selected) return id === one; const order = ['battery', 'pi', 'arduino', 'lidar', 'camera', 'driver', 'motor', 'steering', 'chassis', 'wheels'], i = order.indexOf(id); if (this.ex.selected) return id === this.ex.selected; if (this.mode === 'apart') return this.ex.apart > 0.08 + this.ex.rover.order.indexOf(id) * 0.075; if (this.view === 'signals' && i > 7) return false; if (this.view === 'senses' && id !== 'lidar' && id !== 'camera') return false; return true; }

  update(dt) {
    if (!this.mode) return false; this.t += dt; const { rover } = this.ex, sig = this.view === 'signals' || (!!this.ex.selected && !this.ex.alone), sen = this.view === 'senses' && this.mode === 'awake', k = still ? 1 : 1 - Math.exp(-dt * 5); let busy = this.t < 4;
    this.wires.visible = sig || this.tubes.some((q) => q.u.k.value > 0.02);
    if (this.wires.visible) {
      const inv = rover.root.matrixWorld.clone().invert(), key = `${this.ex.apart.toFixed(3)}`; const shape = key !== this.shape; this.shape = key;
      for (const { a, b, u, m } of this.tubes) { if (shape) { const p = rover.anchors[a].getWorldPosition(V()).applyMatrix4(inv), q = rover.anchors[b].getWorldPosition(V()).applyMatrix4(inv), mid = p.clone().lerp(q, 0.5); mid.y = Math.max(p.y, q.y) + 0.22 + p.distanceTo(q) * 0.16; mid.z += (b === 'arduino' && a === 'motor' ? 0.4 : 0); m.geometry.dispose(); m.geometry = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, mid, q), 28, 0.018, 6); }
        const s = this.ex.selected, want = sig ? (!s || s === a || s === b ? 1 : this.view === 'signals' ? 0.06 : 0) : 0; u.k.value += (want - u.k.value) * k; if (!still) u.t.value += dt * 1.1; else u.t.value = 0.35; } busy = true;
    }
    const w = this.wedge.material.uniforms.k; w.value += ((sen ? 1 : 0) - w.value) * k; this.wedge.visible = w.value > 0.01; if (Math.abs((sen ? 1 : 0) - w.value) > 0.01) busy = true;
    this.axes.visible = this.ex.apart > 0.03 && this.mode === 'apart' && !this.ex.alone; if (this.axes.visible && this.last !== this.ex.apart) { this.last = this.ex.apart; const p = this.axes.geometry.attributes.position; let n = 0; for (const h of this.homes) { const e = h.now(v); if (e.lengthSq() < 1e-4) continue; p.setXYZ(n++, h.at.x, h.at.y, h.at.z); p.setXYZ(n++, h.at.x + e.x, h.at.y + e.y, h.at.z + e.z); } this.axes.geometry.setDrawRange(0, n); p.needsUpdate = true; this.axes.computeLineDistances(); }
    return busy;
  }
  // Where the panel begins. Measured again only when the window changes.
  edge(W) { if (this.seenAt !== W || !this.left) { const p = document.querySelector('#world-panel'); this.left = p && !p.hidden ? p.offsetLeft - 14 : 0; this.seenAt = W; } return this.left || W - 384; }
  // Puts the names in two columns beside the robot, each level with its part, and draws the lines.
  place() {
    if (!this.mode) return; const { stage: s, ex } = this, W = s.host.clientWidth, H = s.host.clientHeight, wide = W > 900, right = wide ? this.edge(W) : W - 6, floor = wide ? H - 24 : H * 0.62, top = wide ? 84 : 64; s.camera.updateMatrixWorld();
    const box = [1e9, -1e9], seen = this.labels.map((l) => { ex.rover.anchors[l.id].getWorldPosition(v).project(s.camera); const x = ((v.x + 1) / 2) * W, y = ((1 - v.y) / 2) * H; l.up = this.wanted(l.id) && !ex.hidden.has(l.id); if (l.up) { box[0] = Math.min(box[0], x); box[1] = Math.max(box[1], x); } return [l, x, y]; });
    for (const h of ex.rover.hubs) { h.getWorldPosition(v).project(s.camera); const x = ((v.x + 1) / 2) * W, r = this.mode === 'apart' ? (0.36 * H) / (Math.tan((s.camera.fov * Math.PI) / 360) * s.camera.position.distanceTo(h.getWorldPosition(v))) : 0; box[0] = Math.min(box[0], x - r); box[1] = Math.max(box[1], x + r); }
    const mid = (box[0] + box[1]) / 2, one = ex.selected, left = seen.filter(([l, x]) => l.up && x < mid), rest = seen.filter(([l, x]) => l.up && x >= mid);
    left.sort((a, b) => a[1] - b[1]); while (left.length > rest.length + 1) rest.push(left.pop()); rest.sort((a, b) => b[1] - a[1]); while (rest.length > left.length + 1) left.push(rest.pop());   // even columns
    for (const [l] of seen) { const on = l.up; l.b.classList.toggle('up', on); l.b.classList.toggle('on', l.id === one); l.line.style.opacity = l.dot.style.opacity = on ? 1 : 0; }
    const column = (list, side) => {
      list.sort((a, b) => a[2] - b[2]); const w = wide ? 172 : side < 0 ? 140 : 124, h = wide ? 50 : 26, x = !wide ? (side < 0 ? 4 : right - w) : side < 0 ? Math.max(16, Math.min(box[0] - 30 - w, right - 2 * w)) : Math.min(right - w, Math.max(box[1] + 30, 220)); const ys = list.map(([, , y]) => y - h / 2);
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + h + 6); const over = (ys.at(-1) ?? 0) + h - floor; if (over > 0) { ys[ys.length - 1] -= over; for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - h - 6); } if (ys[0] < top) { ys[0] = top; for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + h + 6); }
      list.forEach(([l, px, py], i) => { const y = ys[i]; if (l.x === null || still) { l.x = x; l.y = y; } else { l.x += (x - l.x) * 0.22; l.y += (y - l.y) * 0.22; if (Math.abs(x - l.x) + Math.abs(y - l.y) > 0.6) s.dirty = true; } l.b.style.transform = `translate(${l.x.toFixed(1)}px,${l.y.toFixed(1)}px)`; l.b.classList.toggle('left', side < 0); l.b.style.width = `${w}px`; if (!wide) l.tw ||= l.b.firstElementChild.offsetWidth; const ex_ = !wide ? (side < 0 ? l.x + l.tw + 12 : l.x + w - l.tw - 12) : side < 0 ? l.x + w + 6 : l.x - 6, ly = l.y + (wide ? 13 : h / 2); l.line.setAttribute('points', `${px.toFixed(1)},${py.toFixed(1)} ${(ex_ - side * Math.min(26, Math.abs(ex_ - px) * 0.4)).toFixed(1)},${ly.toFixed(1)} ${ex_.toFixed(1)},${ly.toFixed(1)}`); l.dot.setAttribute('cx', px.toFixed(1)); l.dot.setAttribute('cy', py.toFixed(1)); });
    };
    column(left, -1); column(rest, 1);
  }
}
void ease;
