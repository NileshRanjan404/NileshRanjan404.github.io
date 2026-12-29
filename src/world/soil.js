// The graded earth between and around everything that was built. One sheet, two units to a square, that takes its height
// and colour from the same data as the blocks, so the places can still rise and the LiDAR still reads one ground.
// Where the land is earth the block under it sinks out of sight; where it is built the sheet leaves a hole for the block.
import * as THREE from 'three';
import { CELL } from './blocks.js';

const RIM = 3;                                                         // the blocks at the edge of the area may stand on the far side
export class Soil {
  // `rim` and `material` are given when the sheet covers one whole plot for the view from above (whole.js).
  constructor(scene, blocks, { rim = RIM, material } = {}) {
    this.b = blocks; const nx = (this.nx = blocks.nx - rim * 2), nz = (this.nz = blocks.nz - rim * 2), n = (nx + 1) * (nz + 1);
    this.pos = new Float32Array(n * 3); this.nor = new Float32Array(n * 3); this.tint = new Float32Array(n * 4); this.y = new Float32Array(n); this.index = new Uint16Array(nx * nz * 6);
    this.own = new Int32Array(nx * nz); this.cell = new Int32Array(nx * nz); this.x0 = this.z0 = 0; this.dirty = true;
    const g = (this.g = new THREE.BufferGeometry()), at = (k, a, s) => g.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage)); at('position', this.pos, 3); at('normal', this.nor, 3); at('tint', this.tint, 4); g.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    let m = material; if (!m) { m = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, envMapIntensity: 0.5 }); blocks.dress(m, true, 'soil'); }
    const o = (this.mesh = new THREE.Mesh(g, m)); o.frustumCulled = false; o.receiveShadow = o.castShadow = true; scene.add(o);
  }
  refresh(cx, cz) {
    this.dirty = false; this.b.u?.sheet.value.set(0, 0, 0, 0); const { b, nx, nz, y, pos, nor, tint, own, cell, index } = this, w = nx + 1, x0 = (this.x0 = b.x0 + CELL * Math.round((cx - b.x0) / CELL - nx / 2)), z0 = (this.z0 = b.z0 + CELL * Math.round((cz - b.z0) / CELL - nz / 2)); b.u?.sheet.value.set(x0, z0, x0 + nx * CELL, z0 + nz * CELL);
    const i0 = Math.round((x0 - b.x0) / CELL), j0 = Math.round((z0 - b.z0) / CELL), mod = (v, m) => ((v % m) + m) % m; let k = 0;
    for (let j = 0; j < nz; j++) { const row = mod(j0 + j, b.nz) * b.nx; for (let i = 0; i < nx; i++) { const c = row + mod(i0 + i, b.nx), q = j * nx + i, o = b.owner[c]; cell[q] = c; own[q] = o; if (b.w[o] > 0.01) { const a = j * w + i; index[k++] = a; index[k++] = a + w; index[k++] = a + 1; index[k++] = a + 1; index[k++] = a + w; index[k++] = a + w + 1; } } }
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      let h = 0, n = 0, low = 1e9, r = 0, g = 0, l = 0; const v = j * w + i;
      for (let q = 0; q < 4; q++) { const a = i - (q & 1), d = j - (q >> 1); if (a < 0 || d < 0 || a >= nx || d >= nz) continue; const c = d * nx + a, o = own[c], s = b.w[o]; if (s > 0.01) { h += b.h[o] + b.off[cell[c]] * s; r += b.tint[o * 4]; g += b.tint[o * 4 + 1]; l += b.tint[o * 4 + 2]; n++; } else low = Math.min(low, b.h[o]); }
      y[v] = n ? Math.min(h / n, low) : low; pos[v * 3] = x0 + i * CELL; pos[v * 3 + 1] = y[v]; pos[v * 3 + 2] = z0 + j * CELL; if (n) { tint[v * 4] = r / n; tint[v * 4 + 1] = g / n; tint[v * 4 + 2] = l / n; }
    }
    // slope, and how deep the point lies between its neighbours: hollows and the foot of a bank get less light
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const v = j * w + i, a = y[i ? v - 1 : v], c = y[i < nx ? v + 1 : v], d = y[j ? v - w : v], e = y[j < nz ? v + w : v], sx = (a - c) / (2 * CELL), sz = (d - e) / (2 * CELL), l = 1 / Math.sqrt(sx * sx + sz * sz + 1);
      nor[v * 3] = sx * l; nor[v * 3 + 1] = l; nor[v * 3 + 2] = sz * l; tint[v * 4 + 3] = Math.max(0.35, Math.min(1.12, 1 - ((a + c + d + e) / 4 - y[v]) * 0.55));
    }
    for (const q of ['position', 'normal', 'tint']) this.g.attributes[q].needsUpdate = true; this.g.index.needsUpdate = true; this.g.setDrawRange(0, k); this.mesh.visible = k > 0;
  }
  // The height of the sheet at a point, between its four corners.
  at(x, z) { const u = (x - this.x0) / CELL, v = (z - this.z0) / CELL, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return null; const a = u - i, d = v - j, k = j * (this.nx + 1) + i, { y } = this; return (y[k] * (1 - a) + y[k + 1] * a) * (1 - d) + (y[k + this.nx + 1] * (1 - a) + y[k + this.nx + 2] * a) * d; }
}
