// A small version of ball_detector.py: a yellow threshold in HSV, then the biggest round blob.
// px is RGBA, bottom row first (as WebGL returns it). Same colour range as the robot: H 20-35 (of 180), S and V over 100 (of 255).
export function findBall(px, w, h, mask = new Uint8Array(w * h)) {
  mask.fill(0);
  for (let i = 0, p = 0; i < mask.length; i++, p += 4) {
    const r = px[p], g = px[p + 1], b = px[p + 2], v = Math.max(r, g, b), d = v - Math.min(r, g, b);
    if (v < 100 || (d * 255) / v < 100 || v !== r) continue;
    const hue = (30 * (g - b)) / d;                    // OpenCV's half degrees; yellow always has red on top here
    if (hue >= 20 && hue <= 35) mask[i] = 1;
  }
  let best = null;
  const stack = [];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 1) continue;
    let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    stack.push(i); mask[i] = 2;
    while (stack.length) {
      const j = stack.pop(), x = j % w, y = (j / w) | 0;
      n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && mask[j - 1] === 1) { mask[j - 1] = 2; stack.push(j - 1); }
      if (x < w - 1 && mask[j + 1] === 1) { mask[j + 1] = 2; stack.push(j + 1); }
      if (y > 0 && mask[j - w] === 1) { mask[j - w] = 2; stack.push(j - w); }
      if (y < h - 1 && mask[j + w] === 1) { mask[j + w] = 2; stack.push(j + w); }
    }
    const r = Math.max(x1 - x0, y1 - y0) / 2 + 0.5, fill = n / (Math.PI * r * r);
    if (r < 3 || fill < 0.45) continue;                // 3 px here is 6 px in the robot's 640-wide image
    if (!best || fill * r * r > best.score) best = { u: (x0 + x1) / 2 + 0.5, v: h - (y0 + y1) / 2 - 0.5, r, score: fill * r * r };
  }
  return best;
}
