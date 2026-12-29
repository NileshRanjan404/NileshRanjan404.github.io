// Writes the size of every file the lab needs, for the loading line. Runs as part of the build.
import { statSync, writeFileSync } from 'node:fs';
const files = ['assets/models/robot.glb', ...['lab.glb', 'light.json', 'lab_a.webp', 'lab_b.webp', 'floor_a.webp', 'floor_b.webp'].map((f) => `assets/lab/${f}`)];
writeFileSync('src/lib/sizes.js', `// Written by tools/sizes.mjs\nexport default ${JSON.stringify(Object.fromEntries(files.map((f) => [f, statSync(f).size])), null, 2)};\n`);
