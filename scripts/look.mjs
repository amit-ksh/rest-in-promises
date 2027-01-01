// Takes pictures of a running copy. Usage: node scripts/look.mjs http://localhost:4400
import { existsSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
const base = process.argv[2] || 'http://localhost:4400', only = process.argv[3];
mkdirSync('test-results', { recursive: true });
const executablePath = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath });
const s = await (await fetch(`${base}/api/state`)).json(), id = (f) => s.plants.find(f)?.id;
const big = id((p) => p.alive && p.note && p.days > 9), dead = id((p) => p.epitaph), old = id((p) => p.alive && p.seal);
const shots = { home: ['/?hour=11', 1360, 860], night: ['/?hour=23', 1360, 860, 'x'], dusk: [`/p/${big}?hour=18`, 1360, 860], dead: [`/p/${dead}?hour=11`, 1360, 860], sealed: [`/p/${old}?hour=8`, 1360, 860], pick: ['/?hour=11', 1360, 860, 'pick'], form: ['/?hour=11', 1360, 860, 'form'], phone: ['/?hour=11', 390, 844], phoneplant: [`/p/${big}?hour=11`, 390, 844], phoneform: ['/?hour=11', 390, 844, 'form'], all: ['/all', 1360, 860], y2026: ['/2026', 1360, 1100], how: ['/how', 1360, 860] };
await Promise.all(Object.entries(shots).filter(([k]) => !only || only.split(',').includes(k)).map(async ([name, [path, width, height, doing]]) => {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: width < 500 ? 2 : 1 });
  page.on('pageerror', (e) => console.log(name, e.message)); page.on('console', (m) => m.type() === 'error' && console.log(name, m.text()));
  await page.goto(base + path); await page.waitForTimeout(1500);
  if (doing === 'x') await page.click('text=Look around');
  if (doing === 'pick' || doing === 'form') await page.click('text=Plant mine');
  if (doing === 'form') await page.click('text=Choose for me');
  await page.waitForTimeout(2200);
  await page.screenshot({ path: `test-results/look-${name}.png` });
}));
await browser.close();
