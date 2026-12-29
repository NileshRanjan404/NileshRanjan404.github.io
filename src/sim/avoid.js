// Obstacle avoidance: the car laps four checkpoints while the visitor puts boxes in its way.
import { ROBOT, PLAN } from './config.js';
import { plan } from './planner.js';
import { Car, Room, inBox } from './world.js';

export const MAX_BOXES = 8;
const GOALS = [[2.1, 1.0], [-2.1, 1.0], [-2.1, -1.0], [2.1, -1.0]];

export class AvoidSim {
  constructor() { this.reset(); }
  reset() {
    this.room = new Room(3.2, 2.1);
    this.car = new Car(0, -1.0, 0);
    this.own = null; this.goal = 3; this.t = 0; this.next = 0; this.laps = 0;
    this.scan = { points: [], hits: [] };
    this.plan = { arcs: [], best: -1 };
    this.command = [0, 0];
    this.mode = 'DRIVE';
    this.addBox(1.15, -0.95, 0.2);
    this.addBox(-0.5, 0.95, 0.5);
    this.think();
  }
  // Four marks to lap, unless somebody has put the target elsewhere. That one is dropped once it has been reached.
  get target() { return this.own ?? GOALS[this.goal]; }
  aim(x, y) {
    const { halfX, halfY } = this.room, t = [Math.max(0.4 - halfX, Math.min(halfX - 0.4, x)), Math.max(0.4 - halfY, Math.min(halfY - 0.4, y))];
    if (this.room.boxes.some((b) => inBox(b, ...t, 0.1))) return false;
    this.own = t; this.since = this.t; return true;
  }
  get goals() { return GOALS; }
  addBox(x, y, yaw = 0) {
    if (this.room.boxes.length >= MAX_BOXES) return null;
    const box = { x, y, yaw, hx: 0.16, hy: 0.16 };
    if (!this.place(box, x, y)) return null;
    this.room.boxes.push(box);
    return box;
  }
  // Moves a box, but never into the walls or onto the car. Returns false if it does not fit.
  place(box, x, y) {
    const r = 0.24;
    x = Math.max(-this.room.halfX + r, Math.min(this.room.halfX - r, x));
    y = Math.max(-this.room.halfY + r, Math.min(this.room.halfY - r, y));
    const probe = { ...box, x, y };
    for (let lx = -ROBOT.rear; lx <= ROBOT.front + 1e-9; lx += 0.025)
      for (const ly of [-ROBOT.width / 2, 0, ROBOT.width / 2])
        if (inBox(probe, ...this.car.toWorld(lx, ly), 0.02)) return false;
    box.x = x; box.y = y;
    return true;
  }
  // A spot on the car's current path, for the "Add a box" button. Spots that leave a way past come first.
  addBoxAhead() {
    return this.boxAhead(true) || this.boxAhead(false);
  }
  boxAhead(wayPast) {
    const { goal, laps, command } = this;
    const arc = this.plan.arcs[this.plan.best], steer = arc ? arc.steer : 0;
    for (const s of [0.95, 1.2, 0.75, 1.5, 0.6]) {
      const k = Math.tan((steer * Math.PI) / 180) / ROBOT.wheelbase, th = k * s;
      const local = Math.abs(k) < 1e-6 ? [s, 0] : [Math.sin(th) / k, (1 - Math.cos(th)) / k];
      const [x, y] = this.car.toWorld(...local);
      if (Math.abs(x) > this.room.halfX - 0.3 || Math.abs(y) > this.room.halfY - 0.3) continue;
      if (this.room.boxes.some((b) => Math.hypot(b.x - x, b.y - y) < 0.4)) continue;
      const box = this.addBox(x, y, this.car.yaw);
      if (!box) continue;
      this.think();
      if (!wayPast || this.mode !== 'BLOCKED') return box;
      Object.assign(this, { goal, laps, command });
      this.removeBox(box);
    }
    return null;
  }
  removeBox(box) { this.room.boxes = this.room.boxes.filter((b) => b !== box); this.think(); }
  // One planner cycle: scan, score the 18 curves, choose one.
  think() {
    if (this.own) { if (Math.hypot(this.own[0] - this.car.x, this.own[1] - this.car.y) < 0.35 || this.t - this.since > 25) this.own = null; } else if (Math.hypot(this.target[0] - this.car.x, this.target[1] - this.car.y) < 0.55
      || this.room.boxes.some((b) => inBox(b, ...this.target, 0.25) && Math.hypot(b.x - this.car.x, b.y - this.car.y) < 0.9)) {
      this.goal = (this.goal + 1) % 4;
      if (this.goal === 0) this.laps++;
    }
    this.scan = this.room.scan(this.car);
    const goal = this.car.toLocal(...this.target), prev = this.command[1];
    this.plan = plan(this.scan.points, goal, PLAN.maxSpeed, prev);
    this.mode = 'DRIVE';
    if (this.plan.best < 0) {
      this.plan = plan(this.scan.points, goal, PLAN.minSpeed, prev, PLAN.squeezeMargin, PLAN.squeezeBuffer);
      this.mode = this.plan.best < 0 ? 'BLOCKED' : 'SQUEEZE';
    }
    const arc = this.plan.arcs[this.plan.best];
    this.command = arc ? [arc.speed, arc.steer] : [0, prev];
  }
  step(dt) {
    this.t += dt;
    if (this.t >= this.next) { this.next = Math.max(this.next + 1 / PLAN.rate, this.t); this.think(); }
    this.car.step(dt, ...this.command);
  }
}
