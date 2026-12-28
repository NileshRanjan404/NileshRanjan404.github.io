// The LiDAR and obstacle avoidance demo.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Stage, still } from '../lib/stage.js';
import { buildRover } from '../models/rover.js';
import { AvoidSim } from '../sim/avoid.js';
import { walls, place, ring, dragging, Cloud, Curves } from './room.js';

export class AvoidScene {
  constructor(host, cad, onChange) {
    this.sim = new AvoidSim(); this.playing = !still; this.selected = null; this.beam = 0; this.rolled = 0; this.meshes = new Map(); this.onChange = onChange;
    const s = (this.stage = new Stage(host, {
      from: [-8, 40, 42], target: [0, 0, 2], fov: 30, min: 9, max: 130, floor: 0, light: 0.62,
      label: 'Obstacle avoidance simulation. Drag boxes to move them. Arrow keys move the selected box, N selects the next box, Delete removes it.',
    }));
    s.camera.far = 220;
    s.onResize = (w, h) => { this.frameView(w / h); };
    const { room } = this.sim, floor = new THREE.Mesh(new THREE.PlaneGeometry(room.halfX * 20, room.halfY * 20), new THREE.MeshStandardMaterial({ color: '#0e1522', roughness: 1, envMapIntensity: 0.3 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; floor.receiveShadow = true; s.scene.add(floor);
    s.scene.add(lines(room)); walls(s.scene, room); s.shadowSize(38); s.key.position.set(14, 40, 18); s.key.shadow.camera.far = 90; s.key.shadow.camera.updateProjectionMatrix(); s.key.shadow.mapSize.set(2048, 2048);
    this.rover = buildRover(cad); s.scene.add(this.rover.root);
    this.cloud = new Cloud(s.scene); this.curves = new Curves(s.scene);
    this.goals = this.sim.goals.map(([x, y]) => { const g = ring(s.scene, 0.9, '#4a648d', 0.8); place(g, x, y); return g; });
    this.pickRing = ring(s.scene, 2.7, '#ffd43b', 0.8); this.pickRing.visible = false;
    this.boxGeometry = new RoundedBoxGeometry(3.2, 2.6, 3.2, 2, 0.12);
    s.update = (dt) => this.update(dt);
    dragging(s, {
      grab: (ray) => {
        const h = ray.intersectObjects([...this.meshes.values()])[0], box = h && [...this.meshes].find(([, m]) => m === h.object)[0];
        return box ? { object: box, x: box.x, y: box.y } : null;
      },
      move: (box, x, y) => { this.selected = box; if (this.sim.place(box, x, y)) this.replan(); },
      drop: (box) => { this.selected = box; s.dirty = true; onChange(this); },
      tap: (x, y) => { const { halfX, halfY } = this.sim.room; if (Math.abs(x) < halfX && Math.abs(y) < halfY) { const b = this.sim.addBox(x, y, Math.round(x * 7) * 0.3); if (b) { this.selected = b; this.replan(); } } },
    });
    s.canvas.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key], { boxes } = this.sim.room;
      if (step) { const b = (this.selected ??= boxes.at(-1)); if (b && this.sim.place(b, b.x + step[0], b.y + step[1])) this.replan(); }
      else if (e.key === 'n' || e.key === 'N') this.selected = boxes[(boxes.indexOf(this.selected) + 1) % boxes.length] ?? null;
      else if (e.key === 'Delete' || e.key === 'Backspace') this.remove();
      else return;
      e.preventDefault(); s.dirty = true; onChange(this);
    });
    this.sync();
  }
  // Keep the whole room in view on any screen shape.
  frameView(aspect) {
    const k = Math.max(1, 1.95 / aspect), s = this.stage; s.home.from.set(-8, 40, 42).multiplyScalar(Math.min(k, 2.1) * 0.98);
    if (!s.touched) { s.camera.position.copy(s.home.from); s.controls.target.copy(s.home.target); }
  }
  top() { const s = this.stage, d = s.home.from.length() * 1.05; s.look(new THREE.Vector3(0, d, 0.5), new THREE.Vector3(0, 0, 0)); }
  replan() { this.sim.think(); this.sync(); this.onChange(this); }
  add() { const b = this.sim.addBoxAhead(); if (b) { this.selected = b; this.replan(); } return b; }
  remove() { const b = this.selected ?? this.sim.room.boxes.at(-1); if (b) { this.sim.removeBox(b); this.selected = null; this.replan(); } }
  // Camera close behind the robot, moving with it.
  ride(on) {
    const s = this.stage, at = () => new THREE.Vector3(...ahead(this.sim.car));
    s.touched = true; s.chase = null;
    if (!on) { s.goHome(); return; }
    const c = this.sim.car, t = at(), back = new THREE.Vector3(-Math.cos(c.yaw) * 7.5, 5.2, Math.sin(c.yaw) * 7.5);
    s.look(back.add(t), t, 0.8); s.chase = at;
  }
  reset() { this.sim.reset(); this.selected = null; this.sync(); this.stage.chase = null; this.stage.goHome(); this.onChange(this); }
  sync() {
    const { boxes } = this.sim.room, { scene } = this.stage;
    for (const [b, m] of this.meshes) if (!boxes.includes(b)) { scene.remove(m); m.material.dispose(); this.meshes.delete(b); }
    for (const b of boxes) {
      let m = this.meshes.get(b);
      if (!m) { m = new THREE.Mesh(this.boxGeometry, new THREE.MeshStandardMaterial({ color: '#66738a', roughness: 0.8 })); m.castShadow = m.receiveShadow = true; scene.add(m); this.meshes.set(b, m); }
      place(m, b.x, b.y, b.yaw, 1.3);
    }
    this.stage.dirty = true;
  }
  update(dt) {
    const { sim } = this;
    if (this.playing) { sim.step(dt); this.rolled += sim.car.v * 10 * dt; this.beam = (this.beam + dt * 9) % (2 * Math.PI); }
    place(this.rover.root, sim.car.x, sim.car.y, sim.car.yaw); this.rover.pose(sim.car.steer, this.rolled);
    this.cloud.set(sim.car, sim.scan); this.cloud.turn(sim.car, this.beam, this.stage.h * 0.62);
    this.curves.set(sim.car, sim.plan);
    this.goals.forEach((g, i) => { g.children[0].material.color.set(i === sim.goal ? '#ffd43b' : '#4a648d'); });
    const seen = new Set(sim.scan.hits);
    sim.room.boxes.forEach((b, i) => { this.meshes.get(b)?.material.color.set(seen.has(i) ? '#b9574a' : '#66738a'); });
    this.seen = [...seen].filter((i) => i >= 0).length;
    this.pickRing.visible = !!this.selected; if (this.selected) place(this.pickRing, this.selected.x, this.selected.y);
    return this.playing;
  }
}

function lines(room) {
  const p = [], X = room.halfX * 10, Y = room.halfY * 10;
  for (let x = -Math.floor(X / 5) * 5; x <= X; x += 5) p.push(x, 0, -Y, x, 0, Y);
  for (let y = -Math.floor(Y / 5) * 5; y <= Y; y += 5) p.push(-X, 0, y, X, 0, y);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#3a4c68', transparent: true, opacity: 0.75 }));
}
export { lines };

const ahead = (car) => { const [x, y] = car.toWorld(0.3, 0); return [x * 10, 0.5, -y * 10]; };
