// Plays the built app in Chrome, in practice mode, with a clock it can move. Run `npm run build` first.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createHttp } from 'node:http';
import { createServer } from 'node:net';
import { ed25519 } from '@noble/curves/ed25519.js';
import bs58 from 'bs58';
import { chromium } from 'playwright-core';

const FILE = '.data/e2e.json', OUT = 'test-results';
mkdirSync(OUT, { recursive: true });
rmSync(FILE, { force: true });
const port = await new Promise((r) => { const s = createServer().listen(0, () => { const { port } = s.address(); s.close(() => r(port)); }); });
const base = `http://localhost:${port}`;
// Stands in for GitHub: one person with a busy project, a dropped one and one from another year.
const commit = (d, w) => ({ committedDate: `${d}T10:00:00Z`, messageHeadline: w });
const LOGS = { 'big-idea': [commit('2026-12-30', 'Ship it'), commit('2026-12-29', 'Almost there'), commit('2026-10-02', 'Start')], 'old-hope': [commit('2026-03-04', 'Fix the fix'), commit('2026-03-01', 'Hello world')], locked: [commit('2026-12-30', 'Lock the door')], 'handed-over': [commit('2026-05-09', 'Hand over the keys')] };
const repo = (name, createdAt, pushedAt, isArchived = false, topics = []) => ({ isArchived, repositoryTopics: { nodes: topics.map((t) => ({ topic: { name: t } })) }, name, url: `https://github.com/tess-ter/${name}`, description: null, createdAt, pushedAt, primaryLanguage: null, defaultBranchRef: { target: { oid: 'a', ...(LOGS[name] ?? [{}])[0], history: { totalCount: LOGS[name]?.length ?? 1 } } } });
let asked = 0, pushedAt = '2026-12-30T10:00:00Z';
const github = createHttp((q, r) => { let b = ''; q.on('data', (d) => (b += d)).on('end', () => {
  asked++; const { query } = JSON.parse(b), out = (data, errors) => r.end(JSON.stringify({ data, errors }));
  if (!/tess-ter/i.test(query)) return out({ user: null }, [{ type: 'NOT_FOUND', message: 'no' }]);
  if (query.includes('l0:')) return out(Object.fromEntries([...query.matchAll(/(l\d+): (user|repository)/g)].map(([, k, t]) => { const r = { nameWithOwner: 'Tess-Ter/big-idea', pushedAt, isPrivate: false }; return [k, t === 'user' ? { repositories: { nodes: [r] } } : r]; })));
  if (query.includes('contributionsCollection')) return out({ user: Object.fromEntries(Array.from({ length: 12 }, (_, m) => [`m${m}`, { restrictedContributionsCount: 5, contributionCalendar: { totalContributions: 5 + m * 3 } }])) });
  if (query.includes('search(')) return out({ user: { login: 'Tess-Ter' }, search: { nodes: [repo('big-idea', '2026-10-02T10:00:00Z', '2026-12-30T10:00:00Z'), repo('old-hope', '2026-03-01T10:00:00Z', '2026-03-04T10:00:00Z'), repo('locked', '2026-12-01T10:00:00Z', '2026-12-30T10:00:00Z', true), repo('handed-over', '2026-05-01T10:00:00Z', '2026-05-09T10:00:00Z', true, ['delivered']), repo('ancient', '2024-03-01T10:00:00Z', '2026-12-30T10:00:00Z')] } });
  const names = [...query.matchAll(/name: "([^"]+)"/g)].map((m) => m[1]);
  if (query.includes('pageInfo')) { const l = LOGS[names[0]]; return out({ repository: { isPrivate: false, defaultBranchRef: { target: { oid: 'a', history: { totalCount: l.length, pageInfo: { hasNextPage: false }, nodes: l } } } } }); }
  out(Object.fromEntries(names.map((n, i) => [`r${i}`, { object: { history: { nodes: LOGS[n].slice(-1) } } }])));
}); });
await new Promise((r) => github.listen(0, '127.0.0.1', r));
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], {
  env: { ...process.env, PRACTICE_FILE: FILE, SPONSOR_SECRET_KEY: '', GEMINI_API_KEY: '', GITHUB_TOKEN: 'test', GITHUB_API: `http://127.0.0.1:${github.address().port}`, SITE_URL: base }, stdio: ['ignore', 'pipe', 'pipe'],
});
let log = ''; server.stdout.on('data', (d) => (log += d)); server.stderr.on('data', (d) => (log += d));
const store = () => (existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { offset: 0, rows: [] });
const shift = (hours) => { mkdirSync('.data', { recursive: true }); const s = store(); s.offset += hours * 3600; writeFileSync(FILE, JSON.stringify(s)); };

// A second, separate implementation of the signing, so a format change cannot slip through.
const person = () => { const secret = ed25519.utils.randomSecretKey(); return { secret, id: bs58.encode(ed25519.getPublicKey(secret)) }; };
let ip = 0;
const act = async (who, move, signer = who) => {
  const sig = bs58.encode(ed25519.sign(new TextEncoder().encode(`DBQD1 ${JSON.stringify(move)}`), signer.secret));
  const res = await fetch(`${base}/api/act`, { method: 'POST', headers: { 'x-forwarded-for': `10.0.0.${ip++ % 250}` }, body: JSON.stringify({ move, sig }) });
  return { status: res.status, body: await res.json() };
};
const checks = [];
const ok = (name, value) => { assert.ok(value, name); checks.push(name); };
let browser;
try {
  for (let i = 0; ; i++) { try { if ((await fetch(`${base}/api/state`)).ok) break; } catch {} if (i > 80) throw new Error('server did not start'); await new Promise((r) => setTimeout(r, 200)); }
  const executablePath = process.env.CHROME || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
  browser = await chromium.launch({ executablePath });
  const problems = [];
  const open = async (size, extra = {}) => {
    const ctx = await browser.newContext({ viewport: size, timezoneId: 'Asia/Kolkata', reducedMotion: 'reduce', ...extra });
    const page = await ctx.newPage(); page.setDefaultTimeout(10_000);
    page.on('console', (m) => m.type() === 'error' && !/409|400/.test(m.text()) && problems.push(m.text()));
    page.on('pageerror', (e) => problems.push(e.message));
    return page;
  };
  const shot = async (page, name, fullPage = true) => {
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(`${name} does not scroll sideways`, over <= 0);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
  };
  const desk = { width: 1360, height: 860 }, phone = { width: 390, height: 844 };
  const a = await open(desk), b = await open(phone, { hasTouch: true, isMobile: true });

  const tap = async (page, spot) => { await page.waitForTimeout(700); const q = await page.evaluate((n) => { const g = window.garden.screen(n), r = document.querySelector('canvas').getBoundingClientRect(); return { x: g.x + r.left, y: g.y + r.top }; }, spot); await page.mouse.click(q.x, q.y); };
  const plants = async () => (await (await fetch(`${base}/api/state`)).json()).plants;

  await a.goto(`${base}/garden?hour=11`); await a.waitForTimeout(400); await shot(a, 'empty-desktop');
  await a.click('text=Plant mine'); await a.waitForSelector('text=Tap a free patch'); await tap(a, 20);
  await a.waitForSelector('#resolution'); ok('tapping soil opens the form', true);
  await a.fill('#name', 'me@home'); await a.fill('#resolution', 'write every day'); await a.click('text=Sunflower'); await a.fill('#handle', 'https://x.com/night_owl?s=20');
  await a.click('text=Plant it here'); await a.waitForSelector('text=Leave out handles'); ok('refuses handles in the name', true);
  await a.fill('#name', 'Night Owl'); await a.click('text=Plant it here');
  await a.waitForURL('**/p/*'); await a.waitForSelector('.who >> text=Day 1');
  const id = a.url().split('/p/')[1].split('?')[0];
  const me = (await plants())[0]; ok('it grows on the chosen spot, as the chosen plant', me.spot === 20 && me.kind === 'sunflower');
  ok('links to the X profile', (await a.getAttribute('text=@night_owl on X', 'href')) === 'https://x.com/night_owl');
  ok('X post carries the dare link', decodeURIComponent(await a.getAttribute('text=Post on X', 'href')).includes(`/garden?from=${id}`));
  const key = await a.evaluate(() => localStorage.getItem('dbqd.key')); await shot(a, 'planted-desktop');

  await b.goto(`${base}/?from=${id}&hour=11`); await b.waitForSelector('text=Night Owl dares you'); await shot(b, 'dare-phone');
  await b.tap('text=Outlast Night Owl'); await b.tap('text=Choose for me');
  await b.fill('#name', 'Zed'); await b.fill('#resolution', 'stop buying keyboards'); await b.check('text=Hide my resolution from others'); await shot(b, 'form-phone'); await b.tap('text=Plant it here');
  await b.waitForSelector('text=Dared by'); await b.waitForSelector('text=In 2027 I will stop buying keyboards'); ok('the owner can read their own secret', true); await shot(b, 'secret-phone');
  const zed = (await plants()).find((p) => p.name === 'Zed');
  ok('the secret is not sent to anyone', !zed.resolution && zed.seal && !readFileSync(FILE, 'utf8').includes('keyboards') && !(await (await fetch(`${base}/p/${zed.id}`)).text()).includes('keyboards'));
  await a.goto(`${base}/p/${zed.id}?hour=11`); await a.waitForSelector('text=Their resolution is a secret'); ok('others see that it is a secret', true);

  const now = async () => (await (await fetch(`${base}/api/state`)).json()).now;
  const day = async () => Math.floor((await now() + 330 * 60) / 86400);
  const crowd = [['Marigold', 'learn to swim'], ['Bix', 'read ten pages a day'], ['Tess', 'call home every day'], ['Old Pete', 'no phone after ten'], ['Juno', 'draw one bad drawing a day'], ['कविता', 'रोज़ योग करना'], ['Maximilian Longname', 'finish the side project from three summers ago']].map(([n, r]) => ({ ...person(), n, r }));
  for (const [i, c] of crowd.entries()) ok(`${c.n} joins`, (await act(c, { t: 'j', p: c.id, n: c.n, r: c.r, z: 330, b: id, k: i % 6 })).status === 200);
  ok('nobody can sign for someone else', (await act(crowd[0], { t: 'c', p: crowd[0].id, d: await day() + 1 }, crowd[1])).status === 403);
  ok('no checking in early', (await act(crowd[0], { t: 'c', p: crowd[0].id, d: await day() + 1 })).status === 409);

  shift(24);
  await a.goto(`${base}/garden?hour=11`); await a.waitForSelector('text=Water my plant'); await a.click('text=Water my plant'); await a.waitForSelector('text=before it becomes a tombstone'); await shot(a, 'thirsty-desktop');
  await a.fill('#note', 'Wrote two bad pages'); await a.click('text=I did it. Water it'); await a.waitForSelector('.who >> text=Day 2'); await a.waitForSelector('.diary >> text=Wrote two bad pages'); ok('watering grows it and keeps the update', true);
  for (const c of crowd.slice(0, 5)) await act(c, { t: 'c', p: c.id, d: await day(), u: 'Done for today' });
  await act(crowd[2], { t: 'x', p: crowd[2].id, c: 'Sent a text instead', e: 'She meant to call. The line, like the resolution, went dead.' });
  shift(24);
  await a.reload(); await a.click('text=I did it. Water it'); await a.waitForSelector('.who >> text=Day 3'); ok('an update is optional', true);
  for (const c of crowd.slice(0, 2)) await act(c, { t: 'c', p: c.id, d: await day() });

  // A push waters a plant while its owner is away.
  const dev = person(), tendIt = async () => (await (await fetch(`${base}/api/tend`, { method: 'POST', body: JSON.stringify({ id: dev.id }) })).json()).watered?.length, devNow = async () => (await plants()).find((p) => p.id === dev.id);
  ok('unknown GitHub names cannot be linked', (await act(dev, { t: 'j', p: dev.id, n: 'Dev', r: 'ship', z: 330, k: 0, g: 'nobody-here' })).status === 404);
  await act(dev, { t: 'j', p: dev.id, n: 'Dev', r: 'ship something', z: 330, k: 0 });
  const e = await open(desk); await e.addInitScript((k) => localStorage.setItem('dbqd.key', k), bs58.encode(dev.secret));
  await e.goto(`${base}/p/${dev.id}?hour=11`); await e.waitForSelector('#github'); await shot(e, 'link-desktop'); await e.fill('#github', 'https://github.com/tess-ter/big-idea.git'); await e.click('text=Link GitHub');
  await e.waitForSelector('text=Watered by pushes to'); await e.waitForSelector('text=Changed GitHub'); ok('GitHub can be linked once', (await devNow()).github === 'tess-ter/big-idea');
  shift(24); await e.reload(); await e.waitForSelector('text=Push to GitHub today'); await shot(e, 'linked-thirsty-desktop'); ok('an old push does not water it', (await tendIt()) === 0 && !(await devNow()).watered);
  pushedAt = new Date((await now()) * 1000 - 60_000).toISOString(); ok('the owner cannot report a push by hand', (await act(dev, { t: 'w', p: dev.id, d: await day(), g: 'tess-ter/big-idea', a: Math.floor(await now()) - 60 })).status === 400);
  ok('a push today waters it', (await tendIt()) === 1 && (await devNow()).watered && (await devNow()).days === 2); ok('one push waters one day', (await tendIt()) === 0);
  await e.reload(); await e.waitForSelector('text=by a push to Tess-Ter/big-idea'); await e.waitForSelector('text=your next push waters it'); await shot(e, 'pushed-desktop'); shift(-24);

  await b.goto(`${base}/garden?hour=22`); await b.tap('text=Visit my grave'); await b.waitForSelector('#excuse'); ok('a missed day kills', true);
  ok('the dead cannot check in', (await act(crowd[6], { t: 'c', p: crowd[6].id, d: await day() })).status === 409);
  await b.fill('#excuse', 'There was a sale on switches'); await b.tap('text=Write my epitaph');
  await b.waitForSelector('#epitaph'); ok('admits when Gemini is off', await b.isVisible('text=From a template'));
  await b.fill('#epitaph', 'One keyboard too few. There always will be.'); await b.tap('text=Carve it forever');
  await b.waitForSelector('text=Start again with a new twig'); await shot(b, 'grave-phone');
  await b.tap('text=Reveal my resolution'); await b.tap('.settings .btn >> text=Reveal it'); await b.waitForSelector('text=Revealed the resolution');
  ok('a secret can be revealed', (await plants()).find((p) => p.name === 'Zed').resolution === 'stop buying keyboards');

  await a.goto(`${base}/p/${id}?hour=17.8`); await a.waitForSelector('text=8 planted because of you'); await shot(a, 'alive-desktop');
  await a.click('text=Change X handle'); await a.fill('#x', ''); await a.click('text=Save handle'); await a.waitForSelector('text=Changed X handle'); ok('a handle can be removed', !(await plants()).find((p) => p.id === id).handle);
  await a.keyboard.press('Escape'); await a.waitForURL(`${base}/garden`); ok('Escape closes the panel', (await a.locator('.panel').count()) === 0);
  const c = await open(desk);
  await c.goto(`${base}/garden?hour=23`); await c.click('text=Look around'); await tap(c, 20); await c.waitForSelector('text=Night Owl'); await c.waitForURL(`**/p/${id}`); ok('tapping a plant opens it and gives it a link', true); await shot(c, 'night-desktop');
  await c.goBack(); await c.waitForURL(`${base}/garden?hour=23`); ok('the back button works', (await c.locator('.panel').count()) === 0);
  await c.goto(`${base}/garden?hour=11`); await c.click('text=Look around'); await c.keyboard.down('ArrowRight'); await c.waitForTimeout(900); await c.keyboard.up('ArrowRight'); await c.keyboard.press('Enter'); await c.waitForSelector('text=See it on GitHub'); ok('the keyboard walks to an old grave and opens it', true); await shot(c, 'old-desktop');
  await c.goto(`${base}/garden`); await c.click('summary'); await c.fill('#key', key); await c.click('text=Find my plant'); await c.waitForURL(`**/p/${id}`);
  await c.waitForSelector('text=Copy my plant key'); ok('a plant key works in another browser', true);
  await c.click('text=I quit'); await c.fill('#excuse', 'My dad is in hospital'); await c.click('text=Write my epitaph');
  await c.waitForSelector('text=No joke for this one'); ok('does not joke about serious things', true);
  await c.click('text=I will keep going');
  for (const [p, n] of [['all', 'all'], ['2026', '2026'], ['how', 'how']]) { await c.goto(`${base}/${p}`); await c.waitForTimeout(200); await shot(c, `${n}-desktop`); await b.goto(`${base}/${p}`); await b.waitForTimeout(200); await shot(b, `${n}-phone`); }
  // The 2026 garden.
  await c.goto(`${base}/?hour=11`); await c.waitForSelector('text=My 2026, as a garden'); await shot(c, 'year-desktop');
  await c.click('text=Walk the year'); await c.waitForSelector('.month >> text=January'); ok('the walk starts in January', true); await c.waitForSelector('.month >> text=February', { timeout: 20_000 }); ok('the walk goes on without animations', true);
  const at = await c.evaluate(() => { const i = 8, g = window.garden; g.select(i); g.select(undefined); return i; }); await c.waitForTimeout(400);
  const q = await c.evaluate((i) => { const g = window.garden.screen(i), r = document.querySelector('canvas').getBoundingClientRect(); return { x: g.x + r.left, y: g.y + r.top }; }, at); await c.mouse.click(q.x, q.y);
  await c.waitForSelector('.roots li .when'); ok('clicking a project shows its roots', (await c.locator('.roots li').count()) >= 1 && c.url().includes('#')); await shot(c, 'roots-desktop');
  await c.goto(`${base}/?hour=11#lumen`); await c.reload(); await c.waitForSelector('text=Last words'); ok('a link can open one project', (await c.locator('.roots li').count()) === 7);
  ok('no root label is cut off', await c.evaluate(() => [...document.querySelectorAll('.roots .when')].every((e) => e.scrollWidth <= e.clientWidth + 1)));
  await c.keyboard.press('Escape'); await c.click('text=Grow yours'); await c.fill('#gh', 'not a name!'); await c.click('text=Grow mine'); await c.waitForSelector('text=does not look like a GitHub name'); ok('refuses a wrong name', true);
  asked = 0; await c.fill('#gh', 'https://github.com/tess-ter?tab=repositories'); await c.click('text=Grow mine'); await c.waitForURL('**/u/tess-ter'); await c.waitForSelector('text=4 public projects started in 2026. 2 are dead, 1 is finished, and 1 is still growing');
  ok('grows a garden from a GitHub link', true); ok('asks GitHub only once', asked === 3); await shot(c, 'person-desktop');
  await c.goto(`${base}/u/tess-ter#big-idea`); await c.reload(); await c.waitForSelector('text=Ship it'); ok('roots say how long it was quiet', await c.isVisible('text=After 87 quiet days'));
  await b.goto(`${base}/u/tess-ter?hour=11#old-hope`); await b.waitForSelector('text=Hello world'); await shot(b, 'roots-phone');
  await b.goto(`${base}/?hour=11`); await b.waitForSelector('text=Walk the year'); await shot(b, 'year-phone');
  await c.goto(`${base}/u/tess-ter/list`); await c.waitForSelector('text=old-hope'); await shot(c, 'person-list');
  await c.goto(`${base}/u/amit-ksh`); await c.waitForSelector('text=10 are dead, 3 are finished, and 24 are still growing'); ok('finished projects are counted', true);
  const theirs = await (await fetch(`${base}/u/tess-ter`)).text(); ok('a shared garden has its own card and stays out of search', theirs.includes(`${base}/card/gh-tess-ter`) && /name="robots" content="noindex/.test(theirs));
  ok('unknown GitHub names are a 404', (await fetch(`${base}/u/nobody-here`)).status === 404 && (await fetch(`${base}/u/..%2F..`)).status === 404);
  ok('roots of unknown projects are empty', (await (await fetch(`${base}/api/roots?user=amit-ksh&repo=constructor`)).json()).roots === null);
  ok('unknown plants are a 404', (await fetch(`${base}/p/nobody`)).status === 404);
  const dead = (await plants()).filter((p) => !p.alive);
  for (const [name, card] of [['home', 'home'], ['2026', '2026'], ['person', 'gh-tess-ter'], ['alive', id], ['dead', dead.find((p) => p.name === 'Tess').id], ['hindi', crowd[5].id]]) {
    const r = await fetch(`${base}/card/${card}`); ok(`card ${name}`, r.ok && r.headers.get('content-type') === 'image/png');
    writeFileSync(`${OUT}/card-${name}.png`, Buffer.from(await r.arrayBuffer()));
  }
  ok('share tags point at the card', (await (await fetch(`${base}/p/${id}`)).text()).includes(`${base}/card/${id}?v=3`));
  ok('a dare link previews the plant', (await (await fetch(`${base}/?from=${id}`)).text()).includes(`${base}/card/${id}?v=3`));
  assert.deepEqual(problems, []); checks.push('no browser errors');
  console.log(`${checks.length} checks passed. Screenshots are in ${OUT}/.`);
} catch (e) {
  console.error(`FAILED after ${checks.length} checks:`, e.message, '\n--- server\n', log.slice(-1500));
  process.exitCode = 1;
} finally {
  await browser?.close(); server.kill(); github.close(); rmSync(FILE, { force: true });
}
