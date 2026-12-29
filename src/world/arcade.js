// The arcade: a game whose pixels are blocks of steel, the trained agent on the big screen, and its results as towers.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { std, mesh, rgb, shade, step, plate, bank } from './field.js';

const FLOOR = rgb('#1a1d33'), DARK = rgb('#10121f'), P = 0.95, SCORES = [[14, 152, 'Random play'], [22, 261, 'First version*'], [30, 684, 'Trained agent']];
const bar = (v) => v / 38;
export const land = (x, z, b) => {
  for (const [cx, v] of SCORES) if (Math.abs(x - cx) < 2 && Math.abs(z + 42) < 2) return [bar(v), v === 684 ? rgb('#b98a1c') : rgb('#4b5470'), 0];
  if (Math.abs(x) < 36 && z > -34 && z < 22) return [-0.04, shade(FLOOR, 0.92 + b.q * 0.14), 0];
  if (z <= -34 && z > -56 && Math.abs(x) < 40) return [-0.1, shade(DARK, 1), 0]; const out = Math.max(Math.abs(x) - 36, -34 - z, z - 22);
  return bank(out, x, z, z > 20 ? 0.3 : 0.9);
};
// Our own creatures, two poses each.
const SHAPES = [[['..#...#..', '...###...', '..#####..', '.##.#.##.', '#########', '#.#...#.#', '..##.##..'], ['..#...#..', '#..###..#', '#.#####.#', '###.#.###', '.#######.', '..#...#..', '.#.....#.']],
  [['....#....', '..#####..', '.#######.', '##.###.##', '#########', '..#.#.#..', '.#.#.#.#.'], ['....#....', '..#####..', '.#######.', '##.###.##', '#########', '.#.#.#.#.', '#.#...#.#']]];
const HERO = ['....#....', '...###...', '.#######.', '#########', '#########'], cells = (rows) => rows.flatMap((r, j) => [...r].flatMap((c, i) => (c === '#' ? [[(i - 4) * P, (j - rows.length / 2 + 0.5) * P]] : [])));
const POSES = SHAPES.map((s) => s.map(cells)), HULL = cells(HERO), COL = ['#dfe5ee', '#e9a512'].map((c) => new THREE.Color(c));

export function arcade(F) {
  const group = new THREE.Group(), cube = new THREE.BoxGeometry(P * 0.92, 1.5, P * 0.92), max = 1500, m = new THREE.InstancedMesh(cube, std('#ffffff', 0.4, 0.1), max), M = new THREE.Matrix4(), C = new THREE.Color(); m.castShadow = true; m.frustumCulled = false; m.count = 0; group.add(m); m.setColorAt(0, C);
  const shots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.6, 2.2), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc21a').multiplyScalar(2) }), 24); shots.frustumCulled = false; group.add(shots); const bombs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.6, 1.5), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff5a3c').multiplyScalar(1.6) }), 24); bombs.frustumCulled = false; group.add(bombs);
  // the agent's real game, from my recording
  const video = Object.assign(document.createElement('video'), { src: 'assets/space-invaders.mp4?v=2', muted: true, loop: true, playsInline: true, preload: 'none', poster: '' }); const tex = new THREE.VideoTexture(video); tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(32, 18), new THREE.MeshBasicMaterial({ map: new THREE.TextureLoader().load('assets/space-invaders.jpg?v=2', (t) => { t.colorSpace = THREE.SRGBColorSpace; F.stage.dirty = true; }) })); video.addEventListener('playing', () => { screen.material.map = tex; }); screen.position.set(-15, 11, -44); group.add(screen); mesh(new THREE.BoxGeometry(33.4, 19.4, 1.2), std('#181c28', 0.45, 0.5), [-15, 11, -44.7], group); for (const x of [-26, -4]) mesh(new THREE.BoxGeometry(1.4, 6, 1.4), std('#181c28', 0.5, 0.5), [x, 0.5, -44.7], group);
  const cap = plate([['My trained agent playing, recorded']], { w: 22, h: 2, size: 0.95, px: 48 }); cap.position.set(-15, 21.9, -44); group.add(cap); SCORES.forEach(([x, v, t]) => { const p = plate([[String(v), 1.6, '#e6edf3'], [t, 0.72, '#c3cfdf']], { w: 8.6, h: 3.8, px: 48 }); p.position.set(x, bar(v) + 2.7, -39); group.add(p); });
  const W = { id: 'space-invaders', group, land, title: 'Learning to play Space Invaders', view: { from: [0, 37, 48], target: [0, 1, -12], wide: 2.15, tall: [0, 92, 98], low: [0, 0, -3] }, sky: { top: '#06060e', low: '#141330', key: '#dfe4ff', power: 2.0, from: [-20, 40, 24], hemi: 0.45, wall: 0.05, height: 6, rest: -92 } }, keys = new Set(); let G, auto = true;
  const COLS = F.small ? 4 : 6, SIDE = F.small ? 22 : 33; const fresh = (wave = 1, keep = null) => { const foes = []; for (let r = 0; r < 3; r++) for (let c = 0; c < COLS; c++) foes.push({ x: (c - (COLS - 1) / 2) * 10.6, z: -26 + r * 8.6, kind: r === 0 ? 1 : 0, dead: 0, jump: 0 }); G = { foes, dir: 1, tick: 0, beat: 0, pose: 0, x: 0, lives: keep?.lives ?? 3, score: keep?.score ?? 0, wave, shots: [], bombs: [], bits: [], cool: 0, over: false, hit: 0, t: 0 }; };
  fresh(); W.start = () => { fresh(); auto = true; if (!still) video.play().catch(() => {}); }; W.stop = () => { video.pause(); keys.clear(); };
  const alive = () => G.foes.filter((f) => !f.dead), burst = (x, z, col, n = 14) => { for (let i = 0; i < n; i++) G.bits.push({ x, y: 1, z, vx: (Math.random() - 0.5) * 16, vy: 6 + Math.random() * 12, vz: (Math.random() - 0.5) * 16, t: 1.2, col }); };
  const fire = () => { if (G.over || G.cool > 0 || G.shots.length > 2) return; G.shots.push({ x: G.x, z: 14 }); G.cool = 0.32; }; W.fire = fire;
  const take = () => { if (auto || G.over) { auto = false; fresh(); W.changed?.(); } };
  W.press = (k, on) => { take(); if (k === 'fire') { if (on) fire(); return; } if (on) keys.add(k); else keys.delete(k); F.stage.dirty = true; };
  W.key = (k, on) => { const q = { ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right', ' ': 'fire', ArrowUp: 'fire' }[k]; if (!q) return false; if (!on && auto) return false; W.press(q, on); return true; };
  W.cue = (p) => (p ? ['use', 'Move here and fire', { x: Math.max(-SIDE, Math.min(SIDE, p.x)), y: 0, z: G.z ?? 20 }, 1.6] : ['look']);
  W.tap = (p) => { take(); G.go = Math.max(-SIDE, Math.min(SIDE, p.x)); fire(); };
  const play = (dt) => {
    G.t += dt; G.cool -= dt; G.hit = Math.max(0, G.hit - dt); const foes = alive(); let d = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0); if (d) G.go = null;
    if (auto) { const danger = G.bombs.find((b) => Math.abs(b.x - G.x) < 4.6 && b.z > -6); const t = foes.reduce((a, f) => (!a || f.z > a.z || (f.z === a.z && Math.abs(f.x - G.x) < Math.abs(a.x - G.x)) ? f : a), null); d = danger ? (danger.x > G.x ? -1 : 1) : t ? Math.max(-1, Math.min(1, (t.x + G.dir * 2 - G.x) / 3)) : 0; if (t && Math.abs(t.x + G.dir * 2 - G.x) < 2.2) fire(); }
    else if (G.go != null) { d = Math.max(-1, Math.min(1, (G.go - G.x) / 2)); }
    G.x = Math.max(-SIDE, Math.min(SIDE, G.x + d * 26 * dt)); G.tick += dt; const pace = Math.max(0.12, (0.16 + foes.length * 0.032) / (1 + G.wave * 0.12));
    if (G.tick > pace && foes.length) { G.tick = 0; G.pose ^= 1; const edge = foes.some((f) => Math.abs(f.x + G.dir * 1.5) > SIDE - 1.5); foes.forEach((f) => { if (edge) f.z += 2.2; else f.x += G.dir * 1.5; f.jump = 1; }); if (edge) G.dir *= -1; if (Math.random() < 0.3 && G.bombs.length < 4) { const f = foes[Math.floor(Math.random() * foes.length)]; G.bombs.push({ x: f.x, z: f.z + 4 }); } if (foes.some((f) => f.z > 11)) lose(true); }
    for (const s of G.shots) { s.z -= 46 * dt; const f = foes.find((q) => !q.dead && Math.abs(q.x - s.x) < 4.4 && Math.abs(q.z - s.z) < 3.4); if (f) { f.dead = 1; s.z = -99; G.score += f.kind ? 30 : 10; burst(f.x, f.z, COL[f.kind], 22); } } G.shots = G.shots.filter((s) => s.z > -34);
    for (const b of G.bombs) { b.z += 17 * dt; if (Math.abs(b.x - G.x) < 4.2 && Math.abs(b.z - 17) < 2.4) { b.z = 99; lose(false); } } G.bombs = G.bombs.filter((b) => b.z < 22); if (!alive().length && !G.over) fresh(G.wave + 1, G);
  };
  const lose = (all) => { burst(G.x, 17, COL[1], 24); G.hit = 1; G.lives -= all ? 3 : 1; if (G.lives <= 0) { G.lives = 0; G.over = true; keys.clear(); if (auto) setTimeout(() => { if (auto) fresh(); }, 1500); W.changed?.(); } };
  W.update = (dt) => {
    if (!F.move && !G.over && !(still && auto)) play(dt); let n = 0; const put = (x, y, z, col, r = 0) => { if (n >= max) return; M.makeRotationX(r); M.setPosition(x, y, z); m.setMatrixAt(n, M); m.setColorAt(n, col); n++; };
    for (const f of G.foes) { if (f.dead) continue; f.jump = Math.max(0, f.jump - dt * 6); for (const [x, z] of POSES[f.kind][G.pose]) put(f.x + x, 0.75 + Math.sin(f.jump * Math.PI) * 0.8, f.z + z, COL[f.kind]); }
    if (!G.over) for (const [x, z] of HULL) put(G.x + x, 0.75, 17 + z, G.hit > 0 && (G.hit * 10) % 2 > 1 ? C.set('#ee5a47') : C.set('#ffc21a'));
    for (const b of G.bits) { b.t -= dt; b.vy -= 34 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.6) { b.y = 0.6; b.vy *= -0.4; b.vx *= 0.6; b.vz *= 0.6; } if (b.t > 0) put(b.x, b.y, b.z, b.col, b.t * 5); } G.bits = G.bits.filter((b) => b.t > 0);
    m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; for (const [im, list] of [[shots, G.shots], [bombs, G.bombs]]) { im.count = list.length; list.forEach((s, i) => im.setMatrixAt(i, M.makeTranslation(s.x, 0.8, s.z))); im.instanceMatrix.needsUpdate = true; } return !still || !auto;
  };
  W.idle = (dt) => W.update(dt);
  W.ui = () => ({
    kind: 'A small game built for this page', href: '#space-invaders', code: 'https://github.com/NileshRanjan404/deep-rl-space-invaders', hint: auto ? 'A script is playing. Take the cannon from it.' : G.over ? 'Game over.' : 'Left and right to move, space to fire.', text: auto ? 'The big screen shows my trained agent playing the real Atari game. The blocks are yours to play. Right now a short script is playing them, not my agent.' : G.over ? 'Game over. An agent starts out worse than this, playing at random, and learns only from the score.' : 'Left and right to move, space to fire. My agent had to work all of this out from the picture alone.',
    rows: [auto || G.over ? { buttons: [[G.over && !auto ? 'Play again' : 'Take over', () => { take(); W.changed(); }, 'main']] } : { pad: W.press, keys: ['left', 'fire', 'right'] }], read: () => [['Score here', String(G.score)], ['Lives', String(G.lives)], ['Wave', String(G.wave)], ['Player', auto ? 'script' : 'you']],
    note: 'The agent is a deep Q-network. It sees the last four frames, trains on four copies of the game at once and learns from stored past moves, for 1,000,000 steps. I trained it once, so another run could score differently. The towers are real averages per game: 684 over 100 games after training, 152 over 300 random games. *261 was measured during training. Scores here are not comparable.',
  });
  return F.add(W);
}
