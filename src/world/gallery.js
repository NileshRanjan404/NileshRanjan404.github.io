// The real robot: photographs and recordings on big screens. Every picture says whether it shows hardware or a simulation.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { std, mesh, rgb, shade, bank, plate } from './field.js';

const FLOOR = rgb('#2a323f'), DARK = rgb('#171d28');
const SHOWS = [
  { id: 'front', name: 'Front', file: 'robot-front.jpg', kind: 'Real robot', text: 'Front of the real robot, with the webcam below the LiDAR.', at: [-20.5, 5.6, 0], w: 11.4, h: 10.26, turn: 0.22 },
  { id: 'top', name: 'Top', file: 'robot-top.jpg', kind: 'Real robot', text: 'From above: the LiDAR, the Arduino and the wiring.', at: [-7, 5.6, -3], w: 11.4, h: 10.26, turn: 0.07 },
  { id: 'back', name: 'Back', file: 'robot-side.jpg', kind: 'Real robot', text: 'The back, with the motor driver and its heatsink.', at: [7, 5.6, -3], w: 11.4, h: 10.26, turn: -0.07 },
  { id: 'steering', name: 'Steering', file: 'robot-steering.jpg', kind: 'Real robot', text: 'The red 3D-printed steering linkage on the workbench.', at: [20.5, 5.6, 0], w: 11.4, h: 10.26, turn: -0.22 },
  { id: 'follow', name: 'Ball following', file: 'ball-follower.jpg', video: 'ball-follower.mp4', kind: 'Real robot', text: 'The real robot following a yellow ball carried by an RC car. Short clips of real runs.', link: '#ball-following-robot', at: [0, 22.5, -27], w: 24, h: 12 },
  { id: 'terrarover', name: 'TerraROVER', file: 'terrarover.jpg', video: 'terrarover.mp4', kind: 'Gazebo simulation', text: 'The simulated rover driving to a goal, with its map and front camera.', link: '#terrarover', at: [-25, 19.5, -22], w: 21, h: 10.5, turn: 0.35 },
  { id: 'arm', name: 'Arm and patrol', file: 'rover-arm.jpg', video: 'rover-arm.mp4', kind: 'Simulation', text: 'A simulated arm reaching for a target, then a rover patrolling a mapped house.', link: '#rover-arm', at: [25, 19.5, -22], w: 21, h: 11.8, turn: -0.35 },
  { id: 'yolo', name: 'Object search', file: 'yolo.jpg', video: 'yolo.mp4', kind: 'Gazebo simulation', text: 'The robot’s camera view as it finds a fire hydrant and drives up to it.', link: '#object-seeking-robot', at: [-39, 11, -4], w: 17, h: 9.6, turn: 0.85 },
  { id: 'invaders', name: 'Space Invaders', file: 'space-invaders.jpg?v=2', video: 'space-invaders.mp4?v=2', kind: 'Atari game', text: 'The trained agent playing Space Invaders.', link: '#space-invaders', at: [39, 11, -4], w: 17, h: 9.6, turn: -0.85 },
];
export const land = (x, z, b) => {
  if (Math.abs(x) < 40 && z > -14 && z < 35) return [-0.04, shade(FLOOR, 0.94 + b.q * 0.12), 0];
  if (Math.abs(x) < 38 && z <= -14 && z > -32) return [Math.floor((-14 - z) / 6) * 3 + 2.5, shade(DARK, 1.2 + b.q * 0.1), 0];
  const out = Math.max(Math.abs(x) - 40, -32 - z, z - 35); return bank(out, x, z, z > 20 ? 0.3 : 0.9);
};
export function gallery(F) {
  const group = new THREE.Group(), frame = std('#1a1f29', 0.45, 0.5), steel = std('#7f8996', 0.3, 0.9), load = new THREE.TextureLoader(), boards = {};
  for (const s of SHOWS) {
    const g = new THREE.Group(); g.position.set(...s.at); g.rotation.y = s.turn ?? 0; group.add(g); mesh(new THREE.BoxGeometry(s.w + 0.9, s.h + 0.9, 0.5), frame, [0, 0, -0.32], g); for (const x of [-0.32, 0.32]) mesh(new THREE.BoxGeometry(0.45, s.at[1] + 6, 0.45), steel, [x * s.w, -(s.at[1] + 6) / 2, -0.6], g);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ color: '#1b2230' })); m.userData.id = s.id; g.add(m); boards[s.id] = { s, g, m };
    const t = plate([[s.kind, 1, s.kind === 'Real robot' ? '#ffd43b' : '#a9b9d0']], { w: 9, h: 1, px: 56, size: 0.72 }); t.position.set(0, s.h / 2 + 1.05, 0.1); g.add(t);
  }
  const fill = () => { if (fill.done) return; fill.done = true; for (const { s, m } of Object.values(boards)) load.load(`assets/${s.file}`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.material.map = t; m.material.color.setScalar(0.92); m.material.needsUpdate = true; F.stage.dirty = true; }); };
  const W = { id: 'real-robot', group, land, title: 'The real robot', on: null, view: { from: [0, 21, 47], target: [0, 9.5, -8], wide: 1.95, tall: [0, 44, 118], low: [0, 9, -8] }, sky: { top: '#06080d', low: '#131a26', key: '#f2f5ff', power: 2.3, from: [-20, 36, 30], hemi: 0.6, wall: 0.1, height: 12 } }; let live = null;
  const play = (b) => { live?.v.pause(); live = null; if (!b?.s.video) return; b.v ??= Object.assign(document.createElement('video'), { src: `assets/${b.s.video}`, muted: true, loop: true, playsInline: true }); const { v } = b; b.t ??= Object.assign(new THREE.VideoTexture(v), { colorSpace: THREE.SRGBColorSpace }); v.addEventListener('playing', () => { b.m.material.map = b.t; b.m.material.needsUpdate = true; }, { once: true }); v.play().catch(() => {}); live = b; };
  W.go = (id) => {
    const b = boards[id], s = F.stage; if (!b || W.on === id) { W.on = null; play(null); F.home(); W.changed?.(); return; } W.on = id; play(b); const n = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), b.s.turn ?? 0), w = s.host.clientWidth, h = s.host.clientHeight, a = (w > 900 ? w - 400 : w) / (w > 900 ? h : h * 0.55), d = Math.max(b.s.h * 1.25, (b.s.w * 1.2) / a) / (2 * Math.tan((s.camera.fov * Math.PI) / 360)), at = new THREE.Vector3(...b.s.at);
    s.controls.minDistance = 8; s.touched = true; s.look(at.clone().add(n.multiplyScalar(d * (w > 900 ? 1 : 1.75))).add(new THREE.Vector3(0, 1.5, 0)), at, 1.3); W.changed?.();
  };
  W.idle = fill; W.start = () => { fill(); W.on = null; }; W.stop = () => { play(null); W.on = null; }; W.update = () => !!live && !still;
  const hit = (ray) => ray.intersectObjects(Object.values(boards).map((b) => b.m))[0]?.object.userData.id; W.tap = (p, ray) => { const id = hit(ray); if (id) W.go(id); }; W.grab = () => null; W.high = true;
  let lit = null; const light = (id) => { if (id === lit) return; if (lit) boards[lit].m.material.color.setScalar(0.92); if (id) boards[id].m.material.color.setScalar(1.2); lit = id; F.stage.dirty = true; };
  W.cue = (p, ray) => { const id = hit(ray) ?? null; light(id); return id ? ['use', W.on === id ? 'Step back' : boards[id].s.video ? 'Walk up and play it' : 'Walk up to it'] : ['look']; };
  W.ui = () => { const s = W.on && boards[W.on].s; return {
    kind: s ? s.kind : 'Photos and recordings', hint: s ? s.text : 'Photos and films of the robot I built, beside recordings of my simulations. Pick one to walk up to it.', href: s?.link, code: 'https://github.com/NileshRanjan404/obstacle-avoidance-target-following',
    rows: [{ choices: SHOWS.map((q) => q.name), label: 'Picture to look at', value: s?.name, on: (n) => W.go(SHOWS.find((q) => q.name === n).id) }], text: 'I built the ball-following robot. The other recordings show simulations or a game, and each screen says which.', note: '',
  }; };
  return F.add(W);
}
