// node --test : the simulations behind the two demos, checked without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROBOT, PLAN } from '../src/sim/config.js';
import { plan, candidates, arcPose } from '../src/sim/planner.js';
import { BallTracker } from '../src/sim/tracker.js';
import { AvoidSim, MAX_BOXES } from '../src/sim/avoid.js';
import { explain, scores } from '../src/sim/explain.js';
import { FollowSim, projectBall, blobToPoint } from '../src/sim/follow.js';

const DT = 1 / 60;
const wall = (x, y0, y1) => { const p = []; for (let y = y0; y <= y1; y += 0.03) p.push(x, y); return p; };

test('there are 18 candidate curves, all within the steering limit', () => {
  const c = candidates(1, 0.3);
  assert.equal(c.length, 18);
  assert.ok(c.every((d) => Math.abs(d) <= ROBOT.maxSteer + 1e-9));
});

test('full lock turns in about 0.72 m radius', () => {
  const r = ROBOT.wheelbase / Math.tan((ROBOT.maxSteer * Math.PI) / 180);
  assert.ok(Math.abs(r - 0.72) < 0.01);
  const [x, y] = arcPose((Math.PI / 2) * r, ROBOT.maxSteer);
  assert.ok(Math.abs(x - r) < 1e-6 && Math.abs(y - r) < 1e-6);
});

test('with nothing around it drives straight at the target', () => {
  const p = plan([], [2, 0], PLAN.maxSpeed);
  assert.ok(Math.abs(p.arcs[p.best].steer) < 0.01);
  assert.ok(p.arcs.every((a) => !a.rejected));
});

test('an obstacle ahead changes the chosen curve, and a wall across the front blocks all', () => {
  const side = plan(wall(0.75, -0.25, 0.1), [2, 0], PLAN.maxSpeed);
  assert.ok(side.arcs[side.best].steer > 3, 'should steer left, where there is room');
  assert.equal(plan(wall(0.3, -1.5, 1.5), [2, 0], PLAN.maxSpeed).best, -1);
});

test('the tracker finds a moving ball\'s velocity and ignores a single wild reading', () => {
  const k = new BallTracker();
  for (let i = 0; i < 60; i++) k.update(1 + 0.2 * i * 0.05, 0.5, i * 0.05, 1);
  assert.ok(Math.abs(k.velocity()[0] - 0.2) < 0.03);
  assert.equal(k.update(-3, 4, 3, 1), false);
});

test('ball size and column give back its position', () => {
  const sim = new FollowSim(), blob = projectBall(sim.car, ...sim.ball);
  const [x, y] = blobToPoint(blob.u, blob.r), w = sim.car.toWorld(x, y);
  assert.ok(Math.hypot(w[0] - sim.ball[0], w[1] - sim.ball[1]) < 1e-6);
});

test('avoidance: laps the room for 2 minutes without touching anything', () => {
  const sim = new AvoidSim();
  for (let i = 0; i < 120 / DT; i++) { sim.step(DT); assert.ok(!sim.room.collides(sim.car, 0.005), `hit at ${sim.t.toFixed(1)} s`); }
  assert.ok(sim.laps >= 1, `only ${sim.laps} laps`);
});

test('avoidance: random boxes dropped on its path never cause a collision', () => {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let changed = 0, drops = 0, blocked = 0;
  for (let run = 0; run < 6; run++) {
    const sim = new AvoidSim();
    for (let i = 0; i < 60 / DT; i++) {
      if (i % 480 === 240) {
        const before = sim.command[1], box = sim.addBoxAhead();
        if (box) { drops++; if (Math.abs(sim.command[1] - before) > 0.5 || sim.mode === 'BLOCKED') changed++; }
        if (sim.room.boxes.length >= MAX_BOXES) sim.removeBox(sim.room.boxes[Math.floor(rnd() * 5)]);
      }
      sim.step(DT * (0.8 + 0.4 * rnd()));
      if (sim.mode === 'BLOCKED') blocked++;
      assert.ok(!sim.room.collides(sim.car, 0.005), `run ${run} hit at ${sim.t.toFixed(1)} s`);
    }
  }
  assert.ok(drops > 20);
  assert.ok(changed / drops > 0.8, `${changed} of ${drops} drops changed the path`);
  console.log(`   ${drops} boxes dropped, ${changed} changed the path, blocked ${(blocked / (6 * 60 / DT) * 100).toFixed(0)}% of the time`);
});

test('following: reaches a still ball, stops about 30 cm away, follows it when it moves, finds it when lost', () => {
  const sim = new FollowSim();
  const run = (sec, move) => { for (let i = 0; i < sec / DT; i++) { if (move) move(i * DT); if (i % 4 === 0) sim.see(projectBall(sim.car, ...sim.ball)); sim.step(DT); assert.ok(!sim.room.collides(sim.car, 0.005)); } };
  const parked = () => ['ARRIVED', 'WAIT_CLOSE'].includes(sim.mode);
  run(8);
  assert.ok(parked(), sim.mode);
  assert.ok(Math.abs(sim.lastGap - PLAN.stopDistance) < 0.06, `gap ${sim.lastGap}`);
  const x0 = sim.ball[0]; run(6, (t) => sim.moveBall(x0 + 0.2 * t, sim.ball[1]));
  run(25); assert.ok(parked(), sim.mode);
  for (const [x, y] of [[-2.4, 1.4], [2.5, 1.5], [0, -1.5], [2.6, -1.5], [-2.6, -1.4]]) {
    sim.moveBall(x, y); run(60);
    assert.ok(parked(), `ball at ${x}, ${y}: ${sim.mode}`);
  }
  sim.enabled = false; run(1);
  assert.equal(sim.mode, 'STOPPED'); assert.ok(sim.car.v < 0.01);
});

test('the planner runs 20 times a second at any frame rate', () => {
  for (const fps of [30, 50, 60, 120]) {
    const sim = new AvoidSim(), think = sim.think.bind(sim);
    let n = 0; sim.think = () => { n++; think(); };
    for (let i = 0; i < fps * 10; i++) sim.step(1 / fps);
    assert.ok(Math.abs(n - 200) <= 2, `${n / 10} Hz at ${fps} frames a second`);
  }
});

test('the planner\'s decision is explained from its own numbers', () => {
  const clear = plan([], [2, 0], PLAN.maxSpeed);
  assert.match(explain(clear, 'DRIVE'), /aimed at the target has room/);
  assert.equal(Math.max(...scores(clear)), scores(clear)[clear.best]);
  const box = []; for (let y = -0.25; y <= -0.12; y += 0.03) box.push(0.4, y);
  const blocked = plan(box, [2, 0], PLAN.maxSpeed);
  assert.ok(blocked.arcs[17].rejected); assert.match(explain(blocked, 'DRIVE'), /would hit something .*, so it steers .* right/);
  for (const a of clear.arcs) assert.ok(Math.abs(Object.values(a.why).reduce((x, y) => x + y) - a.cost) < 1e-9);
});

// ---- the race
import { Car } from '../src/sim/world.js';
import { today, course, touches, LENGTH, HALF, STEP } from '../src/sim/course.js';
const finish = (job) => { let r; do r = job.next(); while (!r.done); return r.value; };
test('the planner finishes the course of the day without touching a wall', () => {
  for (const day of [20270101, 20270214, 20271231]) {
    const { boxes, path } = finish(today(day)); assert.ok(path.at(-1)[0] >= LENGTH); assert.ok(path.length * STEP < 110);
    for (const [x, y, yaw] of path) { const car = new Car(x, y, yaw); assert.equal(touches(car, boxes), false); }
  }
});
test('a day always has the same course, and another day has another one', () => {
  assert.deepEqual(course(5), course(5)); assert.notDeepEqual(course(5), course(6)); for (const b of course(9)) assert.ok(Math.abs(b.y) + b.hy <= HALF + 1e-9);
});
