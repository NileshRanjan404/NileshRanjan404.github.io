// The first thing on the screen, while the lab is still on its way: a laser cuts the three plates my robot is built on. The
// lines are the real cuts from the CAD file (src/lib/plates.js), and the laser gets as far as the download has got.
// It is drawn by a worker, so it stays smooth while the page itself is busy building the lab.
import CUTS from './lib/plates.js';
import { sound } from './lib/sound.js';

// The top plate first, so that each finished one can wait above the sheet and then come down onto the next.
const PLATES = [CUTS[2], CUTS[1], CUTS[0]], NAMES = ['Cutting the LiDAR plate', 'Cutting the middle plate', 'Cutting the base plate'];

// Runs inside the worker, so it may use nothing from outside itself.
function cutter(self, plates, heights, later) {
  let g = null, W = 1, H = 1, dpr = 1, goal = 0.03, done = 0, haste = 0, ended = false, last = 0, clock = 0, over = 0, said = 0, heat = 0, landed = false, told = -1; const tilt = { x: 0, y: 0, tx: 0, ty: 0 }, sparks = [];
  // One long line per plate: every cut in the order a laser would take, with the way between two cuts left dark.
  const jobs = plates.map((cuts) => { const rest = cuts.slice(0, -1).map((c) => [...c]), order = []; let x = 0, y = 0; while (rest.length) { let b = 0, bd = 1e12; rest.forEach((c, i) => { const d = (c[0] - x) ** 2 + (c[1] - y) ** 2; if (d < bd) { bd = d; b = i; } }); const c = rest.splice(b, 1)[0]; order.push(c); [x, y] = c; } order.push(cuts[cuts.length - 1]);
    const lines = order.map((c) => { const p = []; for (let i = 0; i <= c.length; i += 2) { const q = i % c.length, a = [c[q] / 1000 - 0.7, c[q + 1] / 1000]; if (p.length) { const b = p[p.length - 1], l = Math.hypot(a[0] - b[0], a[1] - b[1]), n = Math.max(1, Math.round(l / 0.045)); for (let k = 1; k <= n; k++) p.push([b[0] + ((a[0] - b[0]) * k) / n, b[1] + ((a[1] - b[1]) * k) / n]); } else p.push(a); } return p; });
    return { lines, total: lines.reduce((s, l) => s + l.length - 1 + 5, 0), at: 0, born: lines.map((l) => new Float32Array(l.length).fill(-1)), lift: 0, end: 0 }; });
  const all = jobs.reduce((s, j) => s + j.total, 0);
  let S, cx, cy, ca, sa, cp, sp; const eye = 6.4;
  const see = (x, y, z) => { const u = x * ca - z * sa, v = x * sa + z * ca, d = v * cp + y * sp, h = y * cp - v * sp, k = eye / (eye - d); return [cx + u * S * k, cy - h * S * k, k]; };
  const cool = (t) => (t < 0.12 ? [255, 250, 225] : t < 0.5 ? [255, 212, 59] : t < 1.3 ? [240, 120, 30] : [148, 163, 184]);
  let wait = 1; const put = (j) => jobs[j].lift * (heights[j] + wait * [0.62, 0.55, 0][j]);
  // Moves the laser on by n steps. Returns where it is and whether it is cutting.
  const advance = (n) => {
    let head = null; while (n > 0) { const j = jobs.findIndex((q) => q.at < q.total); if (j < 0) return head; const q = jobs[j]; let k = Math.floor(q.at), l = 0; while (k >= q.lines[l].length + 4) { k -= q.lines[l].length + 4; l++; } const p = q.lines[l], i = Math.min(k, p.length - 1), on = k < p.length; if (on && q.born[l][i] < 0) q.born[l][i] = clock; head = [j, p[i], on]; const s = Math.min(1, n); q.at += s; n -= s;
      if (on && sparks.length < 170 && Math.random() < 0.5) { const a = Math.random() * 6.283, v = 0.3 + Math.random() * 1.5; sparks.push({ x: p[i][0], y: 0.01, z: p[i][1], u: Math.cos(a) * v, v: 0.6 + Math.random() * 2.2, w: Math.sin(a) * v, t: 0, T: 0.25 + Math.random() * 0.6 }); }
      if (q.at >= q.total) { q.end = clock; self.postMessage('plate'); } } return head;
  };
  const trace = (l, j, y, upto = l.length) => { g.beginPath(); for (let i = 0; i < upto; i++) { const [a, b] = see(l[i][0], y, l[i][1]); if (i) g.lineTo(a, b); else g.moveTo(a, b); } };
  let head = null;
  const frame = (now) => {
    if (over > 2) return; const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; clock += dt; const at = jobs.reduce((s, q) => s + q.at, 0), want = goal * all, left = want - at;
    let n = 0; if (left > 0) n = Math.min(left, haste ? Math.max(left * dt * 9, dt * all * 0.9) : Math.max(dt * 34, Math.min(left * dt * 2.6, dt * all * 0.42))); if (n > 0) head = advance(n) ?? head; const cutting = n > 0 && head?.[2]; heat += ((cutting ? 1 : 0) - heat) * Math.min(1, dt * 9); if (Math.abs(heat - said) > 0.2 || (heat < 0.02 && said)) { said = heat < 0.02 ? 0 : heat; self.postMessage(['heat', said]); }
    for (const q of jobs) if (q.end) q.lift += (1 - q.lift) * (1 - Math.exp(-dt * (haste ? 9 : 3.2)));
    const whole = jobs.every((q) => q.end); if (whole) { wait = Math.max(0, wait - dt * (0.6 + (1 - wait) * 9)); if (!wait && !landed) { landed = true; self.postMessage('landed'); } } done = whole && haste && !wait ? done + dt : 0; if (done > 0.28 && !ended) { ended = true; self.postMessage('done'); } if (ended) over += dt;
    tilt.x += (tilt.tx - tilt.x) * Math.min(1, dt * 4); tilt.y += (tilt.ty - tilt.y) * Math.min(1, dt * 4);
    const yaw = -0.62 + Math.sin(clock * 0.21) * 0.16 + tilt.x * 0.34, pitch = 0.74 - tilt.y * 0.2; ca = Math.cos(yaw); sa = Math.sin(yaw); cp = Math.cos(pitch); sp = Math.sin(pitch); S = Math.min(W * 0.235, H * 0.198); cx = W / 2; cy = H * 0.5;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#05070b'; g.fillRect(0, 0, W, H);
    // the sheet on the cutting table, lit by the cut itself
    const now_ = jobs.findIndex((q) => !q.end), base = now_ < 0 ? 2 : now_; if (base !== told) { told = base; self.postMessage(['plate', base]); } const X = 1.75, Z = 1.12, sheet = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]].map(([x, z]) => see(x, -0.02, z)), fade = Math.max(0, 1 - over * 2.2); g.globalAlpha = fade;
    g.beginPath(); sheet.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); const s0 = see(-X, 0, -Z), s1 = see(X, 0, Z), steel = g.createLinearGradient(s0[0], s0[1], s1[0], s1[1]); steel.addColorStop(0, '#141d2b'); steel.addColorStop(0.42, '#2b394d'); steel.addColorStop(0.62, '#1c2737'); steel.addColorStop(1, '#101823'); g.fillStyle = steel; g.fill(); g.strokeStyle = '#64748b99'; g.lineWidth = 1; g.stroke();
    g.beginPath(); for (let i = -6; i <= 6; i++) { const a = see((i * X) / 7, -0.02, -Z), b = see((i * X) / 7, -0.02, Z); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } for (let i = -4; i <= 4; i++) { const a = see(-X, -0.02, (i * Z) / 5), b = see(X, -0.02, (i * Z) / 5); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.strokeStyle = '#94a3b812'; g.stroke();
    let hot = null; if (head && now_ >= 0) { hot = see(head[1][0], 0, head[1][1]); g.save(); g.beginPath(); sheet.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.clip(); g.globalCompositeOperation = 'lighter'; const r = S * 0.95, q = g.createRadialGradient(hot[0], hot[1], 0, hot[0], hot[1], r); q.addColorStop(0, `rgba(255,205,90,${0.42 * heat})`); q.addColorStop(0.25, `rgba(240,140,40,${0.15 * heat})`); q.addColorStop(1, 'rgba(240,120,30,0)'); g.fillStyle = q; g.fillRect(hot[0] - r, hot[1] - r, r * 2, r * 2); g.restore(); }
    // finished plates, stacked at the heights they have on the robot
    for (let j = 2; j >= 0; j--) { const q = jobs[j];
      if (q.end) { const y = put(j), l = q.lines[q.lines.length - 1], flash = Math.exp(-(clock - q.end) * 3); for (const [o, c, a] of [[-0.05, '#0b1018', 1], [0, '#2b384b', 0.95]]) { g.globalAlpha = fade * a; trace(l, j, y + o); g.closePath(); g.fillStyle = c; g.fill(); if (o) { g.strokeStyle = '#4b5a70'; g.lineWidth = 1; g.stroke(); } } g.globalAlpha = fade; if (flash > 0.02) { g.fillStyle = `rgba(255,212,59,${flash * 0.5})`; g.fill(); } g.lineWidth = 1.5; g.strokeStyle = '#c4cedb'; g.stroke(); g.beginPath(); for (const h of q.lines.slice(0, -1)) h.forEach(([x, z], i) => { const [a, b] = see(x, y, z); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); g.fillStyle = '#05070b'; g.fill(); g.strokeStyle = '#94a3b8'; g.lineWidth = 1; g.stroke(); continue; }
      if (j !== base) continue;
      // the drawing of what is still to be cut, faint, and what has been cut, cooling down
      g.setLineDash([2, 5]); g.strokeStyle = '#b6c3d670'; g.lineWidth = 1; for (const l of q.lines) { trace(l, j, 0); g.stroke(); } g.setLineDash([]);
      q.lines.forEach((l, i) => { const b = q.born[i]; if (b[0] < 0) return; let from = 0; while (from < l.length - 1 && b[from + 1] >= 0) { const c = cool(clock - b[from + 1]); let to = from + 1; while (to < l.length - 1 && b[to + 1] >= 0 && cool(clock - b[to + 1])[1] === c[1]) to++; g.beginPath(); for (let k = from; k <= to; k++) { const [x, y] = see(l[k][0], 0, l[k][1]); if (k > from) g.lineTo(x, y); else g.moveTo(x, y); } g.lineCap = 'round'; if (c[1] !== 163) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${c},.16)`; g.lineWidth = 11; g.stroke(); g.lineWidth = 5; g.stroke(); g.globalCompositeOperation = 'source-over'; } g.strokeStyle = `rgb(${c})`; g.lineWidth = 2; g.stroke(); from = to; } });
    }
    // the beam and its sparks
    g.globalCompositeOperation = 'lighter'; if (hot && heat > 0.03) { const up = see(head[1][0], 2.6, head[1][1]), q = g.createLinearGradient(hot[0], hot[1], up[0], up[1]); q.addColorStop(0, `rgba(255,236,170,${0.95 * heat})`); q.addColorStop(0.3, `rgba(255,212,59,${0.35 * heat})`); q.addColorStop(1, 'rgba(255,212,59,0)'); g.strokeStyle = q; for (const w of [1.4, 5]) { g.lineWidth = w; g.globalAlpha = w > 2 ? 0.25 : 1; g.beginPath(); g.moveTo(hot[0], hot[1]); g.lineTo(up[0], up[1]); g.stroke(); } g.globalAlpha = 1; const r = 20 + Math.random() * 8, k = g.createRadialGradient(hot[0], hot[1], 0, hot[0], hot[1], r); k.addColorStop(0, `rgba(255,255,240,${heat})`); k.addColorStop(0.2, `rgba(255,220,110,${0.6 * heat})`); k.addColorStop(1, 'rgba(255,190,40,0)'); g.fillStyle = k; g.fillRect(hot[0] - r, hot[1] - r, r * 2, r * 2); }
    for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.t += dt; if (p.t > p.T) { sparks.splice(i, 1); continue; } const a = see(p.x, p.y, p.z); p.v -= dt * 6; p.x += p.u * dt; p.y += p.v * dt; p.z += p.w * dt; if (p.y < 0 && Math.abs(p.x) < X && Math.abs(p.z) < Z) { p.y = 0; p.v *= -0.4; } const b = see(p.x, p.y, p.z), k = 1 - p.t / p.T; g.strokeStyle = `rgba(255,${120 + Math.round(120 * k)},${Math.round(90 * k)},${k})`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0] + (b[0] - a[0]), b[1] + (b[1] - a[1])); g.stroke(); }
    // the end: a level sheet of light rises through the finished plates, the same light that then finds the robot in the dark
    if (done > 0) { const y = -0.05 + Math.min(1.6, done * 3.6), q = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]].map(([x, z]) => see(x, y, z)), k = Math.max(0, 1 - done * 1.9); g.beginPath(); q.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.closePath(); g.fillStyle = `rgba(255,212,59,${0.16 * k})`; g.fill(); g.strokeStyle = `rgba(255,212,59,${k})`; g.lineWidth = 2; g.stroke(); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; later(frame);
  };
  return (m) => { if (m.canvas) { g = m.canvas.getContext('2d', { alpha: false }); later(frame); } if (m.size) { [W, H, dpr] = m.size; g.canvas.width = W * dpr; g.canvas.height = H * dpr; } if (m.to != null) goal = Math.max(goal, m.to); if (m.end) { goal = 1; haste = 1; } if (m.look) [tilt.tx, tilt.ty] = m.look; };
}

// Starts it. `to` says how much has arrived (0 to 1) and `end` finishes the last cuts and resolves when the screen may go.
export function startCutting(host, still) {
  const canvas = host.querySelector('canvas'), heights = [1.143, 0.643, 0.032], t0 = performance.now(); let tell, worker = null, ended = null, finish, high = 0; let seen = false, now = 0; try { seen = !!sessionStorage.getItem('lab'); } catch { /* private window */ }
  const hear = (m) => { if (m === 'plate') sound.play('plate', 0); else if (m === 'landed') sound.play('stop', 0); else if (m[0] === 'plate') { now = m[1]; const t = document.querySelector('#hero-load')?.lastChild; if (t && NAMES[now] && t.textContent.startsWith('Cutting')) t.textContent = t.textContent.replace(/^[^:]*/, NAMES[now]); } else if (m === 'done') finish?.(); else if (m[0] === 'heat') sound.cut(m[1]); };
  if (!still && canvas.getContext) {
    const from = { postMessage: (m) => hear(m) }; let paper = canvas;
    try { if (!canvas.transferControlToOffscreen || !window.Worker) throw 0; const url = URL.createObjectURL(new Blob([`const f=(${cutter})(self,${JSON.stringify(PLATES)},${JSON.stringify(heights)},(f)=>self.requestAnimationFrame?requestAnimationFrame(f):setTimeout(()=>f(performance.now()),16));onmessage=(e)=>f(e.data)`], { type: 'text/javascript' })); worker = new Worker(url); URL.revokeObjectURL(url); worker.onmessage = (e) => hear(e.data); paper = canvas.transferControlToOffscreen(); worker.postMessage({ canvas: paper }, [paper]); tell = (m) => worker.postMessage(m); } catch { if (paper !== canvas) return null; const f = cutter(from, PLATES, heights, requestAnimationFrame.bind(window)); tell = f; f({ canvas }); }
    const size = () => tell({ size: [host.clientWidth, host.clientHeight, Math.min(devicePixelRatio, 2)] }), look = (e) => tell({ look: [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1] }); size(); addEventListener('resize', size); addEventListener('pointermove', look, { passive: true });
    host.off = () => { removeEventListener('resize', size); removeEventListener('pointermove', look); setTimeout(() => { worker?.terminate(); host.remove(); }, 900); };
  } else tell = () => {};
  const cutting = {
    to(k) { high = Math.max(high, k); tell({ to: k * 0.97 }); }, name: () => NAMES[now],
    // The first visit gets to see the plates being cut even when everything is already there. A click or a key goes straight on.
    end() { return (ended ??= new Promise((ok) => {
      const go = () => { if (go.done) return; go.done = true; removeEventListener('pointerdown', go); removeEventListener('keydown', go); if (still) { ok(); return; } finish = ok; setTimeout(ok, 2000); tell({ end: true }); }, wait = still || seen ? 0 : 2900 - (performance.now() - t0); if (wait > 0) { addEventListener('pointerdown', go); addEventListener('keydown', go); setTimeout(go, wait); } else go();
    }).then(() => { sound.cut(0); host.classList.add('gone'); if (host.off) host.off(); else host.remove(); if (window.cutting === cutting) window.cutting = null; })); },
  };
  return (window.cutting = cutting);
}
