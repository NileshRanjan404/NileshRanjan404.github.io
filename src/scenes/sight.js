// The robot looks where you point. A thin laser line runs from its LiDAR towards the pointer and stops where a real flat LiDAR
// would get its echo: the distance comes from the slice that was measured in this room at the scanner's height (hall.measure).
// It also shows what the scanner misses, because the line passes over anything lower than itself.
import * as THREE from 'three';
import { still } from '../lib/stage.js';
import { EYE } from './hall.js';

const TURN = Math.PI * 2, p = new THREE.Vector3(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export class Sight {
  constructor(hall, stage) {
    Object.assign(this, { slice: hall.slice, stage, az: 0, want: 0, k: 0, rest: 9, len: 1 });
    const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }; this.u = { k: { value: 0 }, len: { value: 1 }, beamColor: hall.u.beamColor };
    this.line = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.05).translate(0.5, 0, 0).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ ...add, uniforms: this.u, vertexShader: 'varying vec2 q; void main(){ q = vec2(position.x, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 q; uniform float k, len; uniform vec3 beamColor; void main(){ float r = q.x * len, w = 1. - abs(q.y - .5) * 2.; gl_FragColor = vec4(beamColor * w * k * smoothstep(.45, 1.1, r) * (.45 + 1.4 * smoothstep(len - 3., len, r)), 1.); }' }));
    this.echo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.ShaderMaterial({ ...add, uniforms: this.u, vertexShader: 'varying vec2 q; void main(){ q = uv - .5; vec4 v = modelViewMatrix * vec4(0., 0., 0., 1.); v.xy += position.xy * clamp(-v.z * .062, .3, 1.6); v.z += .25; gl_Position = projectionMatrix * v; }',
      fragmentShader: 'varying vec2 q; uniform float k; uniform vec3 beamColor; void main(){ float r = length(q); gl_FragColor = vec4(beamColor * k * (1.8 * smoothstep(.075, .05, r) + .5 * exp(-r * 13.) + .9 * smoothstep(.02, .0, abs(r - .2))), 1.); }' }));
    this.g = new THREE.Group(); this.g.position.copy(EYE); this.g.add(this.line, this.echo); for (const m of [this.line, this.echo]) { m.frustumCulled = false; m.renderOrder = 8; m.layers.mask = 1; } this.g.visible = false; stage.scene.add(this.g);
  }
  at(az) { const n = (((az / TURN) % 1) + 1) % 1, i = Math.floor(n * 360) % 360; return this.slice?.[i] ?? 0; }
  // The direction, seen from the robot, of what lies under the pointer: a spot on the floor, or the wall behind it.
  aim(ray) {
    if (!this.slice) return null; const { origin: o, direction: d } = ray, floor = d.y < -1e-4 ? -o.y / d.y : 1e9; let az = null, inside = false;
    for (let t = 0; t < Math.min(floor, 70); t += 0.35) { p.copy(o).addScaledVector(d, t); const a = Math.atan2(p.z, p.x), out = Math.hypot(p.x, p.z) >= this.at(a); if (!out) inside = true; else if (inside) { az = a; break; } }
    if (az === null) { if (floor > 70) return null; p.copy(o).addScaledVector(d, floor); if (Math.hypot(p.x, p.z) < 1.8) return null; az = Math.atan2(p.z, p.x); }
    if (this.k < 0.02) this.az = az; this.want = az; this.rest = 0; this.stage.dirty = true; return this.at(az) / 10;
  }
  hide() { this.rest = 9; }
  update(dt) {
    this.rest += dt; const on = this.rest < 1.6 ? 1 : 0; if (!on && this.k < 0.01) { if (this.g.visible) { this.g.visible = false; this.k = 0; return true; } return false; }
    this.k += (on - this.k) * (still ? 1 : 1 - Math.exp(-dt * (on ? 9 : 4))); this.az += wrap(this.want - this.az) * (still ? 1 : 1 - Math.exp(-dt * 14)); const len = Math.max(0.5, this.at(this.az)); this.len += (len - this.len) * (still ? 1 : 1 - Math.exp(-dt * 30));
    this.g.visible = true; this.g.rotation.y = -this.az; this.line.scale.x = this.len; this.echo.position.x = this.len; this.u.k.value = this.k; this.u.len.value = this.len; return true;
  }
}
