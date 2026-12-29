// Colour and number helpers for the land and the places on it.
import * as THREE from 'three';

export const ease = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const rgb = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
export const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const step = (a, b, x) => ease((x - a) / (b - a));
const cell = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = ease(x - i), b = ease(y - j); return (cell(i, j) * (1 - a) + cell(i + 1, j) * a) * (1 - b) + (cell(i, j + 1) * (1 - a) + cell(i + 1, j + 1) * a) * b; };

// Graded earth around a pad. `out` is how far a point lies outside it: level at the edge, then an even bank, then open ground.
const EARTH = rgb('#56534f'), FAR = rgb('#393e47');
export const bank = (out, x, z, high = 1) => {
  const o = Math.max(0, out), h = (step(1, 13, o) * 3.4 + step(8, 46, o) * noise(x * 0.034 + 7, z * 0.034) * 13) * high + step(0, 5, o) * (noise(x * 0.16, z * 0.16) - 0.5) * 0.5;
  return [h, blend(EARTH, FAR, step(4, 40, o)), 0, 1];
};
