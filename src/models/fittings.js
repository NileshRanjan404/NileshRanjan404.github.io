// Fasteners, connectors and wiring, placed from photos of the real robot (assets/robot-*.jpg).
// Everything here can be seen in a photo. The exact cable routes are a likeness, not a wiring diagram.
import * as THREE from 'three';

const STEP = 0.0254 * 2;                              // two header pins are 2.54 mm apart, so every second one is drawn

// b: { rod, box, wire, ring, tie } from rover.js, each adding one shape to a part
export function fittings(b, { pivots, servo }) {
  const { rod, box, wire, ring, tie } = b;
  const bolt = (id, x, y, z, parent) => { rod(id, 'steel', 0.062, 0.01, [x, y, z], 'y', 20, parent); rod(id, 'screw', 0.046, 0.034, [x, y + 0.02, z], 'y', 6, parent); rod(id, 'steel', 0.022, 0.13, [x, y + 0.07, z], 'y', 10, parent); };
  const terminal = (id, look, x, y, z, n, turn = 1) => {   // a screw terminal: a block with a screw and an opening for every wire
    box(id, look, [0.1, 0.09, n * 0.07], [x, y + 0.045, z]); box(id, look, [0.06, 0.03, n * 0.07], [x + turn * 0.015, y + 0.1, z]);
    for (let i = 0; i < n; i++) { const w = z + (i - (n - 1) / 2) * 0.07; rod(id, 'steel', 0.02, 0.006, [x + turn * 0.015, y + 0.117, w], 'y', 12); box(id, 'black', [0.006, 0.045, 0.045], [x - turn * 0.05, y + 0.038, w]); }
  };
  const cap = (id, x, y, z, r, h) => { rod(id, 'steel', r, h, [x, y + h / 2, z], 'y', 24); rod(id, 'black', r * 1.04, 0.02, [x, y + 0.01, z], 'y', 24); box(id, 'black', [r * 0.5, 0.004, r * 1.5], [x - r * 0.6, y + h, z]); };

  // chassis: the clamps are bolted to the base plate
  for (const s of [1, -1]) for (const x of [-0.2, 0.01, 0.22]) bolt('chassis', x, 0.155, s * 0.705);

  // LiDAR: a fixed foot with a groove under the turning head, and its cable down to the Pi
  wire('lidar', '#c9241f', 0.02, [[0.42, 1.19, 0.5], [0.62, 1.21, 0.53], [0.95, 1.21, 0.52], [1.2, 1.2, 0.38], [1.3, 1.2, 0.1], [1.24, 1.2, -0.3], [1.0, 1.21, -0.5], [0.82, 1.19, -0.58], [0.66, 1.06, -0.62], [0.6, 0.9, -0.64]]);
  wire('lidar', '#c9241f', 0.02, [[0.42, 1.19, 0.5], [0.24, 1.18, 0.46], [0.02, 1.12, 0.52], [-0.24, 1.0, 0.42], [-0.44, 0.93, 0.32], [-0.52, 0.82, 0.25], [-0.47, 0.775, 0.24]]);
  wire('lidar', '#121316', 0.024, [[0.5, 1.21, -0.24], [0.36, 1.27, -0.36], [0.24, 1.2, -0.5], [0.3, 0.98, -0.62], [0.62, 0.86, -0.64], [1.0, 0.84, -0.58], [1.36, 0.84, -0.42], [1.52, 0.86, -0.24], [1.44, 0.87, -0.1]]);
  tie('lidar', [1.0, 0.845, -0.58], 0.036, 'x');

  // Raspberry Pi: openings of the ports, the plugs in them, the 40 pins and a status light
  for (const z of [0, 0.18]) for (const y of [0.812, 0.884]) { box('pi', 'black', [0.006, 0.034, 0.115], [1.327, y, z]); }
  box('pi', 'black', [0.006, 0.08, 0.1], [1.327, 0.835, -0.19]);
  for (let i = 0; i < 20; i++) for (const z of [0.232, 0.258]) box('pi', 'gold', [0.012, 0.045, 0.012], [0.74 + (i - 9.5) * 0.0244, 0.872, z]);
  for (const [x, z] of [[0.48, -0.24], [0.48, 0.24], [1.05, -0.24], [1.05, 0.24]]) rod('pi', 'gold', 0.024, 0.02, [x, 0.765, z], 'y', 14);
  box('pi', 'ledGreen', [0.02, 0.012, 0.03], [0.46, 0.776, 0.12]);
  box('lidar', 'black', [0.17, 0.05, 0.1], [1.4, 0.884, -0.0]); box('camera', 'black', [0.17, 0.05, 0.1], [1.4, 0.812, 0.18]); box('arduino', 'plug', [0.17, 0.05, 0.1], [1.4, 0.812, 0]);

  // Arduino: the blue shield sits on the headers, with its rows of solder pins
  for (const x of [-0.16, 0.32]) for (let i = 0; i < 17; i++) rod('arduino', 'steel', 0.011, 0.022, [x, 0.975, -0.04 + (i - 8) * STEP], 'y', 6);
  terminal('arduino', 'green', -0.43, 0.738, 0.44, 2); terminal('arduino', 'green', -0.43, 0.738, 0.24, 2);
  box('arduino', 'ledGreen', [0.03, 0.01, 0.02], [0.2, 0.969, -0.42]);
  // the blue USB cable from the Pi, with its spare length coiled and tied
  { const p = [[1.48, 0.812, 0], [1.62, 0.8, -0.1], [1.66, 0.76, -0.34]]; const at = [1.5, 0.745, -0.5];
    for (let i = 0; i <= 34; i++) { const a = -0.9 - (i / 34) * Math.PI * 6.4, k = 1 - 0.1 * Math.sin(i * 1.7); p.push([at[0] + Math.cos(a) * 0.17 * k, at[1] - 0.03 + (i / 34) * 0.1, at[2] - Math.sin(a) * 0.12 * k + 0.02]); }
    p.push([1.1, 0.8, -0.5], [0.6, 0.78, -0.56], [0.2, 0.83, -0.62], [0.0, 0.87, -0.56]); wire('arduino', '#2c5fd0', 0.023, p, 260); tie('arduino', [1.5, 0.77, -0.375], 0.075, 'x', 0.9); }

  // power: converter with its terminal and capacitors, the yellow battery connector and the switch
  terminal('battery', 'blueBlock', -0.38, 0.778, -0.47, 2, -1); cap('battery', -0.38, 0.778, -0.33, 0.045, 0.1); cap('battery', -0.38, 0.778, -0.12, 0.045, 0.1); rod('battery', 'black', 0.05, 0.05, [-0.33, 0.8, -0.225], 'y', 8); box('battery', 'ledRed', [0.02, 0.01, 0.03], [-0.3, 0.79, -0.4]);
  box('battery', 'xt', [0.2, 0.09, 0.16], [0.02, 0.8, -0.71]); box('battery', 'grey', [0.1, 0.082, 0.15], [0.16, 0.8, -0.71]);
  for (const [s, c] of [[-0.035, '#c9241f'], [0.035, '#121316']]) {
    wire('battery', c, 0.021, [[0.62, 0.4, -0.3], [0.52, 0.5, -0.5 + s], [0.45, 0.6, -0.72 + s], [0.36, 0.74, -0.76 + s], [0.21, 0.8, -0.71 + s]]);
    wire('battery', c, 0.021, [[-0.08, 0.8, -0.71 + s], [-0.24, 0.84, -0.72 + s], [-0.42, 0.88, -0.66], [-0.5, 0.86, -0.52 + s], [-0.44, 0.82, -0.47 + s]]);
  }
  box('battery', 'label', [0.36, 0.004, 0.5], [0.73, 0.4315, 0]);

  // motor: round flanges with their screws, shaft collars, and the thin encoder wires going up to the Arduino
  for (const s of [1, -1]) {
    rod('motor', 'steel', 0.165, 0.02, [0, 0.337, s * 0.765], 'z', 40); rod('motor', 'steel', 0.075, 0.05, [0, 0.337, s * 0.79], 'z', 28);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; rod('motor', 'screw', 0.017, 0.012, [Math.cos(a) * 0.122, 0.337 + Math.sin(a) * 0.122, s * 0.78], 'z', 10); }
    rod('motor', 'white', 0.09, 0.13, [0, 0.337, s * 1.0], 'z', 28); rod('motor', 'screw', 0.02, 0.05, [0.0, 0.43, s * 1.0], 'y', 10);
  }
  ['#e8e8e4', '#2c5fd0', '#2f9a57', '#e3c02c', '#c9241f', '#121316'].forEach((c, i) => { const z = -0.1 + i * 0.035; wire('motor', c, 0.0085, [[0.02, 0.5, z], [-0.14, 0.58, z * 1.4], [-0.34, 0.57, z * 1.5 + 0.02], [-0.55, 0.62, z * 1.3 + 0.06], [-0.6, 0.76, z + 0.08], [-0.48, 0.86, z + 0.02], [-0.3, 0.9 + (i % 2) * 0.03, z - 0.02], [-0.19, 0.93, z - 0.06]]); });

  // driver board: screw terminals, capacitor, and its supply from the perfboard
  terminal('driver', 'green', -0.78, 0.368, -0.12, 2); terminal('driver', 'green', -0.78, 0.368, 0.04, 2); cap('driver', -0.55, 0.368, 0.17, 0.055, 0.17); box('driver', 'black', [0.12, 0.05, 0.2], [-0.55, 0.393, -0.1]);
  for (const [x, z] of [[-0.81, -0.21], [-0.81, 0.21], [-0.45, -0.21], [-0.45, 0.21]]) rod('driver', 'steel', 0.022, 0.02, [x, 0.375, z], 'y', 12);
  [['#c9241f', 0.4, 0.08], ['#121316', 0.47, 0.01]].forEach(([c, z, w]) => wire('driver', c, 0.02, [[-0.84, 0.41, w], [-0.95, 0.46, w + 0.04], [-0.96, 0.62, z - 0.08], [-0.76, 0.78, z], [-0.5, 0.78, z]]));
  [['#c9241f', -0.09], ['#121316', -0.155]].forEach(([c, z]) => wire('driver', c, 0.014, [[-0.84, 0.41, z], [-0.92, 0.46, z - 0.03], [-0.86, 0.56, z - 0.12], [-0.55, 0.57, -0.24], [-0.3, 0.52, -0.2], [-0.1, 0.49, -0.12]]));

  // steering: a stud with washer and nut through each knuckle, screws where the links meet, and the servo's horn and cable
  pivots.forEach((p) => { rod('steering', 'steel', 0.075, 0.01, [0, 0.112, 0], 'y', 24, p); rod('steering', 'steel', 0.056, 0.014, [0, 0.122, 0], 'y', 24, p); rod('steering', 'screw', 0.045, 0.036, [0, 0.146, 0], 'y', 6, p); rod('steering', 'steel', 0.022, 0.18, [0, 0.18, 0], 'y', 12, p);
    ring('steering', 'steel', 0.105, 0.018, [0, 0, Math.sign(p.position.z) * 0.29], p); });
  for (const z of [0.45, -0.45]) rod('steering', 'screw', 0.03, 0.02, [1.055, 0.4, z], 'y', 16);
  ['#7a4a22', '#c9241f', '#e08a1e'].forEach((c, i) => { const o = i * 0.022; wire('steering', c, 0.01, [[1.43 + o, 0.15, -0.3], [1.36 + o, 0.1, -0.44], [1.14, 0.1 + o * 0.3, -0.45 - o], [0.62, 0.1, -0.44 - o], [0.38, 0.22, -0.47 - o], [0.38, 0.6, -0.56 - o], [0.3, 0.78, -0.56 - o], [0.24, 0.9, -0.5 - o]]); });

  // camera: lens ring, clip and its cable with the spare length tied
  wire('camera', '#15161a', 0.022, [[1.82, 0.9, 0.12], [1.68, 0.98, 0.24], [1.6, 0.96, 0.4], [1.66, 0.8, 0.52], [1.52, 0.75, 0.58], [1.38, 0.78, 0.46], [1.44, 0.84, 0.34], [1.6, 0.84, 0.36], [1.62, 0.78, 0.5], [1.46, 0.76, 0.52], [1.42, 0.8, 0.36], [1.54, 0.82, 0.22], [1.48, 0.812, 0.18]], 160);
  tie('camera', [1.52, 0.79, 0.54], 0.06, 'x', -0.6);
}
