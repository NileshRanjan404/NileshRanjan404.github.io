// The race against the planner: one new course for every day, and the run that the planner makes on it.
// Metres. The course runs along +x from the start line at 0 to the finish at LENGTH; y is to the left.
import { ROBOT, PLAN } from './config.js';
import { Car, Room } from './world.js';
import { plan } from './planner.js';

export const LENGTH = 24, HALF = 0.64, WALL = 0.05, START = -0.35;
const DT = 1 / 40, RAYS = 120;

const random = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const daySeed = (d = new Date()) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();

// Walls that reach in from alternating sides, blocks in the middle, and gates.
export function course(seed) {
  const r = random(seed), boxes = []; let side = r() < 0.5 ? 1 : -1, was = '';
  for (let x = 2.3; x < LENGTH - 1.2; x += 2.25 + r() * 0.35) {
    let kind = r() < 0.55 ? 'wall' : r() < 0.55 ? 'block' : 'gate'; if (kind === was && kind !== 'wall') kind = 'wall'; was = kind;
    if (kind === 'wall') { const l = 0.5 + r() * 0.16; boxes.push({ x, y: side * (HALF - l / 2), hx: 0.06, hy: l / 2, yaw: 0, kind }); side = -side; }
    if (kind === 'block') boxes.push({ x, y: (r() - 0.5) * 0.24, hx: 0.12, hy: 0.12, yaw: 0, kind });
    if (kind === 'gate') { const g = (r() - 0.5) * 0.44, w = 0.29; for (const s of [1, -1]) { const l = HALF - w - s * g; if (l > 0.05) boxes.push({ x, y: s * (HALF - l / 2), hx: 0.06, hy: l / 2, yaw: 0, kind }); } }
  }
  return boxes;
}
const rails = [1, -1].map((s) => ({ x: LENGTH / 2, y: s * (HALF + WALL), hx: LENGTH / 2 + 2, hy: WALL, yaw: 0 }));

// Does the robot's outline touch anything? Its corners and side points against the boxes.
export function touches(car, boxes) {
  for (const lx of [ROBOT.front, 0.08, -ROBOT.rear]) for (const ly of [-0.14, 0, 0.14]) { const [x, y] = car.toWorld(lx, ly); if (Math.abs(y) > HALF && x > -1.2 && x < LENGTH + 1.2) return true; for (const b of boxes) if (Math.abs(x - b.x) < b.hx && Math.abs(y - b.y) < b.hy) return true; }
  return false;
}
// The same planner as in the arena drives the course. A generator, so that the page can spread the work over several frames.
// It returns the poses [x, y, yaw, steer] every DT seconds, or null if the planner got stuck.
export function* ghost(boxes) {
  const car = new Car(START, 0, 0), room = new Room(1e4, 1e4), path = [[START, 0, 0, 0]]; let last = null, still = 0;
  for (let i = 0; i < 160 / DT; i++) {
    if (i % 2 === 0) {
      room.boxes = [...rails, ...boxes.filter((b) => Math.abs(b.x - car.x) < 2.4)]; const { points } = room.scan(car, RAYS), to = car.toLocal(car.x + 3, 0);
      last = plan(points, to, PLAN.maxSpeed, car.steer); if (last.best < 0) last = plan(points, to, PLAN.minSpeed, car.steer, PLAN.squeezeMargin, PLAN.squeezeBuffer);
    }
    const arc = last.arcs[last.best]; if (!arc) return null; car.step(DT, arc.speed, arc.steer); if (touches(car, boxes)) return null;
    still = car.v < 0.03 ? still + DT : 0; if (still > 2) return null; path.push([car.x, car.y, car.yaw, car.steer]); if (car.x > LENGTH) return path; if (i % 8 === 7) yield i;
  }
  return null;
}
// The course of a day is the first one from its seed that the planner can finish.
export function* today(seed) { for (let n = 0; n < 60; n++) { const boxes = course(seed * 61 + n), path = yield* ghost(boxes); if (path) return { boxes, path, tries: n + 1 }; } return null; }
export const STEP = DT;
