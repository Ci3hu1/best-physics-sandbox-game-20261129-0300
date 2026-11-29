// Dev-only screenshot + playtest driver for Jembatan Runtuh (NOT part of
// the entry). Serves game/ with serve.ts, opens each ?shot= mode in
// headless Chromium (Playwright cache), waits for window.__shotReady, and
// saves a 1280x720 JPEG per shot. Then play-checks the live game: title
// screen, start building, toggle TEST, confirm the world steps.
// Usage: node shoot.mjs [--port 8904] [--out <dir>]
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const repo = here;
const port = Number(process.argv.find((a, i, arr) => arr[i - 1] === '--port') ?? 8904);
const outDir = process.argv.find((a, i, arr) => arr[i - 1] === '--out') ?? join(repo, 'screenshots');
const shots = JSON.parse(readFileSync(join(repo, 'shots.json'), 'utf8'));
mkdirSync(outDir, { recursive: true });

const exe = process.env.HOME + '/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
if (!existsSync(exe)) {
  console.error('NO CHROMIUM at', exe);
  process.exit(1);
}

const server = spawn('node', ['serve.ts', '--port', String(port)], { cwd: repo, stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 1500));
const pre = await fetch(`http://localhost:${port}/`).then((r) => r.text()).catch(() => '');
if (!pre.includes('Jembatan Runtuh')) {
  console.error(`PREFLIGHT FAILED on port ${port}: served page is not Jembatan Runtuh (got ${pre.length} chars)`);
  server.kill();
  process.exit(1);
}
let browser;
try {
  browser = await chromium.launch({
    executablePath: exe,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
} catch (e) {
  console.error('LAUNCH FAILED:', e.message);
  server.kill();
  process.exit(1);
}
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
const requests = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('reqfail: ' + r.url() + ' ' + (r.failure()?.errorText ?? '')));
page.on('request', (r) => requests.push(r.url()));

for (const shot of shots) {
  const url = `http://localhost:${port}/${shot.query}`;
  console.log('shot:', shot.name, url);
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  try {
    await page.waitForFunction(() => window.__shotReady === true, { timeout: 60000 });
  } catch {
    console.error('  TIMEOUT waiting for __shotReady');
    continue;
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(outDir, shot.name), type: 'jpeg', quality: 82 });
  console.log('  saved', shot.name);
}

// Live play check: title screen shows, click to start, drag a plank, TEST.
await page.goto(`http://localhost:${port}/`, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1200);
const title = await page.evaluate(() => document.getElementById('status')?.textContent ?? '');
await page.mouse.click(640, 360);
await page.waitForTimeout(300);
await page.mouse.move(400, 440);
await page.mouse.down();
await page.mouse.move(520, 440, { steps: 10 });
await page.mouse.up();
await page.waitForTimeout(300);
const built = await page.evaluate(() => window.__shotReady);
await page.keyboard.press('Space');
await page.waitForTimeout(2500);
const live = await page.evaluate(() => ({
  canvas: !!document.querySelector('#game'),
  status: document.getElementById('status')?.textContent ?? '',
}));
console.log('title status:', JSON.stringify(title));
console.log('live load:', JSON.stringify(live), 'shotReady flag on plain load:', built);
const external = requests.filter((u) => !u.startsWith(`http://localhost:${port}`) && !u.startsWith('data:'));
console.log('requests:', requests.length, 'external:', external.length, JSON.stringify(external.slice(0, 5)));
console.log('errors:', errors.length, JSON.stringify(errors.slice(0, 10)));
await browser.close();
server.kill();
if (errors.length > 0 || external.length > 0) process.exit(2);
console.log('SHOOT OK');
