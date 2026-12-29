// Writes down how large the lab's code is, file by file, so that the loading screen can count it in as it arrives.
import { readFile, writeFile } from 'node:fs/promises';

const out = {}, add = async (file, base) => { if (out[file]) return; const text = await readFile(file, 'utf8'); out[file] = Buffer.byteLength(text); for (const [, name] of text.matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)) await add(`${base}${name}`, `${base}${name}`.replace(/[^/]+$/, '')); };
await add('assets/lab.js', 'assets/'); await writeFile('src/lib/code.js', `// Made by tools/code.mjs during the build: size of the lab's own code in bytes.\nexport default ${JSON.stringify(out)};\n`);
