// Every sound is made in the browser from oscillators and noise, so there is nothing to download. Off until the visitor turns it on.
let ctx = null, out = null, noise = null, hum = null, motor = null, on = false, last = {};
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
  pass: () => { hiss('bandpass', 200, 2600, 1.2, 0.35, 0.5, 0.7); },
};
export const sound = {
  get on() { return on; },
  set(v) {
    on = v; try { localStorage.setItem('sound', v ? '1' : ''); } catch { /* private window */ }
    if (v && !ctx) {
      ctx = new (window.AudioContext ?? window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0; out.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      hum = gain(0.05); for (const [f, k] of [[50, 1], [100.4, 0.5], [151, 0.18]]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain(k, hum)); o.start(); }
      const air = ctx.createBufferSource(), lp = ctx.createBiquadFilter(); air.buffer = noise; air.loop = true; lp.type = 'lowpass'; lp.frequency.value = 260; air.connect(lp); lp.connect(gain(0.5, hum)); air.start();
      motor = { o: ctx.createOscillator(), g: gain(0) }; motor.o.type = 'sawtooth'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; motor.o.connect(f); f.connect(motor.g); motor.o.start();
    }
    if (ctx) { ctx.resume(); out.gain.cancelScheduledValues(now()); out.gain.setTargetAtTime(v ? 0.55 : 0, now(), 0.12); }
  },
  play(name, gap = 0.05) { if (!on || !ctx || document.hidden || now() - (last[name] ?? -9) < gap) return; last[name] = now(); SOUNDS[name]?.(); },
  // How fast the robot is going, 0 to 1. Silent at rest.
  drive(v) { if (!motor) return; const k = Math.min(1, Math.abs(v)); motor.g.gain.setTargetAtTime(k > 0.02 ? 0.02 + k * 0.03 : 0, now(), 0.08); motor.o.frequency.setTargetAtTime(70 + k * 130, now(), 0.08); },
};
document.addEventListener('visibilitychange', () => { if (ctx && on) out.gain.setTargetAtTime(document.hidden ? 0 : 0.55, now(), 0.1); });
