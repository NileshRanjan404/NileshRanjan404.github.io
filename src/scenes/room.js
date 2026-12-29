// Pieces shared by the two driving demos: the room, the LiDAR picture and the 18 curves on the floor.
import * as THREE from 'three';
import { arcPose } from '../sim/planner.js';

const S = 10;                                          // simulation metres to scene units
export const place = (o, x, y, yaw = 0, h = 0) => { o.position.set(x * S, h, -y * S); o.rotation.y = yaw; };

const over = (o) => { o.traverse((m) => m.layers.set(1)); return o; };   // hidden from the robot's own camera

export function walls(scene, room) {
  const m = new THREE.MeshStandardMaterial({ color: '#1f2b3f', roughness: 0.9, envMapIntensity: 0.4 });
  const [X, Y] = [room.halfX * S, room.halfY * S], t = 0.3, h = 1.5;
  for (const [w, d, x, z] of [[2 * X + 2 * t, t, 0, Y + t / 2], [2 * X + 2 * t, t, 0, -Y - t / 2], [t, 2 * Y, X + t / 2, 0], [t, 2 * Y, -X - t / 2, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, h / 2, z); b.receiveShadow = true; scene.add(b);
  }
}

// The turning LiDAR beam: a thin fan that fades behind its leading edge.
export function beam(radius, strength, colour = '#598cff') {
  const fan = new THREE.Mesh(new THREE.CircleGeometry(radius, 24, -0.5, 0.5), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { radius: { value: radius }, strength: { value: strength }, colour: { value: new THREE.Color().setStyle(colour, '') } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 p; uniform float radius, strength; uniform vec3 colour; void main(){ float a = -atan(p.y, p.x) / .5; gl_FragColor = vec4(colour, strength * pow(max(1. - a, 0.), 2.) * (1. - length(p) / radius)); }',
  }));
  fan.rotation.x = -Math.PI / 2;
  const spin = new THREE.Group(); spin.add(fan);
  return spin;
}

// LiDAR points, each lit up as the beam passes it and fading until the next turn.
export class Cloud {
  constructor(scene, max = 400, { wall = [0.42, 0.62, 0.95], box: hot = [1, 0.45, 0.33], fan = '#598cff', glow = 0.16 } = {}) {
    this.max = max;
    const g = (this.geometry = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('angle', new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('box', new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage));
    this.uniforms = { beam: { value: 0 }, px: { value: 1 }, flat: { value: 0 }, wallC: { value: new THREE.Vector3(...wall) }, boxC: { value: new THREE.Vector3(...hot) } };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: `attribute float angle, box; uniform float beam, px, flat_; uniform vec3 wallC, boxC; varying vec3 c; varying float a;
        void main(){ float age = fract((beam - angle) / 6.2831853); age = mix(age, .3, flat_);
          c = mix(wallC, boxC, box); a = mix(.95, .28, age);
          vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v;
          gl_PointSize = px * (1.5 + box * .5 + (1. - smoothstep(0., .08, age)) * .9) / -v.z; }`.replaceAll('flat_', 'flatAge'),
      fragmentShader: 'varying vec3 c; varying float a; void main(){ float r = length(gl_PointCoord - .5); if (r > .5) discard; gl_FragColor = vec4(c, a * smoothstep(.5, .35, r)); }',
    });
    this.uniforms.flatAge = this.uniforms.flat; delete this.uniforms.flat;
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; scene.add(over(this.points));
    this.spin = beam(4 * S, glow, fan); scene.add(over(this.spin));
  }
  set(car, scan, height = 1.4) {
    const { position, angle, box } = this.geometry.attributes, n = Math.min(this.max, scan.points.length / 2);
    for (let i = 0; i < n; i++) {
      const lx = scan.points[i * 2], ly = scan.points[i * 2 + 1], [x, y] = car.toWorld(lx, ly);
      position.setXYZ(i, x * S, height, -y * S); angle.setX(i, Math.atan2(ly, lx - 0.08)); box.setX(i, scan.hits[i] >= 0 ? 1 : 0);
    }
    this.geometry.setDrawRange(0, n);
    position.needsUpdate = angle.needsUpdate = box.needsUpdate = true;
  }
  // Only the points the beam has already passed.
  upTo(k) { this.geometry.setDrawRange(0, Math.round(k * this.geometry.drawRange.count)); }
  turn(car, beam, pixels) {
    this.uniforms.beam.value = beam; this.uniforms.px.value = pixels;
    const [x, y] = car.toWorld(0.08, 0); place(this.spin, x, y, car.yaw + beam, 1.4);
  }
}

// All the candidate curves as flat ribbons in one mesh.
const N = 26, COLOURS = { free: new THREE.Color('#a9c4ec'), rejected: new THREE.Color('#ff4a34'), best: new THREE.Color('#ffd43b') };
const MARK = new THREE.Color(1.5, 1.7, 2);
export class Curves {
  constructor(scene, count = 18) {
    this.count = count;
    const g = (this.geometry = new THREE.BufferGeometry()), v = (count + 1) * N * 2, index = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(v * 4), 4).setUsage(THREE.DynamicDrawUsage));
    for (let a = 0; a <= count; a++) for (let i = 0; i < N - 1; i++) { const o = (a * N + i) * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    g.setIndex(index);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; scene.add(over(this.mesh));
  }
  // view(arc, index) may hold back how far a curve is drawn and whether its verdict shows yet.
  set(car, plan, view = null) {
    this.mesh.visible = plan.arcs.length > 0;
    if (!this.mesh.visible) return;
    const { position, color } = this.geometry.attributes;
    plan.arcs.forEach((arc, a) => {
      const see = view?.(arc, a), best = a === plan.best && (!see || see.best), known = !see || see.verdict, mark = see?.mark, c = mark ? MARK : best ? COLOURS.best : arc.rejected && known ? COLOURS.rejected : COLOURS.free;
      // rejected curves are drawn a little past the point where they hit something
      const length = (arc.rejected ? (known ? Math.min(arc.length, arc.free + 0.32) : arc.length) : arc.free) * (see ? see.grow : 1), dim = (see && see.grow < 0.01 ? 0 : 1) * (see ? see.fade ?? 1 : arc.rejected ? 0.45 : 1), w = mark ? 0.02 : best ? 0.024 : arc.rejected && known ? 0.0085 : 0.0075, h = mark ? 0.07 : best ? 0.05 : 0.03;
      for (let i = 0; i < N; i++) {
        const [x, y, th] = arcPose(0.205 + (Math.max(length, 0.05) * i) / (N - 1), arc.steer), o = (a * N + i) * 2, fade = 1 - (i / (N - 1)) * (best ? 0.15 : 0.5);
        for (const s of [0, 1]) {
          const k = s ? w : -w, [wx, wy] = car.toWorld(x - Math.sin(th) * k, y + Math.cos(th) * k);
          position.setXYZ(o + s, wx * S, h, -wy * S); color.setXYZW(o + s, c.r, c.g, c.b, (best || mark ? 1 : arc.rejected ? 0.9 : 0.75) * fade * dim);
        }
      }
    });
    // The strip of floor the robot's body will cover on the way it chose: 28 cm wide, from the middle of the robot.
    const win = plan.arcs[plan.best], look = win && view?.(win, plan.best), on = win && (!look || look.best) ? 1 : 0, far = win ? win.free * (look?.grow ?? 1) : 0;
    for (let i = 0; i < N; i++) { const o = (this.count * N + i) * 2, q = i / (N - 1); if (!win) { color.setW(o, 0); color.setW(o + 1, 0); continue; } const [x, y, th] = arcPose(0.07 + (far + 0.135) * q, win.steer); for (const s of [0, 1]) { const k = s ? 0.14 : -0.14, [wx, wy] = car.toWorld(x - Math.sin(th) * k, y + Math.cos(th) * k); position.setXYZ(o + s, wx * S, 0.022, -wy * S); color.setXYZW(o + s, 1, 0.72, 0.14, 0.3 * on * (1 - q * 0.7)); } }
    this.geometry.setDrawRange(0, (this.count + 1) * (N - 1) * 6);
    position.needsUpdate = color.needsUpdate = true;
  }
}

export function ring(scene, r, colour, opacity = 0.9) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r * 0.86, r, 48), new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.02; const g = new THREE.Group(); g.add(m); scene.add(over(g));
  return g;
}

// Dragging things across the floor. grab(ray) returns an object or null, move(object, x, y) is in metres.
const caster = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
export function dragging(stage, { grab, move, drop, tap }) {
  let held = null, down = null, offset = [0, 0];
  const at = (e) => (stage.ray(e, caster).ray.intersectPlane(ground, hit) ? [hit.x / S, -hit.z / S] : null);
  const c = stage.canvas;
  c.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    down = [e.clientX, e.clientY];
    held = grab(stage.ray(e, caster));
    if (!held) return;
    stage.controls.enabled = false; c.setPointerCapture(e.pointerId); c.style.cursor = 'grabbing';
    const p = at(e); offset = p ? [held.x - p[0], held.y - p[1]] : [0, 0];
  }, true);
  c.addEventListener('pointermove', (e) => {
    if (held) { const p = at(e); if (p) move(held.object, p[0] + offset[0], p[1] + offset[1]); stage.dirty = true; } else if (e.pointerType === 'mouse' && !e.buttons) c.style.cursor = grab(stage.ray(e, caster), true) ? 'grab' : 'default';
  });
  const end = (e) => {
    const moved = !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 7;
    if (held) { drop?.(held.object, moved); stage.controls.enabled = true; } else if (!moved && e.type === 'pointerup') { const p = at(e); if (p) tap?.(...p); }
    held = null; down = null;
  };
  c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
  // A finger on a draggable thing must not scroll the page.
  c.addEventListener('touchstart', (e) => { if (held) e.preventDefault(); }, { passive: false });
}
