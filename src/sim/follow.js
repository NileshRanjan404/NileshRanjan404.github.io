// Target following: camera detections go through the Kalman tracker, then the same planner.
import { ROBOT, PLAN, BALL_DIAMETER } from './config.js';
import { plan, pursuitAngle, freeLength, arcPose } from './planner.js';
import { BallTracker } from './tracker.js';
import { Car, Room } from './world.js';

export const FOCAL = ROBOT.imageW / 2 / Math.tan((ROBOT.hfov * Math.PI) / 360);   // pixels at 640 wide

// What ball_detector.py does with a blob: its size gives the range, its column the bearing.
export function blobToPoint(u, radius) {
  const depth = (FOCAL * BALL_DIAMETER) / (2 * radius);
  return [ROBOT.cameraX + depth, (-(u - ROBOT.imageW / 2) * depth) / FOCAL, depth];
}

// The ideal image of the ball: used by the tests, and when the 3D camera view is not available.
export function projectBall(car, bx, by) {
  const [x, y] = car.toLocal(bx, by), depth = x - ROBOT.cameraX;
  if (depth < 0.12) return null;
  const u = ROBOT.imageW / 2 - (FOCAL * y) / depth, r = (FOCAL * BALL_DIAMETER) / (2 * depth);
  return u < 0 || u > ROBOT.imageW || r < 6 ? null : { u, r };
}

export class FollowSim {
  constructor() { this.reset(); }
  reset() {
    this.room = new Room(3.6, 2.6);
    this.car = new Car(-1.9, -0.5, 0.15);
    this.ball = [-0.4, -0.15]; this.lastGap = Infinity;
    this.tracker = new BallTracker();
    this.t = 0; this.next = 0; this.side = 1;
    this.mode = 'SEARCH'; this.measured = null; this.gap = Infinity;
    this.plan = { arcs: [], best: -1 };
    this.command = [0, 0];
    this.enabled = true; this.ballMoved = false;
  }
  moveBall(x, y) {
    const m = 1.0;
    x = Math.max(-this.room.halfX + m, Math.min(this.room.halfX - m, x));
    y = Math.max(-this.room.halfY + m, Math.min(this.room.halfY - m, y));
    const [lx, ly] = this.car.toLocal(x, y);         // not through the robot itself
    if (lx > -ROBOT.rear - 0.08 && lx < ROBOT.front + 0.08 && Math.abs(ly) < ROBOT.width / 2 + 0.08) return false;
    this.ball = [x, y];
    this.ballMoved = true;
    return true;
  }
  // blob: { u, r } in 640-pixel image units, or null when the camera sees no ball.
  see(blob) {
    if (!blob || !this.enabled) { this.measured = null; return; }
    const [x, y, depth] = blobToPoint(blob.u, blob.r);
    this.measured = { world: this.car.toWorld(x, y), depth, ...blob };
    if (this.tracker.update(...this.measured.world, this.t, Math.hypot(x, y)) && Math.abs(y) > 0.02) this.side = Math.sign(y);
  }
  // Points on the walls plus a ring round the ball: the ball itself is too low for the LiDAR.
  points(ball) {
    const { points } = this.room.scan(this.car, 180);
    if (ball) for (let i = 0; i < 24; i++) {
      const a = (i / 24) * 2 * Math.PI, r = BALL_DIAMETER / 2 + PLAN.ballKeepout;
      points.push(ball[0] + r * Math.cos(a), ball[1] + r * Math.sin(a));
    }
    return points;
  }
  think() {
    const P = PLAN, tr = this.tracker, age = tr.age(this.t), moving = tr.speed() >= P.stillSpeed;
    if (!this.enabled) { this.set('STOPPED', 0, this.command[1]); return; }
    if (tr.x && age < (moving ? P.memoryMoving : P.memoryStill)) {
      const now = this.car.toLocal(...tr.position(this.t));
      const aim = moving ? this.car.toLocal(...tr.position(this.t, P.leadTime)) : now;
      this.gap = Math.hypot(Math.max(now[0] - ROBOT.front, -ROBOT.rear - now[0], 0),
        Math.max(Math.abs(now[1]) - ROBOT.width / 2, 0)) - BALL_DIAMETER / 2;
      const stop = P.stopDistance + (this.mode === 'ARRIVED' ? P.stopHysteresis : 0);
      this.lastGap = this.gap;
      if (age < 0.3) this.ballMoved = false;
      if (this.gap <= stop && now[0] > ROBOT.front - 0.05) { this.set('ARRIVED', 0, pursuitAngle(...now)); return; }
      const wanted = Math.min(P.maxSpeed, P.minSpeed + P.speedGain * (this.gap - P.stopDistance)), points = this.points(now);
      let p = plan(points, aim, wanted), mode = age < 0.3 ? 'FOLLOW' : 'MEMORY';
      if (p.best < 0) { p = plan(points, aim, P.minSpeed, 0, P.squeezeMargin, P.squeezeBuffer); mode = 'SQUEEZE'; }
      if (p.best < 0) { this.set(this.gap < P.stopDistance + 0.3 ? 'ARRIVED' : 'BLOCKED', 0, this.command[1], p); return; }
      this.set(mode, p.arcs[p.best].speed, p.arcs[p.best].steer, p);
      return;
    }
    // Lost while close and still: it is probably just out of the camera's view, so wait here.
    // The real robot gives up after a few seconds. Here it waits until the visitor moves the ball.
    if (this.lastGap < P.stopDistance + 0.25 && !moving && !this.ballMoved) { this.set('WAIT_CLOSE', 0, this.command[1]); return; }
    // Ball lost: circle toward the side it was last seen on, or head for open space first.
    this.gap = Infinity;
    const points = this.points(tr.x && age < P.keepoutFresh ? this.car.toLocal(...tr.position(this.t)) : null);
    const circle = Math.PI * ROBOT.wheelbase / Math.tan((ROBOT.maxSteer * Math.PI) / 180), room = Math.min(circle, P.searchCircleRoom);
    for (const side of [this.side, -this.side])
      if (freeLength(side * ROBOT.maxSteer, points, room) >= room) { this.side = side; this.set('SEARCH', P.searchSpeed, side * ROBOT.maxSteer); return; }
    let best = null;
    for (let i = 0; i < P.arcs; i++) {
      const d = -ROBOT.maxSteer + (2 * ROBOT.maxSteer * i) / (P.arcs - 1), free = freeLength(d, points, 2.4);
      if (free > 0.25 && (!best || free > best[1])) best = [d, free];
    }
    const p = best && plan(points, arcPose(best[1], best[0]), P.searchSpeed);
    if (p && p.best >= 0) this.set('SEARCH', p.arcs[p.best].speed, p.arcs[p.best].steer); else this.set('BLOCKED', 0, 0);
  }
  set(mode, speed, steer, p = { arcs: [], best: -1 }) { this.mode = mode; this.command = [speed, steer]; this.plan = p; }
  step(dt) {
    this.t += dt;
    if (this.t >= this.next) { this.next = Math.max(this.next + 1 / PLAN.rate, this.t); this.think(); }
    this.car.step(dt, ...this.command);
  }
}
