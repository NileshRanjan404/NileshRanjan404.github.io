// The control room's map: the whole facility on one floor, each world standing in miniature on its own plot.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { buildRover } from '../models/rover.js';
import { rgb, shade, noise, step } from './field.js';
import { lands } from './arena.js';
import { land as mars } from './mars.js';
import { land as arm } from './arm.js';
import { land as arcade } from './arcade.js';
import { land as seeker } from './seeker.js';
import { land as hopper } from './hopper.js';

const DARK = rgb('#263042'), PLOTS = [['arena', 'Test arena', -34, 2, lands.avoid], ['terrarover', 'TerraROVER', -21, -24, mars], ['rover-arm', 'Arm control', 8, -28, arm], ['space-invaders', 'Space Invaders', 34, -16, arcade], ['object-seeking-robot', 'Object search', 32, 12, seeker], ['eureka-lite', 'Eureka-lite', -8, 20, hopper]], K = 4.2;
const land = (x, z, b) => {
  for (const [, , cx, cz, f] of PLOTS) { const dx = x - cx, dz = z - cz; if (Math.max(Math.abs(dx), Math.abs(dz)) < 10.5) { const [h, c, g = 0] = f(dx * K, dz * K, b); return [2.2 + Math.max(-2, h * 0.42), shade(c, 1.25), g * 0.4]; } }
  const r = Math.hypot(x - 4, z + 4); if (r < 7.5) return [1.2, shade(DARK, 1.6), 0]; return [-0.2 - b.r * 1.1 - noise(x * 0.09, z * 0.09) * 1.4 + step(40, 80, Math.hypot(x, z)) * b.r * 12, shade(DARK, 0.6 + b.q * 0.8), b.q > 0.9 && b.w + b.d === 4 ? 0.9 : 0];
};
export function control(F, cad, enter) {
  const group = new THREE.Group(), rover = buildRover(cad); rover.root.scale.setScalar(2.6); rover.root.position.set(2, 1.2, -4); rover.root.rotation.y = -1.9; group.add(rover.root);
  const at = Object.fromEntries([...PLOTS.map(([id, , x, z]) => [id, [x, 8, z]]), ['lab', [4, 7.5, -4]]].map(([id, p]) => { const o = new THREE.Object3D(); o.position.set(...p); group.add(o); return [id, o]; }));
  const spots = F.spots([...PLOTS.map(([id, name]) => ({ id, name, label: true })), { id: 'lab', name: 'The lab', label: true }], (id) => at[id], enter); let t = 0;
  const W = { id: 'control', group, land, spots, title: 'Nilesh Ranjan Bharti', view: { from: [-4, 56, 50], target: [1, 0, -4], wide: 2.25, tall: [6, 196, 98], low: [6, 0, -2] }, sky: { top: '#05070c', low: '#0d131d', power: 2.4, hemi: 0.55, wall: 0.4, height: 13 } };
  W.start = () => { spots.el.hidden = false; }; W.stop = () => { spots.el.hidden = true; }; W.update = (dt) => { if (still) return false; t += dt; rover.pose(Math.sin(t * 0.6) * 9, 0); return true; };
  W.ui = () => ({
    kind: 'Control room', text: 'I’m a second-year B.Tech. student at IIT Bombay, in Metallurgical Engineering and Materials Science with a minor in Electrical Engineering. I build robots and the software that drives them.',
    rows: [{ list: ['Planning and control', 'State estimation and sensor fusion', 'Robot perception', 'Reinforcement learning, from simulation to real robots'], title: 'What I’m most interested in' }, { links: [['Message me on LinkedIn', 'https://www.linkedin.com/in/nilesh-ranjan-bharti-792163369/', 'main'], ['GitHub', 'https://github.com/NileshRanjan404'], ['25b2498@iitb.ac.in', 'mailto:25b2498@iitb.ac.in']] }],
    note: 'The floor is a map of this site. Pick a place to go there.',
  });
  return F.add(W);
}
