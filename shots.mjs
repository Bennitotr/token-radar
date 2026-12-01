// Regenerate the three screenshots from the built /output dashboard.
// Usage: NODE_PATH=<npx playwright node_modules> node shots.mjs <outDir>
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const out = process.argv[2] || 'out';
const here = fileURLToPath(new URL('.', import.meta.url));
const page = 'file://' + join(here, out, 'dashboard', 'index.html');
const shotsDir = join(here, out, 'screenshots');

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 1600 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
await p.goto(page, { waitUntil: 'networkidle' });
await p.waitForSelector('tbody tr');

// 1 — the board
await p.screenshot({ path: join(shotsDir, '1-board.png') });

// 2 — a detail view. Use a viewport wide enough that the 460px right drawer sits fully
// inside the frame with the dimmed board still visible on the left.
await p.setViewportSize({ width: 1400, height: 1600 });
await p.click('tbody tr');
await p.waitForSelector('.drawer.open');
await p.waitForTimeout(250);
await p.screenshot({ path: join(shotsDir, '2-detail.png') });
await p.keyboard.press('Escape');
await p.setViewportSize({ width: 1280, height: 1600 });

// 3 — a filtered view (search + category)
await p.fill('input[type="search"]', 'monad');
await p.waitForTimeout(200);
await p.screenshot({ path: join(shotsDir, '3-filtered.png') });

await browser.close();
console.log('wrote 1-board.png, 2-detail.png, 3-filtered.png to', shotsDir);