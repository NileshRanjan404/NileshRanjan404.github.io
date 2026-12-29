// Every sound is made in the browser from oscillators and noise, so there is nothing to download.
// It is on from the start, at full level. Browsers hold back all sound until the first click, tap or key, so it begins
// there at the latest. Whoever switches it off finds it off the next time too.
let ctx = null, out = null, noise = null, beds = null, motor = null, on = false, last = {};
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
  pass: () => { hiss('bandpass', 200, 2600, 1.2, 0.35, 0.5, 0.7); },
};

// ---- the background of the three rooms. All of them run all the time, only their levels change, so nothing ever starts twice.
//   lab    the hum of the lab
//   yard   outside: the plant behind the walls and still, cold air
//   hall   the arena and the other test places: machines on standby, steady ventilation, now and then a small sound far off
// The air is noise at a fixed pitch and level. Noise that swells and falls is what sounds like the sea.
export const rooms = (c, to) => {
  const amp = (v, t = to) => { const g = c.createGain(); g.gain.value = v; g.connect(t); return g; }, long = c.createBuffer(2, c.sampleRate * 11, c.sampleRate), all = {};
  for (let k = 0; k < 2; k++) { const d = long.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  // Steady air: noise through filters that never move.
  const air = (low, high, v, t) => { const s = c.createBufferSource(), a = c.createBiquadFilter(), b = c.createBiquadFilter(), e = c.createBiquadFilter(); s.buffer = long; s.loop = true; a.type = b.type = 'lowpass'; a.frequency.value = b.frequency.value = high; a.Q.value = b.Q.value = 0.5; e.type = 'highpass'; e.frequency.value = low; e.Q.value = 0.5; s.connect(a); a.connect(b); b.connect(e); e.connect(amp(v, t)); s.start(0, Math.random() * 10); };
  const hums = (list, t) => { for (const [f, v, pan = 0] of list) { const o = c.createOscillator(), g = amp(v, t); o.frequency.value = f; if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; g.disconnect(); g.connect(p); p.connect(t); } o.connect(g); o.start(); } };
  all.lab = amp(0); hums([[50, 1], [100.4, 0.5], [151, 0.18]], all.lab); air(20, 260, 0.5, all.lab);
  all.yard = amp(0); hums([[50, 0.5], [99.7, 0.34], [149.6, 0.1], [199.4, 0.08]], all.yard); air(60, 170, 0.5, all.yard); air(180, 480, 0.2, all.yard);
  // The hall: two transformers a fraction of a hertz apart, a quiet chord of running equipment, and the ventilation.
  const hall = (all.hall = amp(0)); hums([[50, 0.4], [100, 0.42, -0.4], [100.23, 0.1, 0.5], [200.1, 0.2, -0.3], [299.8, 0.1, 0.3], [400.3, 0.035, -0.2], [146.8, 0.16, 0.6], [220.2, 0.13, -0.6], [329.8, 0.06, 0.4], [440.7, 0.035, -0.4]], hall); air(60, 200, 0.3, hall); air(220, 700, 0.42, hall); air(500, 1500, 0.045, hall);
  // Far-off sounds go through the echo of a big room.
  const size = 1.9, ir = c.createBuffer(2, c.sampleRate * size, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let y = 0; for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate, q = 0.5 - 0.42 * (t / size); y += ((Math.random() * 2 - 1) - y) * q; d[i] = y * Math.exp(-t * 3.4) * Math.min(1, t / 0.012); } }
  const echo = c.createConvolver(); echo.buffer = ir; echo.connect(amp(2.6, hall)); const far = amp(0.5, echo); far.connect(amp(0.3, hall));
  const beep = (type, f0, f1, v, at, len, cut = 1200) => { const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = cut; g.connect(f); f.connect(far); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + len * 0.2); g.gain.setValueAtTime(v, at + len * 0.7); g.gain.linearRampToValueAtTime(0, at + len); o.connect(g); o.start(at); o.stop(at + len + 0.05); };
  const FAR = [
    (t) => { const f = 90 + Math.random() * 50, l = 0.5 + Math.random() * 0.7; beep('sawtooth', f, f * 1.7, 0.5, t, l, 620); beep('sawtooth', f * 1.7, f * 1.2, 0.4, t + l + 0.12, l * 0.5, 620); },        // a joint moves and settles
    (t) => { beep('sine', 150, 70, 1.1, t, 0.09); beep('sine', 120, 62, 0.8, t + 0.28, 0.09); },                                                                                                       // a relay, on and off
    (t) => { const f = [392, 440, 523][Math.floor(Math.random() * 3)]; beep('sine', f, f, 0.26, t, 0.16); beep('sine', f * 1.5, f * 1.5, 0.2, t + 0.2, 0.22); },                                          // a test bench reports
  ];
  let was = -1; all.detail = (t) => { let i = Math.floor(Math.random() * FAR.length); if (i === was) i = (i + 1) % FAR.length; was = i; FAR[i](t); };
  const FULL = { lab: 0.05, yard: 0.05, hall: 0.055 }; all.go = (name, slow = 0.7) => { for (const k of Object.keys(FULL)) { const g = all[k].gain; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(k === name ? FULL[k] : 0, c.currentTime, slow); } }; return all;
};
let room = 'lab';
const LEVEL = 1, SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
let tellAll = () => {};
const build = () => {
  ctx = new (window.AudioContext ?? window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0; const lift = ctx.createGain(), cap = ctx.createDynamicsCompressor(); lift.gain.value = 1.9; Object.entries({ threshold: -9, knee: 6, ratio: 14, attack: 0.002, release: 0.16 }).forEach(([k, v]) => { cap[k].value = v; }); out.connect(lift); lift.connect(cap); cap.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  beds = rooms(ctx, out); beds.go(room, 0.01);
  motor = { o: ctx.createOscillator(), g: gain(0) }; motor.o.type = 'sawtooth'; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; motor.o.connect(f); f.connect(motor.g); motor.o.start();
  ctx.onstatechange = () => { if (on) level(); tellAll(); };
};
const level = (v = on && !document.hidden) => { out.gain.cancelScheduledValues(now()); out.gain.setTargetAtTime(v ? LEVEL : 0, now(), v ? 0.35 : 0.12); };
const live = () => on && !!ctx && ctx.state === 'running' && !document.hidden;
// Both bundles of the page share this one object.
export const sound = (window.siteSound ??= {
  get on() { return on; },
  get waiting() { return on && ctx?.state !== 'running'; },               // on, but the browser is still holding it back
  listen(f) { tellAll = f; f(); },
  start() {
    // Every click, tap or key wakes the sound if the browser holds it back, also later on: phones stop it after a call.
    const go = () => { if (on && ctx && ctx.state !== 'running') ctx.resume()?.catch?.(() => {}); }; for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, go, { capture: true, passive: true });
    let kept = null; try { kept = localStorage.getItem('sound'); } catch { /* private window */ } if (kept === '' || kept === '0') return; on = true; try { build(); ctx.resume()?.catch?.(() => {}); level(); } catch { on = false; }
  },
  set(v) { on = v; try { localStorage.setItem('sound', v ? '1' : '0'); } catch { /* private window */ } if (v && !ctx) build(); if (ctx) { if (v) ctx.resume(); level(); } tellAll(); },
  play(name, gap = 0.05) { if (!live() || now() - (last[name] ?? -9) < gap) return; last[name] = now(); SOUNDS[name]?.(); },
  // One soft bell of a five-note scale, so that any order of notes sounds well.
  note(n, k = 1) { if (!live() || now() - (last.note ?? -9) < 0.03) return; last.note = now(); const f = 392 * 2 ** (SCALE[((n % 10) + 10) % 10] / 12); tone('sine', f, f, 0.13 * k, 0.004, 0.9); tone('sine', f * 2.01, f * 2, 0.045 * k, 0.003, 0.5); },
  // How fast the robot is going, 0 to 1. Silent at rest.
  drive(v) { if (!motor) return; const k = Math.min(1, Math.abs(v)); motor.g.gain.setTargetAtTime(k > 0.02 ? 0.02 + k * 0.03 : 0, now(), 0.08); motor.o.frequency.setTargetAtTime(70 + k * 130, now(), 0.08); },
  // Which of the three rooms the visitor is in: 'lab', 'yard' or 'hall'. One fades into the other.
  room(name) { if (name === room) return; room = name; beds?.go(name); this.drive(0); },
});
// Something small happens far off in the hall every 7 to 18 seconds, never twice the same in a row.
(function next() { setTimeout(() => { if (live() && room === 'hall' && beds) beds.detail(now() + 0.05); next(); }, 7000 + Math.random() * 11000); })();
document.addEventListener('visibilitychange', () => { if (ctx && on) level(); });
