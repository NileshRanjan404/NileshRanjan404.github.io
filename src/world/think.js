// One planner decision, slowed down until a person can follow it. The robot stands still while the real planner's
// answer for this very moment is drawn step by step: scan, generate, collision check, score, select, move.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { sound } from '../lib/sound.js';
import { arcPose } from '../sim/planner.js';
import { scores } from '../sim/explain.js';

const S = 10, V = (...a) => new THREE.Vector3(...a), ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, deg = (d) => (Math.abs(d) < 0.3 ? 'straight ahead' : `${Math.abs(d).toFixed(0) === '0' ? 'under 1' : Math.abs(d).toFixed(0)}° ${d > 0 ? 'left' : 'right'}`);
export const STAGES = [['Scan', 3], ['Generate', 2.6], ['Collision check', 3], ['Score', 3], ['Select', 2.2], ['Move', 1.5]];
const PARTS = { goal: 'distance to the target', clear: 'closeness to obstacles', smooth: 'change of steering', trap: 'risk of a dead end' };

export class Think {
  constructor(group) {
    this.i = -1; this.t = 0; this.rounds = 0;
    // where a rejected curve would hit, and a column on every curve that is left: its height is the score
    const flat = (o) => { o.layers.set(1); o.frustumCulled = false; o.visible = false; group.add(o); return o; };
    const cross = new THREE.Shape(); [[-0.5, -0.36], [-0.36, -0.5], [0, -0.14], [0.36, -0.5], [0.5, -0.36], [0.14, 0], [0.5, 0.36], [0.36, 0.5], [0, 0.14], [-0.36, 0.5], [-0.5, 0.36], [-0.14, 0]].forEach(([x, y], i) => cross[i ? 'lineTo' : 'moveTo'](x, y));
    this.hits = flat(new THREE.InstancedMesh(new THREE.ShapeGeometry(cross).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 0.26, 0.14), transparent: true, depthWrite: false, side: THREE.DoubleSide }), 18));
    this.bars = flat(new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.2, 1, 18).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), 18)); this.bars.setColorAt(0, new THREE.Color());
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion();
  }
  get on() { return this.i >= 0; }
  start(sim) { this.sim = sim; sim.car.v = 0; sim.think(); this.go(0); }
  go(i) { this.i = i; this.t = 0; this.v = scores(this.sim.plan); sound.play(['scan', 'servo', this.count('rejected') ? 'no' : 'part', 'part', 'yes', 'use'][i]); }
  stop() { this.i = -1; this.hits.visible = this.bars.visible = false; }
  count(k) { return this.sim.plan.arcs.filter((a) => a[k]).length; }
  get done() { return Math.min(1, this.t / STAGES[this.i][1]); }

  // What the curves should look like at this moment: how far each is drawn, and whether its verdict is known yet.
  view(a, n) {
    const { i, t } = this, order = this.order ?? (this.order = [...this.sim.plan.arcs.keys()]); void order; if (i < 1) return { grow: 0, verdict: false }; if (i === 1) return { grow: ease((t - n * 0.1) / 0.5), verdict: false };
    const rank = this.sim.plan.arcs.slice(0, n).filter((q) => q.rejected).length; // once a curve is out it steps back, so that the eye ends on the one that wins
    const out = i < 3 ? 1 : i === 3 ? 0.4 : 0.16; return { grow: 1, verdict: a.rejected && (i > 2 || t > 0.3 + rank * 0.16), best: i > 3, fade: a.rejected ? out : i > 3 ? 1 - 0.7 * ease(i > 4 ? 1 : t / 0.8) : 1 };
  }
  // The laser comes round once, and points stay where it has been.
  get sweep() { return this.i === 0 ? ease(this.t / 1.9) : 1; }

  update(dt) {
    const { sim } = this, { arcs, best } = sim.plan; this.t += dt * (still ? 1.6 : this.pace ?? 1); const [, secs] = STAGES[this.i]; let k = 0, b = 0;
    arcs.forEach((a, n) => {
      const view = this.view(a, n), [px, py] = arcPose(0.205 + Math.max(0.05, a.rejected ? a.free + 0.1 : a.free), a.steer), [x, y] = sim.car.toWorld(px, py);
      if (a.rejected && view.verdict && this.i < 5) { const s = this.i === 2 ? 0.62 * ease((this.t - 0.3 - k * 0.16) / 0.25) + 0.02 : this.i === 3 ? 0.4 : 0; this.hits.setMatrixAt(k++, this.m.compose(V(x * S, 0.12, -y * S), this.q.setFromAxisAngle(V(0, 1, 0), sim.car.yaw), V(s, 1, s))); }
      if (!a.rejected && (this.i === 3 || this.i === 4)) { const win = n === best && view.best, h = 0.25 + this.v[n] * 4.6, up = this.i === 3 ? ease((this.t - 0.1 - n * 0.045) / 0.7) : win ? 1 : 1 - ease((this.t - 0.2) / 0.8); this.bars.setMatrixAt(b, this.m.compose(V(x * S, 0, -y * S), this.q.identity(), V(win ? 1.5 : 1, Math.max(0.01, h * up), win ? 1.5 : 1))); this.bars.setColorAt(b++, win ? new THREE.Color(2.2, 1.45, 0.15) : new THREE.Color(0.24, 0.36, 0.56)); }
    });
    this.hits.count = k; this.hits.visible = k > 0; this.bars.count = b; this.bars.visible = b > 0; this.hits.instanceMatrix.needsUpdate = this.bars.instanceMatrix.needsUpdate = true; if (this.bars.instanceColor) this.bars.instanceColor.needsUpdate = true;
    if (this.t >= secs) { if (this.i === 5) { this.rounds++; return 'done'; } this.go(this.i + 1); } return this.i === 5 ? 'drive' : 'hold';
  }
  // One sentence per step, with this decision's own numbers.
  say() {
    if (!this.on) return ''; const { sim } = this, { arcs, best } = sim.plan, no = this.count('rejected'), seen = new Set(sim.scan.hits.filter((h) => h >= 0)), n = sim.scan.points.length / 2, touch = sim.scan.hits.filter((h) => h >= 0).length;
    const win = arcs[best], rest = arcs.filter((a, i) => !a.rejected && i !== best && Math.abs(a.steer - (win?.steer ?? 0)) > 0.35).sort((a, b) => a.cost - b.cost)[0];
    return [
      `The laser goes round once: ${n} distances. ${seen.size ? `${touch} of them landed on ${seen.size === 1 ? 'one block' : `${seen.size} blocks`}. The robot only knows that something is there.` : 'All of them landed on walls.'}`,
      'It lays 18 curves on the floor: 17 from full left to full right, and one aimed at the target.',
      no === 18 ? 'All 18 would hit something. With reverse switched off, it has to wait.' : no ? `It slides its own outline along each one. ${no} would hit something too soon to stop, so they are out.` : 'It slides its own outline along each one. None would hit anything too soon, so all 18 stay in.',
      !win ? 'There is nothing left to score.' : 'Every curve that is left gets a score: close to the target, clear of obstacles, no dead end. Taller is better.',
      !win ? 'No curve is left to choose.' : rest ? `The best score wins: ${deg(win.steer)}. It beats the next one mostly on ${PARTS[Object.keys(PARTS).sort((a, b) => (rest.why[b] - win.why[b]) - (rest.why[a] - win.why[a]))[0]]}.` : `Only one way is left, so it wins: ${deg(win.steer)}.`,
      win ? 'It drives a little way, then starts over. At full speed it does all of this 20 times a second.' : 'It waits until something moves.',
    ][this.i];
  }
}
