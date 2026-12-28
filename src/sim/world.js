// A flat room with boxes, a LiDAR that measures it, and a car that drives in it.
import { ROBOT, PLAN } from './config.js';

const RAD = Math.PI / 180;

// Distance along a ray to a rectangle seen from outside (or to the walls, from inside).
function rayBox(ox, oy, dx, dy, hx, hy, inside) {
  let near = -Infinity, far = Infinity;
  for (const [o, d, h] of [[ox, dx, hx], [oy, dy, hy]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) return Infinity; continue; }
    const a = (-h - o) / d, b = (h - o) / d;
    near = Math.max(near, Math.min(a, b)); far = Math.min(far, Math.max(a, b));
  }
  if (inside) return far;
  return near > far || near < 0 ? Infinity : near;
}

export class Car {
  constructor(x = 0, y = 0, yaw = 0) { Object.assign(this, { x, y, yaw, v: 0, steer: 0 }); }
  // Bicycle model with the real robot's acceleration and steering rate.
  step(dt, speed, steer) {
    const da = PLAN.decel * dt, ds = ROBOT.steerRate * dt;
    this.v += Math.max(-da, Math.min(da, speed - this.v));
    this.steer += Math.max(-ds, Math.min(ds, steer - this.steer));
    this.x += Math.cos(this.yaw) * this.v * dt;
    this.y += Math.sin(this.yaw) * this.v * dt;
    this.yaw += (this.v * Math.tan(this.steer * RAD) * dt) / ROBOT.wheelbase;
  }
  toLocal(px, py) {
    const dx = px - this.x, dy = py - this.y, c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [c * dx + s * dy, c * dy - s * dx];
  }
  toWorld(lx, ly) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    return [this.x + c * lx - s * ly, this.y + s * lx + c * ly];
  }
}

export class Room {
  constructor(halfX, halfY) { this.halfX = halfX; this.halfY = halfY; this.boxes = []; }
  // boxes: { x, y, hx, hy, yaw }
  ray(ox, oy, a) {
    const dx = Math.cos(a), dy = Math.sin(a);
    let best = rayBox(ox, oy, dx, dy, this.halfX, this.halfY, true), hit = -1;
    this.boxes.forEach((b, i) => {
      const c = Math.cos(b.yaw), s = Math.sin(b.yaw), px = ox - b.x, py = oy - b.y;
      const d = rayBox(c * px + s * py, c * py - s * px, c * dx + s * dy, c * dy - s * dx, b.hx, b.hy);
      if (d < best) { best = d; hit = i; }
    });
    return [best, hit];
  }
  // One full LiDAR turn from the car. Points are in the car's frame; hit is a box index or -1 (wall).
  scan(car, rays = 360) {
    const [ox, oy] = car.toWorld(ROBOT.laserX, 0), points = [], hits = [];
    for (let i = 0; i < rays; i++) {
      const a = (i / rays) * 2 * Math.PI, [d, hit] = this.ray(ox, oy, car.yaw + a);
      if (d < ROBOT.laserMax) { points.push(ROBOT.laserX + d * Math.cos(a), d * Math.sin(a)); hits.push(hit); }
    }
    return { points, hits };
  }
  // Does the car's outline overlap a box or a wall? Used to check the planner, not to steer.
  collides(car, pad = 0) {
    const { front, rear, width } = ROBOT, h = width / 2 - pad;
    for (let lx = -rear + pad; lx <= front - pad + 1e-9; lx += 0.025)
      for (const ly of [-h, -h / 2, 0, h / 2, h]) {
        const [x, y] = car.toWorld(lx, ly);
        if (Math.abs(x) > this.halfX || Math.abs(y) > this.halfY) return true;
        for (const b of this.boxes) if (inBox(b, x, y)) return true;
      }
    return false;
  }
}

export function inBox(b, x, y, pad = 0) {
  const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dy = y - b.y;
  return Math.abs(c * dx + s * dy) <= b.hx + pad && Math.abs(c * dy - s * dx) <= b.hy + pad;
}
