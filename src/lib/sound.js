// Every sound is made in the browser from oscillators and noise, so there is nothing to download.
// It is on from the start, at full level. Browsers hold back all sound until the first click, tap or key, so it begins
// there at the latest. Whoever switches it off finds it off the next time too.
let ctx = null, out = null, noise = null, hum = null, motor = null, burn = null, wind = null, on = false, last = {};
const now = () => ctx.currentTime;
const gain = (v, to = out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
const env = (peak, attack, decay, at = now()) => { const g = gain(0); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay); return g; };
const tone = (type, f0, f1, peak, attack, decay, wait = 0) => { const o = ctx.createOscillator(), at = now() + wait; o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + attack + decay); o.connect(env(peak, attack, decay, at)); o.start(at); o.stop(at + attack + decay + 0.05); };
const hiss = (type, f0, f1, q, peak, attack, decay, wait = 0) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), at = now() + wait; s.buffer = noise; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + attack + decay); s.connect(f); f.connect(env(peak, attack, decay, at)); s.start(at, Math.random()); s.stop(at + attack + decay + 0.05); };

const SOUNDS = {
  tick: () => { tone('sine', 1900, 1500, 0.05, 0.002, 0.05); },
  use: () => { tone('sine', 520, 780, 0.12, 0.005, 0.12); tone('sine', 780, 1170, 0.08, 0.005, 0.18, 0.07); },
  relay: () => { hiss('bandpass', 2400, 900, 3, 0.4, 0.001, 0.05); tone('sine', 110, 70, 0.4, 0.003, 0.22); },
  servo: () => { tone('sawtooth', 210, 340, 0.035, 0.03, 0.34); tone('square', 420, 640, 0.012, 0.03, 0.34); },
  part: () => { hiss('bandpass', 3200, 5200, 6, 0.16, 0.004, 0.09); tone('sine', 300, 460, 0.05, 0.01, 0.2); },
  scan: () => { hiss('bandpass', 500, 4200, 5, 0.12, 0.35, 0.8); },
  lift: () => { tone('sine', 60, 42, 0.3, 0.004, 0.16); tone('sawtooth', 54, 82, 0.05, 0.25, 1.2); hiss('lowpass', 260, 640, 1, 0.13, 0.2, 1.2); },
  stop: () => { tone('sine', 78, 44, 0.42, 0.004, 0.24); hiss('bandpass', 900, 380, 2, 0.16, 0.002, 0.09); },
  no: () => { tone('triangle', 200, 130, 0.12, 0.004, 0.14); },
  yes: () => { [660, 880, 1320].forEach((f, i) => tone('sine', f, f, 0.08, 0.005, 0.35, i * 0.07)); },
  door: () => { hiss('lowpass', 90, 420, 1, 0.9, 0.35, 1.6); tone('sine', 46, 62, 0.4, 0.3, 1.6); hiss('bandpass', 1800, 700, 2, 0.35, 0.002, 0.12, 0.3); },
  knock: () => { tone('sine', 190, 90, 0.3, 0.002, 0.12); hiss('bandpass', 1500, 500, 2, 0.22, 0.001, 0.06); },
  hop: () => { tone('sine', 240, 620, 0.16, 0.004, 0.16); hiss('highpass', 1600, 3600, 0.7, 0.1, 0.01, 0.3); },
  plate: () => { [523, 784, 1318, 2093].forEach((f, i) => tone('sine', f, f * 0.998, 0.1 / (i + 1), 0.002, 1.1)); hiss('bandpass', 3800, 1200, 3, 0.2, 0.001, 0.08); },
  pass: () => { hiss('bandpass', 200, 2600, 1.2, 0.35, 0.5, 0.7); },
};
const LEVEL = 1, SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
let tellAll = () => {};
const build = () => {
  ctx = new (window.AudioContext ?? window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0; const lift = ctx.createGain(), cap = ctx.createDynamicsCompressor(); lift.gain.value = 1.9; Object.entries({ threshold: -9, knee: 6, ratio: 14, attack: 0.002, release: 0.16 }).forEach(([k, v]) => { cap[k].value = v; }); out.connect(lift); lift.connect(cap); cap.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loop = (type, f, q, to) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(to); s.start(0, Math.random()); return b; };
  hum = gain(0.05); for (const [f, k] of [[50, 1], [100.4, 0.5], [151, 0.18]]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain(k, hum)); o.start(); } loop('lowpass', 260, 1, gain(0.5, hum));
  motor = { o: ctx.createOscillator(), g: gain(0) }; motor.o.type = 'sawtooth'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; motor.o.connect(f); f.connect(motor.g); motor.o.start();
  burn = gain(0); loop('bandpass', 5200, 1.2, burn); loop('lowpass', 420, 2, gain(0.5, burn)); wind = { g: gain(0), f: null }; wind.f = loop('bandpass', 340, 0.9, wind.g); const slow = ctx.createOscillator(), depth = ctx.createGain(); slow.frequency.value = 0.09; depth.gain.value = 170; slow.connect(depth); depth.connect(wind.f.frequency); slow.start();
  ctx.onstatechange = () => { if (on) level(); tellAll(); };
};
const level = (v = on && !document.hidden) => { out.gain.cancelScheduledValues(now()); out.gain.setTargetAtTime(v ? LEVEL : 0, now(), 0.12); };
const live = () => on && !!ctx && ctx.state === 'running' && !document.hidden;
// Both bundles of the page share this one object.
export const sound = (window.siteSound ??= {
  get on() { return on; },
  get waiting() { return on && ctx?.state !== 'running'; },               // on, but the browser is still holding it back
  listen(f) { tellAll = f; f(); },
  start() {
    let kept = null; try { kept = localStorage.getItem('sound'); } catch { /* private window */ } if (kept === '' || kept === '0') return; on = true; try { build(); ctx.resume()?.catch?.(() => {}); level(); } catch { on = false; return; }
    const names = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'], go = () => { if (on && ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); if (!on || ctx.state === 'running') for (const n of names) removeEventListener(n, go, true); }; for (const n of names) addEventListener(n, go, { capture: true, passive: true });
  },
  set(v) { on = v; try { localStorage.setItem('sound', v ? '1' : '0'); } catch { /* private window */ } if (v && !ctx) build(); if (ctx) { if (v) ctx.resume(); level(); } tellAll(); },
  play(name, gap = 0.05) { if (!live() || now() - (last[name] ?? -9) < gap) return; last[name] = now(); SOUNDS[name]?.(); },
  // One soft bell of a five-note scale, so that any order of notes sounds well.
  note(n, k = 1) { if (!live() || now() - (last.note ?? -9) < 0.03) return; last.note = now(); const f = 392 * 2 ** (SCALE[((n % 10) + 10) % 10] / 12); tone('sine', f, f, 0.13 * k, 0.004, 0.9); tone('sine', f * 2.01, f * 2, 0.045 * k, 0.003, 0.5); },
  // How fast the robot is going, 0 to 1. Silent at rest.
  drive(v) { if (!motor) return; const k = Math.min(1, Math.abs(v)); motor.g.gain.setTargetAtTime(k > 0.02 ? 0.02 + k * 0.03 : 0, now(), 0.08); motor.o.frequency.setTargetAtTime(70 + k * 130, now(), 0.08); },
  cut(v) { burn?.gain.setTargetAtTime(v * 0.16, now(), 0.05); },
  // Outside there is wind instead of the hum of the lab.
  outside(v) { if (!wind) return; wind.g.gain.setTargetAtTime(v ? 0.2 : 0, now(), 0.8); hum.gain.setTargetAtTime(v ? 0.012 : 0.05, now(), 0.8); },
});
document.addEventListener('visibilitychange', () => { if (ctx && on) level(); });
