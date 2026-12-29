// The object-seeking robot's world. The search, steering and stopping rules are the ones in my ROS 2 node.
import * as THREE from 'three';
import { still, snapshot } from '../lib/stage.js';
import { std, mesh, rgb, shade, bank, plate } from './field.js';

const FLOOR = rgb('#333d4d'), VW = 320, VH = 240, FOV = 1.06, U = 10, FAST = 3;
export const land = (x, z, b) => { const out = Math.max(Math.abs(x) - 36, Math.abs(z) - 29); if (out < 0) return [-0.04, shade(FLOOR, 0.94 + b.q * 0.12), 0]; return bank(out, x, z, z > 18 ? 0.3 : 0.9); };

function things() {
  const red = std('#c42e22', 0.45, 0.1), wood = std('#a8713f', 0.7), green = std('#2f7d3f', 0.8), clay = std('#b4603a', 0.8), white = std('#e8e8e4', 0.5), steel = std('#8f98a3', 0.3, 0.9), G = () => new THREE.Group(), cyl = (r, s, h, n = 28) => new THREE.CylinderGeometry(r, s, h, n);
  const hydrant = G(); mesh(cyl(1.3, 1.4, 0.4), red, [0, 0.2, 0], hydrant); mesh(cyl(0.9, 0.95, 4), red, [0, 2.3, 0], hydrant); mesh(cyl(1.15, 1.15, 0.35), red, [0, 4.3, 0], hydrant); mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), red, [0, 4.45, 0], hydrant); mesh(cyl(0.28, 0.28, 0.6, 6), steel, [0, 5.6, 0], hydrant); for (const s of [-1, 1]) { const c = mesh(cyl(0.48, 0.48, 0.7), red, [s * 1.15, 3.1, 0], hydrant); c.rotation.z = Math.PI / 2; } const f = mesh(cyl(0.62, 0.62, 0.7), red, [0, 2.9, 1.1], hydrant); f.rotation.x = Math.PI / 2; mesh(cyl(0.4, 0.4, 0.2, 6), steel, [0, 2.9, 1.5], hydrant).rotation.x = Math.PI / 2;
  const chair = G(); mesh(new THREE.BoxGeometry(4, 0.4, 4), wood, [0, 4.2, 0], chair); for (const x of [-1.7, 1.7]) { mesh(new THREE.BoxGeometry(0.4, 4.2, 0.4), wood, [x, 2.1, 1.7], chair); mesh(new THREE.BoxGeometry(0.4, 8.6, 0.4), wood, [x, 4.3, -1.7], chair); } for (const y of [6.2, 7.3, 8.3]) mesh(new THREE.BoxGeometry(3.2, 0.5, 0.25), wood, [0, y, -1.7], chair);
  const plant = G(); mesh(cyl(1.5, 1.05, 2.4), clay, [0, 1.2, 0], plant); for (let i = 0; i < 16; i++) { const a = i * 2.4, l = mesh(new THREE.ConeGeometry(0.42, 4.2, 5), green, [Math.cos(a) * 0.9, 4.0 + (i % 4) * 0.35, Math.sin(a) * 0.9], plant); l.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55); }
  const sign = G(); mesh(cyl(0.16, 0.16, 7, 12), steel, [0, 3.5, 0], sign); const o = mesh(cyl(1.9, 1.9, 0.18, 8), red, [0, 7.6, 0.2], sign); o.rotation.set(Math.PI / 2, Math.PI / 8, 0); const e = mesh(cyl(2.05, 2.05, 0.14, 8), white, [0, 7.6, 0.14], sign); e.rotation.set(Math.PI / 2, Math.PI / 8, 0); const s = plate([['STOP', 1.5, '#fff']], { w: 3.4, h: 1.6 }); s.position.set(0, 7.6, 0.32); s.castShadow = false; sign.add(s);
  const ball = G(); mesh(new THREE.SphereGeometry(1.2, 32, 20), std('#d9702a', 0.6), [0, 1.2, 0], ball); for (const r of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]]) { const t = mesh(new THREE.TorusGeometry(1.2, 0.035, 6, 48), std('#1c1512', 0.8), [0, 1.2, 0], ball); t.rotation.set(...r); }
  return { 'fire hydrant': [hydrant, 1.3, -20, -9], chair: [chair, 2.2, 22, -4], 'potted plant': [plant, 1.6, 6, -23], 'stop sign': [sign, 0.6, -25, 13], 'sports ball': [ball, 1.2, 19, 15] };
}
function robot() {
  const g = new THREE.Group(), dark = std('#1f2329', 0.55, 0.2), grey = std('#8a929e', 0.5, 0.3), wheels = []; for (const y of [0.75, 1.6, 2.45]) mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.16, 8), y === 1.6 ? grey : dark, [0, y, 0], g); for (let i = 0; i < 4; i++) mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 8), grey, [Math.cos(i * 1.57 + 0.78) * 1.1, 1.6, Math.sin(i * 1.57 + 0.78) * 1.1], g);
  for (const s of [-1, 1]) { const w = mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.4, 28).rotateX(Math.PI / 2), dark, [0, 0.66, s * 1.5], g); mesh(new THREE.BoxGeometry(0.9, 0.14, 0.42), grey, [0, 0, 0], w); wheels.push(w); } mesh(new THREE.SphereGeometry(0.25, 12, 8), grey, [-1.1, 0.25, 0], g); mesh(new THREE.BoxGeometry(0.35, 0.5, 1.7), dark, [1.25, 2.85, 0], g); for (const z of [-0.5, 0, 0.5]) { const l = mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16), grey, [1.45, 2.85, z], g); l.rotation.z = Math.PI / 2; } return { g, wheels };
}

export function seeker(F) {
  const group = new THREE.Group(), R = robot(), all = things(), { u } = F.blocks, boxes = {}; group.add(R.g); for (const [n, [o, , x, z]] of Object.entries(all)) { o.position.set(x, 0, z); o.rotation.y = Math.atan2(-x, -z); group.add(o); o.updateMatrixWorld(true); boxes[n] = new THREE.Box3().setFromObject(o); }
  const cam = new THREE.PerspectiveCamera((2 * Math.atan(Math.tan(FOV / 2) * (VH / VW)) * 180) / Math.PI, VW / VH, 0.1, 160); cam.position.set(1.5, 2.85, 0); cam.rotation.y = -Math.PI / 2; R.g.add(cam);
  const view = document.createElement('canvas'); view.width = VW; view.height = VH; view.setAttribute('role', 'img'); view.setAttribute('aria-label', "The robot's camera picture with a box around the object it found"); const pic = view.getContext('2d');
  const beamLine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 6).rotateZ(Math.PI / 2).translate(0.5, 0, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc21a').multiplyScalar(1.8), transparent: true, opacity: 0.8 })); beamLine.layers.set(1); group.add(beamLine);
  const W = { id: 'object-seeking-robot', group, land, title: 'Object-seeking robot', view: { from: [-6, 34, 46], target: [0, 0, 0], wide: 1.5, tall: [-4, 104, 84] }, want: null, depth: true, k: 0, sky: { top: '#070b12', low: '#141d2a', key: '#e6efff', power: 2.5, hemi: 0.6, wall: 0.1, height: 12 } }; let S, clock = 1, spun = 0;
  W.start = () => { u.depthOn.value = 0; S = { x: 0, z: 2, yaw: 0.4, state: 'idle', d: null, seen: null }; W.want = null; W.changed?.(); }; W.stop = () => { u.depthOn.value = 0; W.k = 0; }; W.start();
  const look = (n) => { const o = all[n], dx = o[2] - S.x, dz = o[3] - S.z, a = Math.atan2(-dz, dx) - S.yaw, e = Math.atan2(Math.sin(a), Math.cos(a)); return { e, d: (Math.hypot(dx, dz) - o[1] - 1.5) / U, in: Math.abs(e) < FOV / 2 - 0.05 }; };
  W.find = (n) => { W.want = n; S.state = 'search'; S.d = null; W.changed?.(); F.stage.dirty = true; };
  const under = (ray) => { let best = null; for (const [n, b] of Object.entries(boxes)) if (ray.ray.intersectBox(b.clone().expandByScalar(0.6), new THREE.Vector3())) best = n; return best; };
  W.cue = (p, ray) => { const n = under(ray); if (!n) return ['look']; const c = boxes[n].getCenter(new THREE.Vector3()), s = boxes[n].getSize(new THREE.Vector3()); return ['use', W.want === n ? `${look(n).d.toFixed(1)} m from the robot` : `Find the ${n}`, c.setY(0), Math.max(s.x, s.z) * 0.5 + 1.2]; };
  W.tap = (p, ray) => { const best = under(ray); if (best) W.find(best); }; W.grab = () => null;
  W.update = (dt) => {
    clock += dt; const t = dt * FAST; let v = 0, w = 0;
    if (W.want && !F.move && S.state !== 'done') {
      const q = look(W.want); if (!q.in) { S.state = 'search'; S.d = null; w = 0.3; } else { S.d = q.d; if (q.d > 0.8) { S.state = 'go'; v = 0.3; w = 0.5 * (Math.tan(q.e) / (2 * Math.tan(FOV / 2))) * 1; } else { S.state = 'done'; W.changed?.(); } }
    }
    S.yaw += w * t; S.x += Math.cos(S.yaw) * v * U * t; S.z -= Math.sin(S.yaw) * v * U * t; R.g.position.set(S.x, 0, S.z); R.g.rotation.y = S.yaw; R.wheels.forEach((o, i) => { o.rotation.z -= ((v * U + (i ? 1 : -1) * w * 1.5 * -1) * t) / 0.66; }); spun += Math.abs(w * t);
    const c = Math.cos(S.yaw), s = Math.sin(S.yaw); u.eye.value.set(S.x + c * 1.5, 2.85, S.z - s * 1.5, 0); u.look.value.set(c, -s, Math.cos(FOV / 2), 34); W.k += ((W.depth ? 1 : 0) - W.k) * (still ? 1 : 1 - Math.exp(-dt * 5)); u.depthOn.value = W.k;
    beamLine.visible = S.d != null; if (S.d != null) { const o = all[W.want], a = Math.atan2(-(o[3] - S.z), o[2] - S.x); beamLine.position.set(S.x + c * 1.5, 2.85, S.z - s * 1.5); beamLine.rotation.y = a; beamLine.scale.x = Math.max(0.1, S.d * U); } return v > 0 || w > 0 || Math.abs((W.depth ? 1 : 0) - W.k) > 0.01;
  };
  W.before = () => {
    if (clock < 1 / 12 || F.move) return; clock = 0; const keep = u.depthOn.value; u.depthOn.value = 0; cam.updateWorldMatrix(true, false); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); snapshot(F.stage.scene, cam, VW, VH, pic); u.depthOn.value = keep;
    if (W.want && S.d != null) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const b = boxes[W.want], p = new THREE.Vector3(); for (let i = 0; i < 8; i++) { p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(cam); const x = ((p.x + 1) / 2) * VW, y = ((1 - p.y) / 2) * VH; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      x0 = Math.max(2, x0); y0 = Math.max(2, y0); x1 = Math.min(VW - 2, x1); y1 = Math.min(VH - 2, y1); pic.strokeStyle = '#ffd43b'; pic.lineWidth = 2.5; pic.strokeRect(x0, y0, x1 - x0, y1 - y0); { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; pic.fillStyle = '#0b0f17'; pic.fillRect(cx - 5, cy - 5, 10, 10); pic.fillStyle = '#6fd3a2'; pic.fillRect(cx - 3.5, cy - 3.5, 7, 7); } pic.font = '600 14px -apple-system, "Segoe UI", sans-serif'; const t = `${W.want}  ${S.d.toFixed(2)} m`, w = pic.measureText(t).width + 12, ty = y0 > 24 ? y0 - 22 : y0 + 2; pic.fillStyle = '#ffd43b'; pic.fillRect(x0, ty, w, 21); pic.fillStyle = '#0b0f17'; pic.fillText(t, x0 + 6, ty + 15.5); }
  };
  const says = () => ({ idle: 'Pick something for it to find.', search: `Turning on the spot until the ${W.want} comes into view.`, go: `Found the ${W.want}. Driving towards it and keeping it in the middle of the picture.`, done: `Mission completed: stopped ${S.d?.toFixed(2)} m from the ${W.want}.` })[S.state];
  W.ui = () => ({
    kind: 'Browser simulation of a simulated robot', href: '#object-seeking-robot', code: 'https://github.com/NileshRanjan404/yolov8-object-seeking-robot', hint: 'Name an object, and the robot looks for it and drives up to it.', text: 'Name an object, or click it. The robot turns until it sees it, measures the distance and drives up to it. The colours on the floor are its depth camera: yellow is near, blue is far.',
    rows: [{ choices: Object.keys(all), value: W.want, on: (n) => W.find(n) }, { figure: view, caption: 'What its camera sees. It measures depth at the green dot, the middle of the box' }, { buttons: [[W.depth ? 'Hide depth' : 'Show depth', () => { W.depth = !W.depth; W.changed(); }], ['Start over', W.start]] }, { say: says }],
    read: () => [['Distance', S.d == null ? 'not seen' : `${S.d.toFixed(2)} m`], ['Stops at', '0.80 m']], note: 'In the project, YOLOv8 finds the object. Here the page already knows what each object is. My code takes the middle value of 5 × 5 depth pixels there. The search, steering and stopping rules match it too. Shown at three times the speed, and far quicker than the real thing: in my recorded run, detection managed about one picture every two seconds, so that robot reacts late.',
  });
  F.add(W); W.update(0.01); u.depthOn.value = 0; W.k = 0; return W;
}
