// The robot's steering planner, ported from follower.py (Follower.plan and its helpers).
// Obstacles are a flat array of points [x0, y0, x1, y1, ...] in the robot's own frame.
import { ROBOT, PLAN } from './config.js';

const RAD = Math.PI / 180;

export function arcPose(s, steerDeg) {
  const k = Math.tan(steerDeg * RAD) / ROBOT.wheelbase;
  if (Math.abs(k) < 1e-6) return [s, 0, 0];
  const th = k * s;
  return [Math.sin(th) / k, (1 - Math.cos(th)) / k, th];
}

// How far the robot can drive along one curve before its outline touches a point.
export function freeLength(steer, obs, length = PLAN.horizon, margin = PLAN.margin) {
  const { front, rear, width } = ROBOT, half = width / 2, n = obs.length;
  const m = new Float32Array(n / 2);
  for (let i = 0; i < n; i += 2) {
    // A point already inside the margin must not block the curves that steer away from it.
    const inside = obs[i] <= front + margin && obs[i] >= -rear - margin && Math.abs(obs[i + 1]) <= half + margin;
    m[i / 2] = inside ? 0.01 : margin;
  }
  for (let s = PLAN.step; s <= length + 1e-9; s += PLAN.step) {
    const [x, y, th] = arcPose(s, steer), c = Math.cos(th), q = Math.sin(th);
    for (let i = 0; i < n; i += 2) {
      const dx = obs[i] - x, dy = obs[i + 1] - y, g = m[i / 2];
      const lx = c * dx + q * dy;
      if (lx > front + g || lx < -rear - g) continue;
      if (Math.abs(c * dy - q * dx) <= half + g) return s - PLAN.step;
    }
  }
  return length;
}

// From a future pose, the most room left when turning fully left, straight or fully right.
function escapeRoom([x, y, th], obs, margin) {
  const c = Math.cos(th), q = Math.sin(th), reach = PLAN.escapeLen + 0.6, near = [];
  for (let i = 0; i < obs.length; i += 2) {
    const dx = obs[i] - x, dy = obs[i + 1] - y;
    if (dx * dx + dy * dy < reach * reach) near.push(c * dx + q * dy, c * dy - q * dx);
  }
  if (!near.length) return PLAN.escapeLen;
  return Math.max(...[-ROBOT.maxSteer, 0, ROBOT.maxSteer].map((d) => freeLength(d, near, PLAN.escapeLen, margin)));
}

export function pursuitAngle(gx, gy) {
  const d = Math.max(Math.hypot(gx, gy), 1e-3);
  const a = Math.atan2(2 * ROBOT.wheelbase * Math.sin(Math.atan2(gy, gx)), d) / RAD;
  return Math.max(-ROBOT.maxSteer, Math.min(ROBOT.maxSteer, a));
}

export function candidates(gx, gy) {
  const list = [];
  for (let i = 0; i < PLAN.arcs; i++) list.push(-ROBOT.maxSteer + (2 * ROBOT.maxSteer * i) / (PLAN.arcs - 1));
  list.push(pursuitAngle(gx, gy));
  return list;
}

// Scores all 18 curves. Returns { arcs, best }, where best is an index or -1 when all are blocked.
export function plan(obs, [gx, gy], wanted, prevSteer = 0, margin = PLAN.margin, buffer = PLAN.buffer) {
  const P = PLAN, maxd = ROBOT.maxSteer, dist = Math.hypot(gx, gy);
  const needMin = P.minSpeed ** 2 / (2 * P.decel) + buffer, near = [];
  for (let i = 0; i < obs.length; i += 2)
    if (Math.hypot(obs[i], obs[i + 1]) < P.horizon + 1) near.push(obs[i], obs[i + 1]);

  let best = -1, bestCost = Infinity;
  const arcs = candidates(gx, gy).map((steer, index) => {
    const k = Math.abs(Math.tan(steer * RAD)) / ROBOT.wheelbase;
    const length = k < 1e-6 ? P.horizon : Math.min(P.horizon, Math.PI / 2 / k);
    const free = freeLength(steer, near, length, margin);
    const arc = { steer, length, free, rejected: free < needMin, cost: Infinity, speed: 0 };
    if (arc.rejected) return arc;
    const hEff = Math.min(dist, length), sEval = Math.min(free, hEff);
    const [ex, ey] = arcPose(sEval, steer);
    const goal = Math.hypot(ex - gx, ey - gy) + (P.wBlock * Math.max(0, hEff - free)) / Math.max(hEff, 1e-3);
    let clear = P.clearRef;
    if (near.length) {
      clear = Infinity;
      for (let j = 1; j <= Math.max(1, Math.floor(sEval / P.step)); j++) {
        const [x, y] = arcPose(j * P.step, steer);
        for (let i = 0; i < near.length; i += 2) clear = Math.min(clear, Math.hypot(near[i] - x, near[i + 1] - y));
      }
      clear -= ROBOT.width / 2;
    }
    const sCheck = Math.max(P.step, Math.floor(Math.min(free, P.escapeCheck) / P.step) * P.step);
    const trap = Math.max(0, 1 - escapeRoom(arcPose(sCheck, steer), near, margin) / P.escapeLen);
    // kept apart so that the page can say why a curve won
    arc.why = { goal: P.wGoal * goal, clear: (P.wClear * Math.max(0, P.clearRef - clear)) / P.clearRef, smooth: (P.wSmooth * Math.abs(steer - prevSteer)) / (2 * maxd), trap: P.wTrap * trap };
    arc.cost = arc.why.goal + arc.why.clear + arc.why.smooth + arc.why.trap;
    const allowed = Math.sqrt(Math.max(0, 2 * P.decel * (free - buffer)));
    arc.speed = Math.max(P.minSpeed, Math.min(wanted, allowed) * (1 - (0.3 * Math.abs(steer)) / maxd));
    if (best < 0 || arc.cost < bestCost) { best = index; bestCost = arc.cost; }
    return arc;
  });
  return { arcs, best };
}
