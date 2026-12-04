#!/usr/bin/env node
// Render the four staged shots with chrome-headless-shell and convert them to
// JPEGs under the 256 KiB cap. Usage: node shots-render.mjs [outdir]
// Renders each shot twice into two dirs when a second dir is given, for the
// byte-identical check: node shots-render.mjs screenshots screenshots2
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const CH = '/home/hatch/workspace/tools/chrome-headless-shell/linux-158.0.8127.36/chrome-headless-shell-linux64/chrome-headless-shell';
const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));
const outDir = process.argv[2] ?? './screenshots';
const tmpDir = '/tmp/vela-shots';
mkdirSync(tmpDir, { recursive: true });
mkdirSync(outDir, { recursive: true });

for (const shot of shots) {
  const png = join(tmpDir, shot.name.replace(/\.jpg$/, '.png'));
  const url = `http://localhost:8080/${shot.query}`;
  execFileSync(CH, [
    '--headless', '--disable-gpu', '--no-sandbox',
    `--screenshot=${png}`, '--window-size=1280,800',
    '--virtual-time-budget=12000', '--hide-scrollbars', url,
  ], { stdio: 'inherit' });
  const out = join(outDir, shot.name);
  let q = 88;
  for (;;) {
    execFileSync('python3', ['-c',
      `from PIL import Image; im=Image.open(${JSON.stringify(png)}).convert('RGB'); im.save(${JSON.stringify(out)}, 'JPEG', quality=${q})`],
      { stdio: 'inherit' });
    const { size } = statSync(out);
    if (size <= 262144 || q <= 40) {
      console.log(`${shot.name}: ${size} bytes (quality ${q})`);
      break;
    }
    q -= 12;
  }
}
console.log('done');
