// What stays on screen while driving: one line of help, the map that the LiDAR draws, and a pad for fingers.
import { still } from './lib/stage.js';
import { placeAt, route } from './world/land.js';
import { PLACES } from './places.js';

const $ = (s) => document.querySelector(s), HELP = matchMedia('(pointer: coarse)').matches ? 'Hold the arrows to drive, or tap the ground and the robot finds its own way.' : 'Drive with the arrow keys or W A S D, or click the ground and the robot finds its own way.';
// One line for each place, in the words of its own page.
const ABOUT = { lab: 'Where you start: my robot on its turntable, and a door to everything else.', ...Object.fromEntries(Object.entries(PLACES).map(([id, [, , text]]) => [id, text])) };
export const hud = {
  tell(t) { this.said = t; this.write(); },
  write() { const { fly } = this, touch = matchMedia('(pointer: coarse)').matches; $('#tell').textContent = fly?.on && fly.found ? `You found ${this.names[fly.found]}` : fly?.on ? (fly.mode === 'above' ? (touch ? 'Drag to move, pinch to zoom, twist to turn. Tap a place to look closer.' : 'Drag to move, scroll to zoom, turn with the right button. Click a place to look closer.') : touch ? 'Tap the ground to send the ball there, and my robot follows it. Drag to look around, two fingers to move and zoom.' : 'Move the mouse and the yellow ball rolls after it. My robot follows the ball, like the real one. Drag to turn, scroll to zoom, W A S D to move.') : this.said || HELP; },
  start(F, pad) {
    const box = $('#chart canvas'), g = box.getContext('2d'), { chart, roam: R } = F, all = Object.keys(F.map), W = box.width, H = box.height, S = Math.min(W / chart.nx, H / chart.nz), ox = (W - chart.nx * S) / 2, oy = (H - chart.nz * S) / 2; let was = '', aimed = null; chart.point = (id) => { aimed = id && F.map[id] ? id : null; };
    // In the air: what the chosen place is, and the way in.
    hud.names = F.names; const fly = (hud.fly = F.fly), card = $('#visit'), [title, line, enter] = ['h2', 'p', 'a'].map((q) => $(`#visit ${q}`)); fly.listen(() => {
      hud.write(); document.body.classList.toggle('aloft', fly.on); document.body.classList.toggle('high', fly.on && fly.mode === 'above'); document.body.classList.toggle('flown', fly.on && !!fly.used && !fly.found); $('#recentre').hidden = !fly.on; const id = fly.on ? fly.pick : null; card.hidden = !id; if (!id) return; title.textContent = id === 'lab' ? 'The lab' : F.names[id]; line.textContent = ABOUT[id]; enter.hash = `#/${id}`;
    });
    $('#visit .shut').addEventListener('click', () => fly.choose(null)); $('#recentre').addEventListener('click', () => fly.reset());
    const snow = $('#snow'), flake = () => { snow.setAttribute('aria-pressed', F.snow.on); $('#snow span').textContent = F.snow.on ? 'Snow on' : 'Snow off'; }; snow.addEventListener('click', () => { F.snow.set(!F.snow.on); flake(); }); flake();
    const skip = $('#skip-ride'); skip.addEventListener('click', () => R.skip()); $('#wheel').append(pad({ pad: (k, on) => R.press(k, on) })); hud.tell('');
    const spot = (id) => { const [i, j] = F.map[id], [a, b] = chart.spot(i * 176, j * 160); return [ox + a * S, oy + b * S]; };
    const draw = () => {
      if (!document.body.classList.contains('roaming')) return; skip.hidden = !R.ride; g.clearRect(0, 0, W, H); g.imageSmoothingEnabled = false; g.drawImage(chart.picture(), ox, oy, chart.nx * S, chart.nz * S);
      const line = R.ride?.line ?? (aimed && aimed !== placeAt(...R.here()) ? route(R.here(), aimed) : null); if (line) { g.setLineDash(R.ride ? [] : [6, 6]); g.strokeStyle = '#ffd43b'; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i < line.length; i += 6) { const [a, b] = chart.spot(...line[i]); g.lineTo(ox + a * S, oy + b * S); } g.stroke(); g.setLineDash([]); }
      for (const id of all) { const [x, y] = spot(id), on = chart.places.has(id) || id === 'lab'; g.beginPath(); g.arc(x, y, id === aimed ? 8 : 5, 0, 7); g.fillStyle = id === aimed ? '#ffd43b' : on ? '#e6edf3' : '#0b0f17'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#e6edf3'; g.stroke(); }
      const [gx, gz] = R.here(), [a, b] = chart.spot(gx, gz); g.save(); g.translate(ox + a * S, oy + b * S); g.rotate(-R.yaw); g.beginPath(); g.moveTo(12, 0); g.lineTo(-8, 8); g.lineTo(-4, 0); g.lineTo(-8, -8); g.closePath(); g.fillStyle = '#ff7a45'; g.fill(); g.strokeStyle = '#0b0f17'; g.lineWidth = 1.5; g.stroke(); g.restore();
      const n = all.filter((id) => id !== 'lab' && chart.places.has(id)).length, t = n === all.length - 1 ? 'You found every place' : `${n} of ${all.length - 1} places found`; if (t !== was) $('#found').textContent = was = t;
    };
    // In a place: the way back to its first view, once the camera has been moved.
    const first = $('#reset-view'), moved = () => { const w = F.world, on = !!w && w !== R && !F.move && F.stage.touched && document.body.classList.contains('in-field'); if (first.hidden === on) first.hidden = !on; }; first.addEventListener('click', () => { const w = F.world; if (w.eye) w.eye('wide'); else F.home(); first.hidden = true; });
    setInterval(() => { draw(); moved(); }, 100); void still;
    const near = (e) => { const r = box.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W, y = ((e.clientY - r.top) / r.height) * H; return all.map((id) => [id, Math.hypot(spot(id)[0] - x, spot(id)[1] - y)]).sort((p, q) => p[1] - q[1])[0]; };
    box.addEventListener('click', (e) => { const [id, d] = near(e); if (d < 34) { if (fly.on) fly.choose(id); else location.hash = `#/${id}`; } }); box.addEventListener('pointermove', (e) => { const [id, d] = near(e), on = d < 34; box.style.cursor = on ? 'pointer' : 'default'; chart.point(on ? id : null); box.title = on ? `${fly.on ? 'Look at' : 'Drive to'} ${F.names?.[id] ?? 'the lab'}` : ''; }); box.addEventListener('pointerleave', () => chart.point(null));
  },
};
