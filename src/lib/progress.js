// Downloads the lab's files and counts the bytes as they arrive, so the loading line shows what has really come in.
import SIZES from './sizes.js';

const got = {}; let tell = () => {};
export const total = Object.values(SIZES).reduce((a, b) => a + b, 0);
const sum = () => Object.values(got).reduce((a, b) => a + b, 0);
export function onProgress(f) { tell = f; f(sum(), total); }
// Gives an address in memory that the three.js loaders can read like any other.
export async function pull(url) {
  const name = url.split('?')[0], size = SIZES[name] ?? 0, r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${name}`);
  const parts = []; let n = 0;
  if (r.body?.getReader) { const reader = r.body.getReader(); for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); n += value.length; got[name] = Math.min(size, n); tell(sum(), total); } } else parts.push(await r.arrayBuffer());
  got[name] = size; tell(sum(), total); return URL.createObjectURL(new Blob(parts, { type: r.headers.get('content-type') ?? '' }));
}
