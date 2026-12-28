// Simplified model of the ball-following robot. 1 unit = 10 cm, facing +x.
import * as T from 'three';

const mat = (color, roughness = 0.6, metalness = 0.1, extra) => new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export function buildRobot() {
  const M = {
    acrylic: mat(0x14171d, 0.22, 0.3), metal: mat(0xb9c2cf, 0.3, 0.8), tyre: mat(0x1c1f25, 0.95, 0),
    hub: mat(0xf1efe8, 0.6, 0), board: mat(0xb06a34, 0.8, 0), pcb: mat(0x1d5fd0, 0.5, 0.1),
    green: mat(0x79b86a, 0.6, 0), yellow: mat(0xf2a51f, 0.5, 0), red: mat(0xe03c31, 0.5, 0), black: mat(0x0c0d10, 0.18, 0.4),
  };
  const g = new T.Group();
  const add = (geo, m, x, y, z, parent = g) => {
    const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
  };
  const box = (m, w, h, d, x, y, z, p) => add(new T.BoxGeometry(w, h, d), m, x, y, z, p);
  const cyl = (m, r, h, x, y, z, p, n = 28) => add(new T.CylinderGeometry(r, r, h, n), m, x, y, z, p);

  box(M.acrylic, 2.3, 0.06, 1.15, 0, 0.3, 0);
  box(M.acrylic, 2.3, 0.06, 1.15, 0, 0.72, 0);
  for (const s of [-1, 1]) box(M.metal, 2.1, 0.36, 0.03, 0, 0.51, s * 0.56);
  box(M.board, 1.25, 0.04, 0.85, -0.25, 0.8, 0);
  box(M.pcb, 0.72, 0.05, 0.55, -0.1, 0.9, 0);
  box(M.black, 0.6, 0.1, 0.08, -0.1, 0.96, 0.2);
  box(M.black, 0.6, 0.1, 0.08, -0.1, 0.96, -0.2);
  box(M.green, 0.12, 0.14, 0.3, -0.75, 0.88, 0.22);
  box(M.yellow, 0.3, 0.13, 0.16, -0.85, 1.02, -0.2).rotation.y = 0.5;
  for (let i = 0; i < 6; i++) box(M.black, 0.3, 0.2, 0.03, -1.22, 0.46, -0.3 + i * 0.12);

  // LiDAR deck
  for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) cyl(M.metal, 0.03, 0.5, x + 0.1, 1, z, g, 10);
  box(M.acrylic, 1.1, 0.05, 1.05, 0.1, 1.26, 0);
  cyl(M.black, 0.4, 0.06, 0.1, 1.31, 0);
  const lidar = new T.Group(); lidar.position.set(0.1, 1.5, 0); g.add(lidar);
  cyl(M.black, 0.385, 0.34, 0, 0, 0, lidar, 40);
  cyl(M.metal, 0.14, 0.012, 0, 0.176, 0, lidar);
  const eye = box(new T.MeshBasicMaterial({ color: 0xffd23f }), 0.02, 0.07, 0.2, 0.38, 0.02, 0, lidar);
  eye.castShadow = false;

  // camera
  box(M.black, 0.14, 0.26, 0.62, 1.16, 0.62, 0);
  const lens = cyl(M.metal, 0.1, 0.06, 1.25, 0.62, 0); lens.rotation.z = Math.PI / 2;
  const iris = cyl(new T.MeshBasicMaterial({ color: 0xee5a47 }), 0.055, 0.07, 1.26, 0.62, 0); iris.rotation.z = Math.PI / 2;

  // wires
  const wire = (m, pts) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), 20, 0.025, 6), m, 0, 0, 0);
  wire(M.red, [[-0.85, 1.02, -0.1], [-0.6, 1.35, 0.35], [-0.1, 1.05, 0.52], [0.3, 0.8, 0.5]]);
  wire(M.black, [[-0.85, 1.02, -0.28], [-0.7, 1.3, -0.5], [-0.2, 1.0, -0.56], [0.4, 0.78, -0.5]]);
  wire(M.yellow, [[-0.8, 0.9, 0.3], [-1.1, 1.1, 0.5], [-1.15, 0.75, 0.55], [-0.9, 0.5, 0.5]]);

  // wheels: 7 cm across, front pair steers
  const wheels = [], steer = [];
  for (const [x, front] of [[-0.7, 0], [0.7, 1]]) for (const s of [-1, 1]) {
    const p = new T.Group(); p.position.set(x, 0.35, s * 0.86); g.add(p);
    const w = new T.Group(); p.add(w);
    cyl(M.tyre, 0.33, 0.4, 0, 0, 0, w, 24).rotation.x = Math.PI / 2;
    cyl(M.hub, 0.23, 0.42, 0, 0, 0, w, 20).rotation.x = Math.PI / 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, t = box(M.tyre, 0.05, 0.07, 0.4, Math.cos(a) * 0.335, Math.sin(a) * 0.335, 0, w);
      t.rotation.z = a + Math.PI / 2;
    }
    for (let i = 0; i < 3; i++) box(M.metal, 0.36, 0.05, 0.43, 0, 0, 0, w).rotation.z = (i * Math.PI) / 3;
    cyl(M.metal, 0.05, 0.3, 0, 0, -s * 0.25, p, 10).rotation.x = Math.PI / 2;
    wheels.push(w); if (front) steer.push(p);
  }
  return { group: g, wheels, steer, lidar };
}
