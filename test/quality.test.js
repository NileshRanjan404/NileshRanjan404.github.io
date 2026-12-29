import test from 'node:test';
import assert from 'node:assert/strict';
import { Quality } from '../src/lib/quality.js';

const run = (q, gap, frames) => { for (let i = 0; i < frames; i++) q.frame(gap(q.value)); return q.value; };

test('a browser capped at 30 frames a second keeps full resolution', () => {
  assert.equal(run(new Quality(2), () => 33.3, 2000), 2);
});
test('a slow graphics chip gets a lower resolution that runs smoothly', () => {
  const q = new Quality(2), gap = (v) => Math.max(16.7, 12 * v * v);
  assert.ok(gap(run(q, gap, 600)) <= 26);
});
test('hidden pages and fast computers change nothing', () => {
  assert.equal(run(new Quality(2), () => 1000, 200), 2);
  assert.equal(run(new Quality(2), () => 8.3, 2000), 2);
});
test('trying more detail happens once at most, so the picture does not keep changing', () => {
  const q = new Quality(2), gap = (v) => Math.max(16.7, 12 * v * v); let changes = 0; for (let i = 0; i < 20000; i++) if (q.frame(gap(q.value))) changes++;
  assert.ok(changes <= 5, `${changes} changes`);
});
