// The target-following demo. The robot's camera view is really rendered, and the ball is really
// found in its pixels, with the same colour range as the robot's detector.
import * as THREE from 'three';
import { Stage, still, snapshot } from '../lib/stage.js';
import { buildRover } from '../models/rover.js';
import { FollowSim } from '../sim/follow.js';
import { findBall } from '../sim/vision.js';
import { ROBOT } from '../sim/config.js';
import { walls, place, ring, dragging, Curves } from './room.js';
import { lines } from './avoid.js';

const VW = 320, VH = 240;

export class FollowScene {
  constructor(host, cad, view, onChange) {
    this.mask = new Uint8Array(VW * VH); this.showMask = false;
    this.sim = new FollowSim(); this.sim.enabled = !still; this.rolled = 0; this.clock = 0; this.onChange = onChange; this.view = view.getContext('2d'); view.width = VW; view.height = VH;
    const s = (this.stage = new Stage(host, {
      from: [-8, 40, 42], target: [0, 0, 2], fov: 30, min: 9, max: 130, floor: 0, light: 0.62,
      label: 'Target following simulation. Drag the yellow ball, or move it with the arrow keys, and the robot follows it.',
    }));
    s.camera.far = 240;
    s.onResize = (w, h) => { const k = Math.max(1, 1.95 / (w / h)); s.home.from.set(-8, 40, 42).multiplyScalar(Math.min(k, 2.1) * 1.05); if (!s.touched) { s.camera.position.copy(s.home.from); s.controls.target.copy(s.home.target); } };
    const { room } = this.sim, floor = new THREE.Mesh(new THREE.PlaneGeometry(room.halfX * 20, room.halfY * 20), new THREE.MeshStandardMaterial({ color: '#0e1522', roughness: 1, envMapIntensity: 0.3 }));
    floor.rotation.x = -Math.PI / 2; floor.position.y = -0.02; floor.receiveShadow = true; s.scene.add(floor, lines(room)); walls(s.scene, room);
    s.shadowSize(42); s.key.position.set(14, 40, 18); s.key.shadow.camera.far = 95; s.key.shadow.camera.updateProjectionMatrix(); s.key.shadow.mapSize.set(2048, 2048);
    this.rover = buildRover(cad); s.scene.add(this.rover.root);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.35, 32, 20), new THREE.MeshStandardMaterial({ color: '#ffc400', roughness: 0.45, emissive: '#ffb000', emissiveIntensity: 0.75 })); this.ball.castShadow = true; s.scene.add(this.ball);
    const handle = (this.handle = new THREE.Mesh(new THREE.SphereGeometry(1.7, 12, 8), new THREE.MeshBasicMaterial({ visible: false }))); handle.layers.set(1); s.scene.add(handle);
    this.halo = ring(s.scene, 0.95, '#ffd43b', 0.55); this.guess = ring(s.scene, 0.62, '#6fd3a2', 0.95); this.curves = new Curves(s.scene);
    // what the camera can see: a wedge on the floor, as wide as its measured 37.7 degree view
    const a = (ROBOT.hfov * Math.PI) / 180, wedge = new THREE.Mesh(new THREE.CircleGeometry(26, 24, -a / 2, a), new THREE.MeshBasicMaterial({ color: '#6fd3a2', transparent: true, opacity: 0.07, depthWrite: false }));
    wedge.rotation.x = -Math.PI / 2; wedge.position.set(2.05, 0.01, 0); this.wedge = new THREE.Group(); this.wedge.add(wedge); wedge.layers.set(1); s.scene.add(this.wedge);
    this.eye = new THREE.PerspectiveCamera((2 * Math.atan(Math.tan(a / 2) * (VH / VW)) * 180) / Math.PI, VW / VH, 0.12, 90);
    this.eye.position.set(2.06, 0.93, 0); this.eye.rotation.y = -Math.PI / 2; this.rover.root.add(this.eye);
    this.first = true; s.update = (dt) => this.update(dt); s.after = () => this.look();
    dragging(s, {
      grab: (ray) => (ray.intersectObject(handle).length ? { object: this.sim, x: this.sim.ball[0], y: this.sim.ball[1] } : null),
      move: (_, x, y) => { this.sim.moveBall(x, y); },
      tap: (x, y) => { this.sim.moveBall(x, y); s.dirty = true; },
    });
    s.canvas.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
      if (!d) return;
      this.sim.moveBall(this.sim.ball[0] + d[0], this.sim.ball[1] + d[1]); s.dirty = true; e.preventDefault();
    });
  }
  // Moves the ball to a spot well away from where it is, for the "Move the ball" button.
  hop() {
    const [bx, by] = this.sim.ball, spots = [[1.6, 0.9], [-1.7, 0.9], [1.5, -1.1], [-1.6, -1.1], [0.1, 0.2], [2.4, -0.1]];
    const far = spots.filter(([x, y]) => Math.hypot(x - bx, y - by) > 1.2 && Math.hypot(x - this.sim.car.x, y - this.sim.car.y) > 0.7);
    this.sim.moveBall(...far[Math.floor(Math.random() * far.length)]); this.stage.dirty = true;
  }
  track(on) { this.sim.enabled = on; this.stage.dirty = true; }
  // Camera close behind the robot, moving with it.
  ride(on) {
    const s = this.stage, at = () => new THREE.Vector3(...ahead(this.sim.car));
    s.touched = true; s.chase = null;
    if (!on) { s.goHome(); return; }
    const c = this.sim.car, t = at(), back = new THREE.Vector3(-Math.cos(c.yaw) * 7.5, 5.2, Math.sin(c.yaw) * 7.5);
    s.look(back.add(t), t, 0.8); s.chase = at;
  }
  reset() { const on = this.sim.enabled; this.sim.reset(); this.sim.enabled = on; this.rolled = 0; this.stage.chase = null; this.stage.goHome(); this.stage.dirty = true; }
  update(dt) {
    const { sim } = this, { car } = sim;
    sim.step(dt); this.rolled += car.v * 10 * dt; this.clock += dt;
    place(this.rover.root, car.x, car.y, car.yaw); this.rover.pose(car.steer, this.rolled); place(this.wedge, car.x, car.y, car.yaw);
    place(this.ball, ...sim.ball, 0, 0.35); place(this.handle, ...sim.ball, 0, 0.6); place(this.halo, ...sim.ball);
    const known = this.estimate()?.at;
    this.guess.visible = !!known; if (known) place(this.guess, ...known, 0, 0.03);
    this.curves.set(car, sim.plan);
    return sim.enabled || car.v > 0.001;
  }
  // What is left of the picture after the colour threshold: white where the detector sees yellow.
  drawMask() {
    const img = (this.maskImage ??= this.view.createImageData(VW, VH)), d = new Uint32Array(img.data.buffer);
    for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) d[(VH - 1 - y) * VW + x] = this.mask[y * VW + x] ? 0xffffffff : 0xff1a120c;
    this.view.putImageData(img, 0, 0);
  }
  // Where the tracker thinks the ball is, and how far off that is in centimetres.
  estimate() {
    const { sim } = this, at = sim.enabled && sim.tracker.x && sim.tracker.age(sim.t) < 5 ? sim.tracker.position(sim.t) : null;
    return at && { at, error: Math.hypot(at[0] - sim.ball[0], at[1] - sim.ball[1]) * 100 };
  }
  // The robot's camera: rendered 15 times a second, searched for yellow, then drawn with the result.
  look() {
    if (this.clock < 1 / 15 && !this.first) return;
    this.first = false; this.clock = 0; this.eye.updateWorldMatrix(true, false);
    const px = snapshot(this.stage.scene, this.eye, VW, VH, this.view), found = findBall(px, VW, VH, this.mask), g = this.view;
    if (this.showMask) this.drawMask();
    this.sim.see(found && { u: found.u * (ROBOT.imageW / VW), r: found.r * (ROBOT.imageW / VW) });
    g.strokeStyle = '#ffffff55'; g.lineWidth = 1; g.beginPath(); g.moveTo(VW / 2, 0); g.lineTo(VW / 2, VH); g.stroke();
    g.font = '600 15px -apple-system, "Segoe UI", sans-serif'; g.fillStyle = found ? '#6fd3a2' : '#ff8b7a';
    if (found) { g.strokeStyle = '#6fd3a2'; g.lineWidth = 2; g.beginPath(); g.arc(found.u, found.v, found.r + 2, 0, 7); g.stroke(); }
    g.fillText(found ? (this.sim.measured ? `ball ${this.sim.measured.depth.toFixed(2)} m` : 'ball seen, tracking off') : 'no ball', 10, 22);
  }
}

const ahead = (car) => { const [x, y] = car.toWorld(0.3, 0); return [x * 10, 0.5, -y * 10]; };
