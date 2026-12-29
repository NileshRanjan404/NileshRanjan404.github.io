// All nine plots at once, for the views in which the visitor leaves the robot and looks at the land itself.
// While driving, one floor of blocks travels with the robot. Here the same ground stands still, built from the same data
// with the same materials, and leaves out the part where the travelling floor is, so both can be seen together.
import * as THREE from 'three';
import { CELL, boxGeometry } from './blocks.js';
import { Soil } from './soil.js';
import { MAP, PX, PZ, NORTH, WEST, EAST, TOP, BOTTOM, W, ground } from './land.js';

const EDGE = 6;
export class Whole {
  constructor(F) {
    this.F = F; this.group = new THREE.Group(); this.group.visible = false; F.works.group.add(this.group); this.at = ground(F.scapes); this.plots = {}; const B = F.blocks;
    this.earth = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, envMapIntensity: 0.5 }); B.dress(this.earth, true, 'soil', true);
    this.steel = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25, envMapIntensity: 0.9 }); B.dress(this.steel, true, '', true);
    this.depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); B.dress(this.depth, false, '', true); this.box = boxGeometry();
    // where each block of the pattern lies inside a plot, whichever way the travelling floor has moved it since
    this.home = B.list.map((b) => { const [c, dx, dz] = b.cells[0]; return [((c % B.nx) + 0.5) * CELL - dx, (Math.floor(c / B.nx) + 0.5) * CELL - dz]; }); this.todo = [...Object.keys(MAP), 'edge'];
  }
  // Builds the next missing piece. True when everything stands.
  build() { const id = this.todo.shift(); if (!id) return true; if (id === 'edge') this.edge(); else this.plot(id); return !this.todo.length; }
  all() { while (!this.build()); }
  // A place that has changed since is made again.
  again(id) { if (!this.plots[id]) return; const g = this.plots[id]; this.group.remove(g); g.traverse((o) => { if (o.geometry && o.geometry !== this.box) o.geometry.dispose(); }); delete this.plots[id]; this.todo.unshift(id); }
  plot(id) {
    const { F, home, at } = this, B = F.blocks, [i, j] = MAP[id], x0 = i * PX - PX / 2, z0 = j * PZ + NORTH, n = B.n, out = (this.plots[id] = new THREE.Group()), stand = [];
    const f = { nx: B.nx, nz: B.nz, x0, z0, owner: B.owner, w: new Float32Array(n), h: new Float32Array(n), off: new Float32Array(B.nx * B.nz), tint: new Float32Array(n * 4) };
    B.list.forEach((b, k) => {
      const x = x0 + home[k][0], z = z0 + home[k][1], [h, c, glow = 0, soil = 0] = at(x, z, b); f.h[k] = h; f.w[k] = soil; f.tint.set([c[0], c[1], c[2], glow], k * 4);
      if (soil) for (const [q, dx, dz] of b.cells) { const r = at(x + dx, z + dz, b); f.off[q] = (r[4] ?? r[0]) - h; } else if (glow > -0.9) stand.push([k, x, z]);
    });
    const earth = new Soil(out, f, { rim: 0, material: this.earth }); earth.refresh(x0 + PX / 2, z0 + PZ / 2); earth.mesh.frustumCulled = true; earth.mesh.castShadow = false; earth.g.computeBoundingSphere();
    if (stand.length) {
      const g = new THREE.BufferGeometry(), size = new Float32Array(stand.length * 3), tint = new Float32Array(stand.length * 4); for (const k of ['position', 'normal', 'corner']) g.setAttribute(k, this.box.attributes[k]);
      const m = new THREE.InstancedMesh(g, this.steel, stand.length), M = new THREE.Matrix4(); stand.forEach(([k, x, z], q) => { const b = B.list[k]; size.set([b.w - 0.07, b.d - 0.07, b.r], q * 3); tint.set(f.tint.subarray(k * 4, k * 4 + 4), q * 4); m.setMatrixAt(q, M.makeTranslation(x, f.h[k], z)); });
      g.setAttribute('size', new THREE.InstancedBufferAttribute(size, 3)); g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 4)); m.customDepthMaterial = this.depth; m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + PX / 2, 0, z0 + PZ / 2), 125); out.add(m);
    }
    this.group.add(out);
  }
  // The open land outside the ring road, in larger squares, out to where the hills begin.
  edge() {
    const X0 = WEST - W - EDGE * 62, X1 = EAST + W + EDGE * 62, Z0 = TOP - W - EDGE * 62, Z1 = BOTTOM + W + EDGE * 62, nx = Math.round((X1 - X0) / EDGE), nz = Math.round((Z1 - Z0) / EDGE), w = nx + 1, n = w * (nz + 1), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), tint = new Float32Array(n * 4), index = [], b = { r: 0.5, q: 0.5 }, y = (i, j) => pos[(Math.max(0, Math.min(nz, j)) * w + Math.max(0, Math.min(nx, i))) * 3 + 1];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = X0 + i * EDGE, z = Z0 + j * EDGE, v = j * w + i, [h, c] = this.at(x, z, b), far = Math.max(WEST - x, x - EAST, TOP - z, z - BOTTOM); pos.set([x, far < W ? -0.8 : h, z], v * 3); tint.set([c[0], c[1], c[2], 1], v * 4); }
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const sx = (y(i - 1, j) - y(i + 1, j)) / (2 * EDGE), sz = (y(i, j - 1) - y(i, j + 1)) / (2 * EDGE), l = 1 / Math.hypot(sx, sz, 1); nor.set([sx * l, l, sz * l], (j * w + i) * 3); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = X0 + i * EDGE, z = Z0 + j * EDGE; if (x >= WEST - W && x < EAST + W && z >= TOP - W && z < BOTTOM + W) continue; const a = j * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 4)); g.setIndex(index); const m = new THREE.Mesh(g, this.earth); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m);
  }
}
