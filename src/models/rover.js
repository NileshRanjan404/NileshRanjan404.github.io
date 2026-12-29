// The ball-following robot. Plates, printed parts, wheels and servo are the real CAD (see tools/).
// Boards, LiDAR, camera, motor, battery and the tyre tread are stand-ins made from photos and the README (details.js).
// 1 unit = 10 cm, x forward, y up, z to the robot's right, origin under the rear axle.
import * as THREE from 'three';
import { pull } from '../lib/progress.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { fittings } from './fittings.js';
import { tyre, board, perf, cooler, pill } from './details.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

let cad;
export function loadCad(url) {
  cad ??= pull(url).then((u) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(u)).then((g) => {
    const parts = {};
    g.scene.traverse((o) => { if (o.isMesh) { let n = o; while (n && !n.name) n = n.parent; o.updateWorldMatrix(true, false); parts[o.name || n.name] = { geometry: o.geometry, matrix: o.matrixWorld.clone() }; } });
    // Printed and cut parts have sharp edges, so flat faces must not be shaded round their corners.
    for (const p of Object.values(parts)) { p.geometry = toCreasedNormals(p.geometry, 0.5); p.geometry.computeBoundingBox(); }
    return parts;
  });
  return cad;
}

const std = (color, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
let maps; const pic = (k) => (maps ??= { green: board('#17603a', '#2b8a55', { seed: 7, chips: 4 }), blue: board('#0d3f86', '#2c69bd', { seed: 21, chips: 5 }), power: board('#0e3f80', '#2f6fc0', { seed: 63, chips: 2, pads: 0 }), perf: perf(), cooler: cooler() })[k];
const textured = (k, roughness, metalness = 0) => { const m = std('#ffffff', roughness, metalness); m.map = pic(k); return m; };
const lamp = (c) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.5) });   // the small lights on the boards
const LOOK = {
  acrylic: () => new THREE.MeshPhysicalMaterial({ color: '#0b0c0f', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.06, envMapIntensity: 0.6, specularIntensity: 0.5 }),
  red: () => std('#b3161f', 0.52), grey: () => std('#5d6269', 0.72), rim: () => std('#d3d0c8', 0.48), rubber: () => { const m = std('#191a1c', 0.86); m.envMapIntensity = 0.5; return m; },
  port: () => std('#7d838a', 0.6, 0.6), steel: () => std('#a9aeb5', 0.42, 1), screw: () => std('#8f949b', 0.5, 0.9), dark: () => std('#33363c', 0.5), cool: () => textured('cooler', 0.4, 0.5), black: () => std('#141518', 0.5), gloss: () => new THREE.MeshPhysicalMaterial({ color: '#08090b', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05 }),
  pcbBlue: () => textured('blue', 0.42), pcbPower: () => textured('power', 0.42), pcbGreen: () => textured('green', 0.42), perf: () => textured('perf', 0.78), orange: () => std('#e2521d', 0.45), gold: () => std('#d8a93a', 0.35, 1),
  white: () => std('#e8e8e4', 0.5), green: () => std('#48a05a', 0.55), loom: () => { const m = std('#ffffff', 0.46); m.vertexColors = true; return m; }, blueBlock: () => std('#2a63b8', 0.5), plug: () => std('#2c5fd0', 0.35), xt: () => std('#e0a81c', 0.45), tie: () => std('#d6dc2a', 0.5), label: () => std('#17181c', 0.4),
  ledGreen: () => lamp('#4dff7c'), ledRed: () => lamp('#ff4b3a'), lens: () => new THREE.MeshPhysicalMaterial({ color: '#0a1020', roughness: 0.05, clearcoat: 1 }),
};

// Where each part moves in the exploded view.
const APART = {
  lidar: [0, 2.32, 0], pi: [0, 0.86, 0], arduino: [0, 1.32, 0], chassis: [0, 0, 0], camera: [1.15, 0, 0], steering: [0.95, 0, 0],
  battery: [0, 0, 2.05], motor: [0, -0.8, 0], driver: [-1.4, 0, 0], wheels: [0, 0, 0],
};
// The order in which it comes apart: from the top down, and the drive last.
const ORDER = ['lidar', 'camera', 'pi', 'arduino', 'wheels', 'steering', 'driver', 'battery', 'motor', 'chassis'];

export function buildRover(parts) {
  const root = new THREE.Group(), groups = {}, spinners = [], pivots = [];
  for (const id of Object.keys(APART)) {
    const g = (groups[id] = new THREE.Group());
    g.userData = { id, apart: new THREE.Vector3(...APART[id]), look: {}, ghost: 0, glow: 0 };
    root.add(g);
  }
  // One material per part and look, so that parts can be highlighted or faded on their own.
  const mat = (id, look) => (groups[id].userData.look[look] ??= LOOK[look]());
  const add = (id, geometry, look, parent = groups[id]) => {
    const m = new THREE.Mesh(geometry, mat(id, look));
    m.castShadow = m.receiveShadow = true; m.userData.part = id;
    parent.add(m);
    return m;
  };
  const real = (id, name, look, parent) => { const m = add(id, parts[name].geometry, look, parent); parts[name].matrix.decompose(m.position, m.quaternion, m.scale); return m; };
  const box = (id, look, s, p, parent) => { const m = add(id, new THREE.BoxGeometry(...s), look, parent); m.position.set(...p); return m; };
  const rounded = (id, look, s, r, p) => { const m = add(id, new RoundedBoxGeometry(...s, 3, r), look); m.position.set(...p); return m; };
  const rod = (id, look, r, l, p, axis = 'y', n = 20, parent) => {
    const m = add(id, new THREE.CylinderGeometry(r, r, l, n), look, parent); m.position.set(...p);
    if (axis === 'z') m.rotation.x = Math.PI / 2; if (axis === 'x') m.rotation.z = Math.PI / 2;
    return m;
  };
  // Every wire of a part is one coloured mesh.
  const wire = (id, colour, r, pts, n = 0) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), g = new THREE.TubeGeometry(curve, n || Math.ceil(curve.getLength() * 34), r, r < 0.012 ? 5 : 8);
    const c = new THREE.Color(colour), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return add(id, g, 'loom');
  };
  const ring = (id, look, r, t, p, parent, turn = 0) => { const m = add(id, new THREE.TorusGeometry(r, t, 8, 26), look, parent); m.position.set(...p); m.rotation.y = turn; return m; };
  // A cable tie: the loop, its lock and the loose end.
  const tie = (id, p, r, axis = 'x', lean = 0.4) => { const m = ring(id, 'tie', r, 0.009, p, undefined, Math.PI / 2); m.scale.z = 2; box(id, 'tie', [0.035, 0.03, 0.03], [p[0], p[1] + r, p[2]]); const e = box(id, 'tie', [0.022, 0.006, 0.17], [p[0], p[1] + r + 0.05, p[2] + lean * 0.09]); e.rotation.x = -lean; };

  // chassis: three laser-cut plates, printed motor clamps and metal standoffs
  const plates = ['plate_base', 'plate_mid', 'plate_lidar'].map((n) => real('chassis', n, 'acrylic'));
  real('chassis', 'clamp_left', 'grey'); real('chassis', 'clamp_right', 'grey');
  const low = [[-0.405, 0.65], [-0.405, -0.65]].map(([x, z]) => rod('chassis', 'steel', 0.03, 0.57, [x, 0.335, z]));
  const high = [[1.295, 0.57], [1.295, -0.57], [0.395, 0.57], [0.395, -0.57]].map(([x, z]) => rod('chassis', 'steel', 0.032, 0.46, [x, 0.9, z]));
  plates[1].userData.lift = 0.46; plates[2].userData.lift = 1.62; high.forEach((m) => { m.userData.lift = 1.12; }); low.forEach((m) => { m.userData.lift = 0.2; });

  // pan-head screws on the plates, where the standoffs hold them
  const topped = [[1.295, 0.57], [1.295, -0.57], [0.395, 0.57], [0.395, -0.57]].map(([x, z]) => { const a = rod('chassis', 'screw', 0.052, 0.034, [x, 1.187, z], 'y', 18), b = box('chassis', 'dark', [0.074, 0.006, 0.014], [x, 1.206, z]); b.rotation.y = x * 7 + z; return [a, b]; }).flat(); topped.forEach((m) => { m.userData.lift = 1.84; });

  // LiDAR
  rod('lidar', 'black', 0.4, 0.05, [0.845, 1.195, 0], 'y', 48); rod('lidar', 'gloss', 0.392, 0.07, [0.845, 1.252, 0], 'y', 64); rod('lidar', 'dark', 0.36, 0.02, [0.845, 1.296, 0], 'y', 48); rod('lidar', 'gloss', 0.38, 0.256, [0.845, 1.432, 0], 'y', 64);
  rod('lidar', 'black', 0.372, 0.03, [0.845, 1.575, 0], 'y', 64); rod('lidar', 'white', 0.13, 0.006, [0.845, 1.593, 0], 'y', 40);

  // camera
  rounded('camera', 'gloss', [0.2, 0.31, 0.74], 0.099, [1.9, 0.92, 0]); { const f = add('camera', pill(0.62, 0.22, 0.012), 'dark'); f.rotation.y = Math.PI / 2; f.position.set(1.995, 0.92, 0); for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) rod('camera', 'black', 0.007, 0.004, [2.018, 0.9 + a * 0.02, -0.05 - b * 0.02], 'x', 8); } box('camera', 'black', [0.3, 0.1, 0.3], [1.8, 0.75, 0]);
  rod('camera', 'gloss', 0.088, 0.03, [2.014, 0.92, 0.14], 'x', 32); rod('camera', 'black', 0.066, 0.02, [2.026, 0.92, 0.14], 'x', 32); rod('camera', 'lens', 0.046, 0.02, [2.032, 0.92, 0.14], 'x', 24);

  // Raspberry Pi 5 under the LiDAR plate, Arduino GIGA on the perfboard behind it
  box('pi', 'pcbGreen', [0.85, 0.016, 0.56], [0.86, 0.76, 0]);
  for (const [z, h] of [[-0.19, 0.135], [0.0, 0.16], [0.18, 0.16]]) box('pi', 'port', [0.21, h, 0.15], [1.22, 0.768 + h / 2, z]);
  box('pi', 'cool', [0.44, 0.07, 0.4], [0.78, 0.815, -0.06]); box('pi', 'black', [0.5, 0.085, 0.05], [0.74, 0.81, 0.245]);
  box('arduino', 'perf', [1.0, 0.016, 1.25], [-0.02, 0.73, 0]);
  box('arduino', 'pcbBlue', [0.53, 0.016, 1.01], [0.08, 0.86, -0.06]);
  for (const x of [-0.16, 0.32]) box('arduino', 'black', [0.05, 0.085, 0.86], [x, 0.91, -0.04]);
  box('arduino', 'pcbBlue', [0.55, 0.014, 0.92], [0.08, 0.96, -0.04]);
  box('arduino', 'black', [0.14, 0.02, 0.14], [0.08, 0.88, 0.05]); box('arduino', 'steel', [0.09, 0.05, 0.09], [0.0, 0.89, -0.5]);
  // the step-down converter belongs with the power parts
  box('battery', 'pcbPower', [0.22, 0.016, 0.5], [-0.38, 0.77, -0.3]);

  // battery, motor, driver
  rounded('battery', 'orange', [0.4, 0.36, 0.74], 0.06, [0.73, 0.25, 0]);
  rod('motor', 'black', 0.165, 0.46, [0, 0.337, 0], 'z', 32); for (const z of [-0.16, 0.16]) rod('motor', 'dark', 0.172, 0.03, [0, 0.337, z], 'z', 32); rod('motor', 'steel', 0.178, 0.5, [0, 0.337, 0.5], 'z', 32); rod('motor', 'steel', 0.178, 0.5, [0, 0.337, -0.5], 'z', 32);
  rod('motor', 'steel', 0.04, 2.3, [0, 0.337, 0], 'z');
  box('driver', 'pcbPower', [0.42, 0.016, 0.48], [-0.63, 0.36, 0]);
  for (let i = 0; i < 7; i++) box('driver', 'black', [0.42, 0.17, 0.018], [-0.63, 0.262, -0.21 + i * 0.07]);

  // steering: servo, links and the two printed knuckles
  const servo = new THREE.Group(); servo.position.set(1.488, 0.387, 0.041); groups.steering.add(servo);
  real('steering', 'servo_body', 'black', servo); const spline = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 12), mat('steering', 'gold')); spline.position.y = 0.18; servo.add(spline);
  const links = ['servo_link', 'extra_link', 'tie_rod'].map((n) => real('steering', n, 'red'));
  const linkHome = links.map((m) => m.position.z);
  for (const side of [1, -1]) {                       // +1 = right side of the robot (z > 0)
    const pivot = new THREE.Group(); pivot.position.set(1.445, 0.337, side * 0.51); groups.steering.add(pivot); pivots.push(pivot);
    const k = new THREE.Group(); if (side < 0) k.rotation.z = Math.PI; pivot.add(k);   // its export is upside down
    real('steering', side > 0 ? 'knuckle_left' : 'knuckle_right', 'red', k);
    const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 16), mat('steering', 'steel')); spindle.rotation.x = Math.PI / 2; spindle.position.set(0, 0, side * 0.42); pivot.add(spindle);
    // KFL08: an oval cast flange with two holes 36 mm apart, a ball insert behind a dark seal, and a collar with a grub screw
    const put = (g, look, x, y, z, turn = true) => { const m = new THREE.Mesh(g, mat('steering', look)); if (turn) m.rotation.x = Math.PI / 2; m.position.set(x, y, side * z); pivot.add(m); };
    const oval = new THREE.Shape(); oval.absarc(0.18, 0, 0.06, -1.15, 1.15); oval.absarc(0, 0, 0.135, 1.15, Math.PI - 1.15); oval.absarc(-0.18, 0, 0.06, Math.PI - 1.15, Math.PI + 1.15); oval.absarc(0, 0, 0.135, Math.PI + 1.15, Math.PI * 2 - 1.15); oval.closePath();
    put(new THREE.ExtrudeGeometry(oval, { depth: 0.035, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 }).translate(0, 0, side > 0 ? 0 : -0.035), 'port', 0, 0, 0.215, false);
    put(new THREE.CylinderGeometry(0.112, 0.122, 0.05, 32), 'port', 0, 0, 0.27); put(new THREE.CylinderGeometry(0.088, 0.088, 0.054, 28), 'black', 0, 0, 0.271); put(new THREE.CylinderGeometry(0.066, 0.066, 0.1, 28), 'steel', 0, 0, 0.29);
    put(new THREE.CylinderGeometry(0.014, 0.014, 0.01, 6), 'black', 0, 0.066, 0.325, false); for (const x of [-0.18, 0.18]) { put(new THREE.CylinderGeometry(0.043, 0.043, 0.03, 6), 'screw', x, 0, 0.268); put(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 12), 'steel', x, 0, 0.29); }
  }

  fittings({ rod, box, wire, ring, tie }, { pivots: [...pivots], servo });

  // wheels: the front pair turn with the knuckles
  const wheels = [], tread = tyre();
  for (const [x, side, front] of [[0, 1, 0], [0, -1, 0], [1.445, 1, 1], [1.445, -1, 1]]) {
    const outer = new THREE.Group(), spin = new THREE.Group(); outer.position.set(x, 0.337, front ? side * 0.51 : side * 1.22);
    const hub = new THREE.Group(); hub.position.z = front ? side * 0.71 : 0; if (side < 0) hub.rotation.y = Math.PI;
    add('wheels', tread, 'rubber', spin); real('wheels', 'wheel_rim', 'rim', spin);
    hub.add(spin); outer.add(hub); groups.wheels.add(outer);
    outer.userData.home = outer.position.clone(); outer.userData.apart = new THREE.Vector3(0, 0, side * (front ? 1.15 : 0.95));
    spinners.push([spin, side]); if (front) pivots.push(outer);
    wheels.push(outer);
  }

  // Where the clickable dot of each part sits.
  const spot = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
  const anchors = {
    lidar: spot(groups.lidar, 0.845, 1.6, 0), camera: spot(groups.camera, 2.04, 0.93, 0.12), chassis: spot(groups.chassis, 0.3, 0.05, 0.62), wheels: spot(wheels[2], 0, 0, 0.86),
    steering: spot(groups.steering, 1.66, 0.42, -0.1), motor: spot(groups.motor, 0, 0.5, 0.72), driver: spot(groups.driver, -0.86, 0.36, 0.1), pi: spot(groups.pi, 0.62, 0.86, 0.26),
    arduino: spot(groups.arduino, 0.08, 0.98, -0.35), battery: spot(groups.battery, 0.73, 0.28, 0.38),
  };

  for (const [id, g] of Object.entries(groups)) merge(g, id); pivots.forEach((p, i) => merge(p, i < 2 ? 'steering' : 'wheels'));
  const lifted = []; groups.chassis.children.forEach((m) => { if (m.userData.lift) lifted.push([m, m.position.y]); });
  const rover = {
    root, groups, anchors, moving: links, ids: Object.keys(APART),
    hubs: wheels.map((w, i) => spot(w, 0, 0, i < 2 ? 0 : (i === 2 ? 0.71 : -0.71))),
    // steer in degrees, positive = left
    pose(steer, rolled) {
      const a = (steer * Math.PI) / 180;
      for (const p of pivots) p.rotation.y = a;
      const shift = Math.sin(a) * 0.39;               // the tie rod sits 39 mm behind the pivots
      links.forEach((m, i) => { m.position.z = linkHome[i] + (i === 2 ? shift : -shift * 0.5); });
      for (const [w, side] of spinners) w.rotation.z = (-side * rolled) / 0.337;
    },
    order: ORDER,
    // One part leaves after another, each straight along its own axis.
    explode(k) {
      const at = (rover.at = (id) => { const t = Math.min(1, Math.max(0, (k - ORDER.indexOf(id) * 0.075) / 0.325)); return t * t * (3 - 2 * t); });
      for (const [id, g] of Object.entries(groups)) g.position.copy(g.userData.apart).multiplyScalar(at(id));
      for (const w of wheels) w.position.copy(w.userData.home).addScaledVector(w.userData.apart, at('wheels'));
      for (const [m, y] of lifted) m.position.y = y + m.userData.lift * Math.max(at('lidar') * 0.25, at('chassis'), k * k);
    },
    // The straight line each part travels: where it starts, and how far along it is.
    axes() {
      const list = []; for (const [id, g] of Object.entries(groups)) if (g.userData.apart.lengthSq()) { const c = root.worldToLocal(new THREE.Box3().setFromObject(g).getCenter(new THREE.Vector3())); if (id === 'lidar') c.x = 0.845; list.push({ at: c, now: (v) => v.copy(g.userData.apart).multiplyScalar(rover.at(id)) }); }
      for (const w of wheels) list.push({ at: w.userData.home.clone(), now: (v) => v.copy(w.userData.apart).multiplyScalar(rover.at('wheels')) }); return list;
    },
    // Fades and highlights. ghost 0..1 hides a part partly, glow 0..1 tints it yellow.
    paint(id, ghost, glow) {
      for (const m of Object.values(groups[id].userData.look)) {
        if (m.transparent !== ghost > 0.01) { m.transparent = ghost > 0.01; m.needsUpdate = true; }
        m.opacity = 1 - ghost * 0.9; m.depthWrite = ghost < 0.5;
        if (m.emissive) m.emissive.set('#ffd43b'); m.emissiveIntensity = glow * 0.22;
      }
    },
    centre(id) { const b = new THREE.Box3().setFromObject(groups[id]); return [b.getCenter(new THREE.Vector3()), b.getSize(new THREE.Vector3()).length()]; },
  };
  rover.pose(0, 0);
  return rover;
}

// For driving, where nobody takes it apart: everything that does not move on its own becomes a few meshes, so that the robot
// costs about ten draw calls instead of sixty. Colours go into the vertices, shine into two or three materials.
export function compact(rover) {
  const sets = new Map(), moving = new Set(rover.moving); rover.root.updateMatrixWorld(true); const inv = rover.root.matrixWorld.clone().invert(), m4 = new THREE.Matrix4();
  for (const g of Object.values(rover.groups)) for (const o of [...g.children]) {
    if (!o.isMesh || moving.has(o)) continue; const m = o.material, kind = m.map || m.isMeshBasicMaterial ? m.map?.uuid ?? 'lamp' : m.metalness > 0.4 ? 'metal' : m.isMeshPhysicalMaterial && m.roughness < 0.25 ? 'gloss' : m.isMeshPhysicalMaterial ? 'acrylic' : 'matt';
    if (!sets.has(kind)) sets.set(kind, { list: [], m }); let q = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); const n = q.attributes.position.count, plain = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', ...(m.map ? ['uv'] : [])]) { const a = q.attributes[name], k = name === 'uv' ? 2 : 3, f = new Float32Array(n * k); for (let i = 0; i < n; i++) { f[i * k] = a.getX(i); f[i * k + 1] = a.getY(i); if (k > 2) f[i * k + 2] = a.getZ(i); } plain.setAttribute(name, new THREE.BufferAttribute(f, k)); }
    if (!m.map) { const own = m.vertexColors && q.attributes.color, f = new Float32Array(n * 3); for (let i = 0; i < n; i++) f.set(own ? [own.getX(i), own.getY(i), own.getZ(i)] : [m.color.r, m.color.g, m.color.b], i * 3); plain.setAttribute('color', new THREE.BufferAttribute(f, 3)); }
    sets.get(kind).list.push(plain.applyMatrix4(m4.multiplyMatrices(inv, o.matrixWorld))); g.remove(o);
  }
  const RM = { metal: [0.44, 0.95], matt: [0.52, 0] };
  for (const [kind, { list, m }] of sets) { const c = m.clone(); if (!m.map) { c.color.set('#ffffff'); c.vertexColors = true; } if (RM[kind]) { [c.roughness, c.metalness] = RM[kind]; } const o = new THREE.Mesh(mergeGeometries(list), c); o.castShadow = o.receiveShadow = true; rover.root.add(o); }
  return rover;
}

// Joins the simple shapes of one part that share a material, so that the robot takes far fewer draw calls.
function merge(group, id) {
  const sets = new Map();
  for (const m of [...group.children]) {
    if (!m.isMesh || !/^(Box|RoundedBox|Cylinder|Tube|Torus)Geometry$/.test(m.geometry.type)) continue;
    m.updateMatrix();
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(name === 'uv' && m.material.map) && !(name === 'color' && m.material.vertexColors)) g.deleteAttribute(name);
    const lift = m.userData.lift ?? 0, key = `${m.material.uuid} ${lift}`; if (!sets.has(key)) sets.set(key, { material: m.material, lift, list: [] }); sets.get(key).list.push(g);   // things that rise together stay together
    m.geometry.dispose(); group.remove(m);
  }
  for (const { material, lift, list } of sets.values()) {
    const m = new THREE.Mesh(mergeGeometries(list), material);
    m.castShadow = m.receiveShadow = true; m.userData.part = id; if (lift) m.userData.lift = lift; group.add(m);
  }
}
