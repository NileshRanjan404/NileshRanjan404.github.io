// Puts one planner decision into words, from the planner's own numbers.
const side = (d) => (Math.abs(d) < 0.3 ? 'straight ahead' : `${Math.abs(d).toFixed(0) === '0' ? 'less than 1' : Math.abs(d).toFixed(0)}° ${d > 0 ? 'left' : 'right'}`);
const REASON = {
  goal: 'it ends closer to the target', clear: 'it stays further from obstacles',
  smooth: 'it needs less change in steering', trap: 'it does not lead into a dead end',
};

// The last curve is always the one aimed straight at the target.
export function explain({ arcs, best }, mode) {
  if (best < 0 || mode === 'BLOCKED') return 'All 18 curves would hit something, and the robot cannot reverse. It waits until something moves.';
  const direct = arcs[arcs.length - 1], win = arcs[best], turn = side(win.steer);
  if (mode === 'SQUEEZE') return `No curve has the normal safety margin, so it allows a smaller one and creeps ${turn}.`;
  if (win === direct || Math.abs(win.steer - direct.steer) < 0.35) return `The curve aimed at the target has room, so it takes that one: ${turn}.`;
  const after = direct.free < 0.1 ? 'almost at once' : `after ${Math.round(direct.free * 100)} cm`;
  if (direct.rejected) return `The curve aimed at the target would hit something ${after}, so it steers ${turn}.`;
  const gain = Object.keys(REASON).sort((a, b) => (direct.why[b] - win.why[b]) - (direct.why[a] - win.why[a]))[0];
  if (gain === 'goal' && direct.free < win.free - 0.05) return `The curve aimed at the target is blocked ${after}, and ${turn} gets closer to it.`;
  return `The curve aimed at the target has room, but ${turn} scores better because ${REASON[gain]}.`;
}

// One curve on its own: why it is out, or what it costs.
export function curve({ arcs, best }, n) {
  const a = arcs[n]; if (!a) return ''; const way = side(a.steer), cm = Math.round(a.free * 100), f = (v) => v.toFixed(2);
  if (a.rejected) return `Out. Steering ${way}, the robot would touch something after ${cm} cm, and it needs 11 cm to stop even at its slowest.`;
  const order = arcs.filter((q) => !q.rejected).sort((p, q) => p.cost - q.cost).indexOf(a) + 1;
  return `${n === best ? 'The winner' : `Number ${order} of ${arcs.filter((q) => !q.rejected).length}`}: ${way}, ${cm} cm of free road. It costs ${f(a.cost)}, and the lowest cost wins: ${f(a.why.goal)} for distance to the target, ${f(a.why.clear)} for passing close to things, ${f(a.why.trap)} for a possible dead end.`;
}

// Scores from 0 to 1 for drawing: 1 is the best curve, and rejected curves have none.
export function scores({ arcs }) {
  const costs = arcs.filter((a) => !a.rejected).map((a) => a.cost), lo = Math.min(...costs), hi = Math.max(...costs);
  return arcs.map((a) => (a.rejected ? null : hi - lo < 1e-6 ? 1 : 1 - (a.cost - lo) / (hi - lo)));
}
