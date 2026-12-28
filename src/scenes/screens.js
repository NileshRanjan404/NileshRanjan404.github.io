// What the monitors in the hall show. Everything here comes from the projects: photos, recordings, scores,
// the planner's 18 candidate paths, and the distances the hall's own scanner measured around itself.
import * as THREE from 'three';

const INK = '#E6EDF3', SOFT = '#94A3B8', YELLOW = '#FFD43B', FONT = 'Inter, system-ui, sans-serif';
const image = (src) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = src; });

export async function paintScreens(slice, done) {
  const c = document.createElement('canvas'), S = 512; c.width = S * 4; c.height = S * 2; const g = c.getContext('2d');
  const [top, space, yolo] = await Promise.all(['assets/robot-top.jpg', 'assets/space-invaders.jpg?v=2', 'assets/yolo.jpg'].map(image));
  // Each picture is a square on the canvas that is stretched to its monitor, so drawing is scaled the other way.
  const cell = (n, aspect, draw) => { g.save(); g.translate((n % 4) * S, Math.floor(n / 4) * S); g.beginPath(); g.rect(0, 0, S, S); g.clip(); g.fillStyle = '#070c15'; g.fillRect(0, 0, S, S); const H = 400; g.scale(S / (H * aspect), S / H); draw(H * aspect, H); g.restore(); };
  const text = (s, x, y, size = 22, color = INK, weight = 600, align = 'left') => { g.font = `${weight} ${size}px ${FONT}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
  const cover = (i, x, y, w, h) => { if (!i) return; const k = Math.max(w / i.width, h / i.height); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.drawImage(i, x + (w - i.width * k) / 2, y + (h - i.height * k) / 2, i.width * k, i.height * k); g.restore(); };
  const plan = (w, h, title) => {
    text(title, 24, 42, 24); const x = w / 2, y = h / 2 + 22, k = (h - 90) / 64;
    g.strokeStyle = '#24344d'; g.lineWidth = 1.5; for (const r of [8, 16, 24, 32]) { g.beginPath(); g.arc(x, y, r * k, 0, 7); g.stroke(); }
    if (slice) { g.fillStyle = YELLOW; for (let a = 0; a < 360; a++) { const r = (a * Math.PI) / 180, d = slice[a] * k; g.beginPath(); g.arc(x + Math.cos(r) * d, y + Math.sin(r) * d, 2.3, 0, 7); g.fill(); } }
    g.fillStyle = INK; g.fillRect(x - 5, y - 5, 10, 10);
  };
  cell(0, 1.67, (w, h) => {                                 // the planner's fan of paths
    text('Planner: 18 candidate paths', 24, 42, 24); const x = w / 2, y = h - 40;
    for (let i = 0; i < 18; i++) { const a = ((i - 8.5) / 8.5) * 1.25, best = i === 11; g.strokeStyle = best ? YELLOW : '#5d7598'; g.lineWidth = best ? 7 : 3; g.beginPath(); g.moveTo(x, y); for (let s = 0; s <= 1; s += 0.05) { const t = a * s; g.lineTo(x + Math.sin(t) * s * 270, y - Math.cos(t * 0.7) * s * 270); } g.stroke(); }
    g.fillStyle = INK; g.fillRect(x - 14, y - 20, 28, 40); g.fillStyle = '#E2521D'; g.beginPath(); g.arc(x + 118, 118, 16, 0, 7); g.fill();
  });
  cell(1, 1.67, (w, h) => { cover(top, 0, 0, w, h); g.fillStyle = '#0b0f17cc'; g.fillRect(0, h - 58, w, 58); text('The real robot, from above', 24, h - 21, 24); });
  cell(2, 1.4, (w, h) => { g.strokeStyle = '#1d3a33'; for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo((w / 8) * i, 0); g.lineTo((w / 8) * i, h); g.moveTo(0, (h / 8) * i); g.lineTo(w, (h / 8) * i); g.stroke(); } g.strokeStyle = '#7fe0b0'; g.lineWidth = 6; for (const o of [0.3, 0.7]) { g.beginPath(); for (let x = 0; x < w; x++) g.lineTo(x, h * o + (Math.floor((x + o * 60) / 44) % 2 ? 40 : -40)); g.stroke(); } });
  cell(3, 1.66, (w, h) => plan(w, h, 'Flat LiDAR slice of this hall'));
  cell(4, 1.05, (w, h) => cover(space, 0, 0, w, h));
  cell(5, 3.13, (w, h) => { g.fillStyle = '#111b2b'; g.fillRect(0, 0, w, h); text('SPACE INVADERS', w / 2, h / 2 + 46, 132, YELLOW, 800, 'center'); });
  cell(6, 1.65, (w, h) => {
    text('Eureka-lite: the loop', 30, 60, 30); ['Write a reward', 'Train the hopper', 'Score the result', 'Rewrite the reward'].forEach((s, i) => { const y = 130 + i * 66; g.fillStyle = i === 3 ? YELLOW : '#2b3d5a'; g.fillRect(30, y - 26, 10, 38); text(s, 60, y + 4, 28, i === 3 ? YELLOW : INK); });
  });
  cell(7, 1.67, (w, h) => cover(yolo, 0, 0, w, h));
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  // The model stores picture coordinates from the top, so the texture is not flipped.
  done(t);
}

// Lettering on the building.
export function sign() {
  const make = (s, w, h, x, y, z, color) => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round((1024 * h) / w); const g = c.getContext('2d');
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${c.height * 0.72}px ${FONT}`; g.letterSpacing = `${c.height * 0.22}px`; g.fillText(s, 512 + c.height * 0.11, c.height * 0.54);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.position.set(x, y, z); return m;
  };
  return make('TEST ARENA', 7.4, 0.6, 0, 9.6, -34.42, '#ffc21a');
}
