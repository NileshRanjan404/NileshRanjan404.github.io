// What stays on screen while driving: one line of help, the map that the LiDAR draws, and a pad for fingers.
import { still } from './lib/stage.js';
import { placeAt, route } from './world/land.js';

const $ = (s) => document.querySelector(s), HELP = matchMedia('(pointer: coarse)').matches ? 'Hold the arrows to drive, or tap the ground and the robot finds its own way.' : 'Drive with the arrow keys or W A S D, or click the ground and the robot finds its own way.';
export const hud = {
  tell(t) { $('#tell').textContent = t || HELP; },
  // The race: a countdown, the clock with the gap to the planner, and the result.
  race(R) {
    const box = $('#race'), big = box.querySelector('.count'), time = box.querySelector('.time'), gap = box.querySelector('.gap'), end = box.querySelector('.end'), go = $('#go-race');
    go.addEventListener('click', () => { go.blur(); R.race(); }); $('#race-again').addEventListener('click', () => R.race()); for (const id of ['#race-stop', '#race-done']) $(id).addEventListener('click', () => R.endRace());
    hud.onRace = (e) => {
      document.body.classList.toggle('racing', !!e.state); box.dataset.state = e.state ?? ''; if (!e.state) return; if (e.state === 'wait') { big.textContent = ''; time.textContent = '0.00'; gap.textContent = ''; }
      if (e.count !== undefined) { big.textContent = e.count || 'Go'; big.classList.remove('pop'); void big.offsetWidth; big.classList.add('pop'); }
      if (e.t) time.textContent = e.t; if (e.gap !== undefined) { const g = e.gap; gap.textContent = g === null ? '' : `${Math.abs(g).toFixed(1)} s ${g <= 0 ? 'ahead of' : 'behind'} the planner`; gap.dataset.ahead = g !== null && g <= 0 ? '1' : ''; }
      if (e.state === 'end') { end.querySelector('b').textContent = e.won ? `You beat my planner by ${e.by} s` : `My planner was ${e.by} s faster`; end.querySelector('p').textContent = `You took ${e.t} s, the planner ${e.planner} s.${e.bumps ? ` You hit a wall ${e.bumps === 1 ? 'once' : `${e.bumps} times`}.` : ''} ${e.record && e.runs > 1 ? 'That is your best today.' : e.runs > 1 ? `Your best today is ${e.best} s.` : ''} A new course opens every day.`; if (!matchMedia('(pointer: coarse)').matches) $('#race-again').focus({ preventScroll: true }); }
    };
  },
  start(F, pad) {
    const box = $('#chart canvas'), g = box.getContext('2d'), { chart, roam: R } = F, all = Object.keys(F.map), W = box.width, H = box.height, S = Math.min(W / chart.nx, H / chart.nz), ox = (W - chart.nx * S) / 2, oy = (H - chart.nz * S) / 2; let was = '', aimed = null; chart.point = (id) => { aimed = id && F.map[id] ? id : null; };
    const skip = $('#skip-ride'); skip.addEventListener('click', () => R.skip()); $('#wheel').append(pad({ pad: (k, on) => R.press(k, on) })); hud.tell('');
    const spot = (id) => { const [i, j] = F.map[id], [a, b] = chart.spot(i * 176, j * 160); return [ox + a * S, oy + b * S]; };
    const draw = () => {
      if (!document.body.classList.contains('roaming')) return; skip.hidden = !R.ride; g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false; g.drawImage(chart.picture(), ox, oy, chart.nx * S, chart.nz * S);
      const line = R.ride?.line ?? (aimed && aimed !== placeAt(...R.here()) ? route(R.here(), aimed) : null); if (line) { g.setLineDash(R.ride ? [] : [6, 6]); g.strokeStyle = '#ffd43b'; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i < line.length; i += 6) { const [a, b] = chart.spot(...line[i]); g.lineTo(ox + a * S, oy + b * S); } g.stroke(); g.setLineDash([]); }
      for (const id of all) { const [x, y] = spot(id), on = chart.places.has(id) || id === 'lab'; g.beginPath(); g.arc(x, y, id === aimed ? 8 : 5, 0, 7); g.fillStyle = id === aimed ? '#ffd43b' : on ? '#e6edf3' : '#0b0f17'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#e6edf3'; g.stroke(); }
      const [gx, gz] = R.here(), [a, b] = chart.spot(gx, gz); g.save(); g.translate(ox + a * S, oy + b * S); g.rotate(-R.yaw); g.beginPath(); g.moveTo(12, 0); g.lineTo(-8, 8); g.lineTo(-4, 0); g.lineTo(-8, -8); g.closePath(); g.fillStyle = '#ff7a45'; g.fill(); g.strokeStyle = '#0b0f17'; g.lineWidth = 1.5; g.stroke(); g.restore();
      const n = all.filter((id) => id !== 'lab' && chart.places.has(id)).length, t = n === all.length - 1 ? 'You found every place' : `${n} of ${all.length - 1} places found`; if (t !== was) $('#found').textContent = was = t;
    };
    hud.race(R); setInterval(draw, 100); void still;
    const near = (e) => { const r = box.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H; return all.map((id) => [id, Math.hypot(spot(id)[0] - x, spot(id)[1] - y)]).sort((p, q) => p[1] - q[1])[0]; };
    box.addEventListener('click', (e) => { const [id, d] = near(e); if (d < 34) location.hash = `#/${id}`; }); box.addEventListener('pointermove', (e) => { const [id, d] = near(e), on = d < 34; box.style.cursor = on ? 'pointer' : 'default'; chart.point(on ? id : null); box.title = on ? `Drive to ${F.names?.[id] ?? 'the lab'}` : ''; }); box.addEventListener('pointerleave', () => chart.point(null));
  },
};
