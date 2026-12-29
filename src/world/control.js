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
import { land as gallery } from './gallery.js';

const DARK = rgb('#263042'), PLOTS = [['rover-arm', 'Arm control', -27, -26, arm], ['object-seeking-robot', 'Object search', 27, -26, seeker], ['terrarover', 'TerraROVER', -27, 0, mars], ['arena', 'Test arena', 0, 0, lands.avoid], ['space-invaders', 'Space Invaders', 27, 0, arcade], ['eureka-lite', 'Eureka-lite', -27, 26, hopper], ['real-robot', 'The real robot', 27, 26, gallery]], K = 4.2;
const land = (x, z, b) => {
  for (const [, , cx, cz, f] of PLOTS) { const dx = x - cx, dz = z - cz; if (Math.max(Math.abs(dx), Math.abs(dz)) < 10.5) { const [h, c, g = 0] = f(dx * K, dz * K, b); return [2.2 + Math.max(-2, h * 0.42), shade(c, 1.7), g * 0.4]; } }
  if (Math.abs(x) < 7 && Math.abs(z - 27) < 6) return [5 + b.r * 0.5, shade(DARK, 1.7), b.q > 0.85 ? 0.7 : 0]; if (Math.hypot(x, z + 26) < 8) return [1.2, shade(DARK, 1.6), 0]; if (Math.abs(x) < 42 && Math.abs(z) < 40) { const road = Math.min(Math.abs(Math.abs(x) - 13.5), Math.abs(Math.abs(z) - 13)); if (road < 1.6) return [-0.1, shade(DARK, 0.9), b.w + b.d === 4 && b.q > 0.5 ? 0.5 : 0]; } return [-0.2 - b.r * 1.1 - noise(x * 0.09, z * 0.09) * 1.4 + step(40, 80, Math.hypot(x, z)) * b.r * 12, shade(DARK, 0.6 + b.q * 0.8), b.q > 0.9 && b.w + b.d === 4 ? 0.9 : 0];
};
export function control(F, cad, enter) {
  const group = new THREE.Group(), rover = buildRover(cad); rover.root.scale.setScalar(2.6); rover.root.position.set(0, 1.2, -26); rover.root.rotation.y = -1.9; group.add(rover.root);
  const at = Object.fromEntries([...PLOTS.map(([id, , x, z]) => [id, [x, 8, z]]), ['lab', [0, 9, 26]]].map(([id, p]) => { const o = new THREE.Object3D(); o.position.set(...p); group.add(o); return [id, o]; }));
  const spots = F.spots([...PLOTS.map(([id, name]) => ({ id, name, label: true })), { id: 'lab', name: 'The lab', label: true }], (id) => at[id], enter); let t = 0;
  const W = { id: 'control', group, land, spots, title: 'Nilesh Ranjan Bharti', view: { from: [0, 74, 62], target: [0, 0, 0], wide: 1.75, tall: [14, 232, 112], low: [14, 0, 0] }, sky: { top: '#05070c', low: '#0d131d', power: 3.6, hemi: 1.0, wall: 0.7, height: 13 } };
  W.start = () => { spots.el.hidden = false; }; W.stop = () => { spots.el.hidden = true; }; W.update = (dt) => { if (still) return false; t += dt; rover.pose(Math.sin(t * 0.6) * 9, 0); return true; };
  W.ui = () => ({
    kind: 'Control room', hint: 'I’m a second-year B.Tech. student at IIT Bombay, in Metallurgical Engineering and Materials Science with a minor in Electrical Engineering. I build robots and the software that drives them.',
    rows: [{ list: ['Planning and control', 'State estimation and sensor fusion', 'Robot perception', 'Reinforcement learning, from simulation to real robots'], title: 'What I’m most interested in' },
      { links: [['Message me on LinkedIn', 'https://www.linkedin.com/in/nilesh-ranjan-bharti-792163369/', 'main'], ['GitHub', 'https://github.com/NileshRanjan404'], ['25b2498@iitb.ac.in', 'mailto:25b2498@iitb.ac.in'], ['All six projects, written out', '#/text']] },
      { list: ['ROS 2, Nav2, RTAB-Map and Gazebo', 'Python, C++ and OpenCV', 'PyTorch, Stable-Baselines3 and MuJoCo', 'Fusion 360, Raspberry Pi and Arduino'], title: 'What I’ve built with' }],
    note: '', text: 'The floor is a model of the land outside, with every place where it really stands. Pick one and the robot takes you there.',
  });
  return F.add(W);
}
