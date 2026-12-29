// Reads the outlines of the laser-cut plates out of the robot's CAD file, for the drawing on the loading screen.
import { readFile, writeFile } from 'node:fs/promises';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

await MeshoptDecoder.ready; const d = await readFile('assets/models/robot.glb'), n = d.readUInt32LE(12), j = JSON.parse(d.toString('utf8', 20, 20 + n)), bin = d.subarray(28 + n), views = {};
const view = (i) => (views[i] ??= (() => { const v = j.bufferViews[i], x = v.extensions?.EXT_meshopt_compression; if (!x) return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); const o = new Uint8Array(x.count * x.byteStride); MeshoptDecoder.decodeGltfBuffer(o, x.count, x.byteStride, bin.subarray(x.byteOffset ?? 0, (x.byteOffset ?? 0) + x.byteLength), x.mode, x.filter); return Object.assign(o, { step: x.byteStride }); })());
const read = (i, size) => { const a = j.accessors[i], b = view(a.bufferView), q = new DataView(b.buffer, b.byteOffset), w = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType], step = b.step ?? j.bufferViews[a.bufferView].byteStride ?? w * size, get = { 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType]; return Array.from({ length: a.count }, (_, k) => Array.from({ length: size }, (_, c) => q[get]((a.byteOffset ?? 0) + k * step + c * w, true) / (a.normalized ? 32767 : 1))); };

const out = {};
for (const name of ['plate_base', 'plate_mid', 'plate_lidar']) {
  const node = j.nodes.find((q) => q.name === name), p = j.meshes[node.mesh].primitives[0], pos = read(p.attributes.POSITION, 3), idx = read(p.indices, 1).flat(), top = Math.max(...pos.map((v) => v[1])), s = node.scale, t = node.translation;
  const key = (i) => pos[i].map((v) => v.toFixed(4)).join(), at = {}, edges = new Map(); for (let i = 0; i < idx.length; i += 3) { const f = [idx[i], idx[i + 1], idx[i + 2]]; if (f.some((k) => pos[k][1] < top - 1e-3)) continue; for (let e = 0; e < 3; e++) { const a = key(f[e]), b = key(f[(e + 1) % 3]); at[a] = pos[f[e]]; if (edges.has(`${b}|${a}`)) edges.delete(`${b}|${a}`); else edges.set(`${a}|${b}`, [a, b]); } }
  const next = new Map([...edges.values()]), loops = []; while (next.size) { const first = next.keys().next().value, l = []; let k = first; while (next.has(k)) { l.push(at[k]); const q = next.get(k); next.delete(k); k = q; } loops.push(l); }
  const size = (l) => { let a = 0; l.forEach((p_, i) => { const q = l[(i + 1) % l.length]; a += p_[0] * q[2] - q[0] * p_[2]; }); return Math.abs(a); };
  out[name] = loops.filter((l) => l.length > 2).sort((a, b) => size(a) - size(b)).map((l) => l.flatMap(([x, , z]) => [Math.round((x * s[0] + t[0]) * 1000), Math.round((z * s[2] + t[2]) * 1000)]));       // holes first, the outline last, as a laser cutter does it
  console.log(name, out[name].length, 'cuts,', out[name].flat().length / 2, 'points');
}
await writeFile('src/lib/plates.js', `// Made by tools/plates.mjs from the CAD file: every cut of the three laser-cut plates, holes first. Thousandths of a unit.\nexport default ${JSON.stringify(Object.values(out))};\n`);
