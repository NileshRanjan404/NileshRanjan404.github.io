// The robot's ball tracker, ported from tracker.py: a constant-velocity Kalman filter.
// x and y share the same noise here, so each axis is its own 2-state filter [position, velocity].
import { PLAN } from './config.js';

const ACCEL = 0.6, NOISE = 0.04, NOISE_PER_M = 0.05, MAX_SPEED = 0.6, GATE = 13.8, RESET_AFTER = 3;

export class BallTracker {
  constructor() { this.reset(); }
  reset() { this.x = null; this.updates = 0; this.outliers = 0; this.t = this.seen = -Infinity; }
  start(zx, zy, t, r) {
    this.x = [zx, zy, 0, 0];
    this.P = [r, 0, 0.09];             // position variance, covariance, velocity variance
    this.t = this.seen = t; this.updates = 1; this.outliers = 0;
  }
  // Returns false when the measurement is thrown out as an outlier.
  update(zx, zy, t, range) {
    const r = (NOISE + NOISE_PER_M * range) ** 2;
    if (!this.x) { this.start(zx, zy, t, r); return true; }
    const dt = Math.max(t - this.t, 0), x = this.x, q = ACCEL ** 2;
    x[0] += x[2] * dt; x[1] += x[3] * dt;
    let [a, b, c] = this.P;
    a += 2 * dt * b + dt * dt * c + (q * dt ** 4) / 4; b += dt * c + (q * dt ** 3) / 2; c += q * dt * dt;
    this.t = t;
    const s = a + r, ix = zx - x[0], iy = zy - x[1];
    if ((ix * ix + iy * iy) / s > GATE) {
      this.P = [a, b, c];
      if (++this.outliers >= RESET_AFTER) { this.start(zx, zy, t, r); return true; }
      return false;
    }
    const k = a / s, kv = b / s;
    x[0] += k * ix; x[1] += k * iy; x[2] += kv * ix; x[3] += kv * iy;
    this.P = [(1 - k) * a, (1 - k) * b, c - kv * b];
    const sp = Math.hypot(x[2], x[3]);
    if (sp > MAX_SPEED) { x[2] *= MAX_SPEED / sp; x[3] *= MAX_SPEED / sp; }
    this.seen = t; this.updates++; this.outliers = 0;
    return true;
  }
  age(t) { return t - this.seen; }
  velocity() { return this.x && this.updates >= 5 ? [this.x[2], this.x[3]] : [0, 0]; }
  speed() { return Math.hypot(...this.velocity()); }
  position(t, lead = 0) {
    if (!this.x) return null;
    const [vx, vy] = this.velocity();
    const dt = Math.min(Math.max(t + lead - this.t, 0), Math.max(PLAN.maxExtrapolation - (this.t - this.seen), 0));
    return [this.x[0] + vx * dt, this.x[1] + vy * dt];
  }
}
