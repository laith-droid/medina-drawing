// Smoke test: first the generator and pen checks (tools/check-city.js, check-pace.js), then headless: load
// the built page, let the brushes paint, fail on page errors or a blank canvas. Writes smoke.png for the PR.
// Usage: node tools/smoke.mjs [index.html] [seconds]
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Windows and doors only where there is a wall (throws on failure).
execFileSync(process.execPath, [fileURLToPath(new URL('./check-city.js', import.meta.url))], { stdio: 'inherit' });
// The pen slows in corners and the lifted brush lands where it should.
execFileSync(process.execPath, [fileURLToPath(new URL('./check-pace.js', import.meta.url))], { stdio: 'inherit' });

const file = path.resolve(process.argv[2] || 'index.html');
const secs = Number(process.argv[3] || 12);
const errors = [];
const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => errors.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(pathToFileURL(file).href + '?brushes=20&seed=1234');
await page.waitForTimeout(secs * 1000);

// Share of pixels that differ from the paper colour, measured on a real
// screenshot (works whatever mix of canvases/SVG the page uses).
const shot = await page.screenshot({ path: 'smoke.png' });
const ink = await page.evaluate(async (b64) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const W = 480, H = 270, o = document.createElement('canvas'); o.width = W; o.height = H;
  const g = o.getContext('2d'); g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  // paper colour = the most common pixel
  const freq = new Map(); let best = 0, paper = 0;
  for (let i = 0; i < d.length; i += 4) { const k = (d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3); const f = (freq.get(k) || 0) + 1; freq.set(k, f); if (f > best) { best = f; paper = i; } }
  const [r0, g0, b0] = [d[paper], d[paper + 1], d[paper + 2]];
  let n = 0;
  for (let i = 0; i < d.length; i += 4)
    if (Math.abs(d[i] - r0) + Math.abs(d[i + 1] - g0) + Math.abs(d[i + 2] - b0) > 60) n++;
  return n / (W * H);
}, shot.toString('base64'));
await browser.close();

console.log(`ink coverage after ${secs}s: ${(ink * 100).toFixed(2)}%`);
if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exit(1); }
if (ink < 0.005) { console.error('canvas looks blank: nothing was drawn'); process.exit(1); }
console.log('smoke OK');
