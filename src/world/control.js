// The control room's map: the whole facility on one floor, each place as a small model on its own plinth.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { buildRover, compact } from '../models/rover.js';
import { rgb, shade, bank } from './field.js';
import { model } from './model.js';

const FLOOR = rgb('#2c333d'), PLOTS = [['rover-arm', 'Arm control', -27, -26], ['object-seeking-robot', 'Object search', 27, -26], ['terrarover', 'TerraROVER', -27, 0], ['arena', 'Test arena', 0, 0], ['space-invaders', 'Space Invaders', 27, 0], ['eureka-lite', 'Eureka-lite', -27, 26], ['real-robot', 'The real robot', 27, 26]];
const land = (x, z, b) => { const out = Math.max(Math.abs(x) - 44, -40 - z, z - 38); return out <= 0 ? [-0.04, shade(FLOOR, 0.94 + b.q * 0.12), 0] : bank(out, x, z, z > 30 ? 0.3 : 0.8); };
export function control(F, cad, enter) {
  const group = new THREE.Group(), rover = compact(buildRover(cad)); rover.root.scale.setScalar(2.6); rover.root.position.set(0, 1.2, -26); rover.root.rotation.y = -1.9; group.add(rover.root, model(PLOTS, [0, 26]));
  const at = Object.fromEntries([...PLOTS.map(([id, , x, z]) => [id, [x - 8, 2.6, z + 9]]), ['lab', [-6, 2, 34]]].map(([id, p]) => { const o = new THREE.Object3D(); o.position.set(...p); group.add(o); return [id, o]; }));
  const spots = F.spots([...PLOTS.map(([id, name]) => ({ id, name, label: true })), { id: 'lab', name: 'The lab', label: true }], (id) => at[id], enter); let t = 0; spots.el.classList.add('map');
  const W = { id: 'control', group, land, spots, title: 'Nilesh Ranjan Bharti', view: { from: [0, 74, 62], target: [0, 0, 0], wide: 1.75, tall: [0, 290, 132], low: [0, 0, 0] }, sky: { top: '#05070c', low: '#0d131d', power: 3.6, hemi: 0.8, wall: 0.05, height: 13 } };
  W.start = () => { spots.el.hidden = false; }; W.stop = () => { spots.el.hidden = true; }; W.update = (dt) => { if (still) return false; t += dt; rover.pose(Math.sin(t * 0.6) * 9, 0); return true; };
  const under = (p) => p && PLOTS.find(([, , x, z]) => Math.abs(p.x - x) < 11 && Math.abs(p.z - z) < 11);
  W.cue = (p) => { const o = under(p); return o ? ['use', `Go to ${o[1]}`, { x: o[2], y: 0.6, z: o[3] }, 16.4, true] : ['look']; }; W.tap = (p) => { const o = under(p); if (o) enter(o[0]); };
  W.ui = () => ({
    kind: 'Control room', hint: 'I’m a second-year B.Tech. student at IIT Bombay, in Metallurgical Engineering and Materials Science with a minor in Electrical Engineering. I build robots and the software that drives them.',
    rows: [{ list: ['Planning and control', 'State estimation and sensor fusion', 'Robot perception', 'Reinforcement learning, from simulation to real robots'], title: 'What I’m most interested in' },
      { links: [['Message me on LinkedIn', 'https://www.linkedin.com/in/nilesh-ranjan-bharti-792163369/', 'main'], ['GitHub', 'https://github.com/NileshRanjan404'], ['25b2498@iitb.ac.in', 'mailto:25b2498@iitb.ac.in'], ['All six projects, written out', '#/text']] },
      { list: ['ROS 2, Nav2, RTAB-Map and Gazebo', 'Python, C++ and OpenCV', 'PyTorch, Stable-Baselines3 and MuJoCo', 'Fusion 360, Raspberry Pi and Arduino'], title: 'What I’ve built with' }],
    note: '', text: 'The floor is a model of the land outside, with every place where it really stands. Pick one and the robot takes you there.',
  });
  return F.add(W);
}
