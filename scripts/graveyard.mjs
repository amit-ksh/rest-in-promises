// Builds data/graveyard-2026.json from public GitHub facts: npm run graveyard -- <username>
// Nothing here is written by AI. Jokes live in data/epitaphs.json, which this never touches.
import { writeFileSync } from 'node:fs';

const user = process.argv[2] ?? 'amit-ksh';
const YEAR = '2026', QUIET_DAYS = 21, DAY = 86400e3;
const api = async (path) => {
  const headers = { 'user-agent': 'graveyard-script', ...(process.env.GITHUB_TOKEN ? { authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
  const res = await fetch(`https://api.github.com${path}`, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`);
  return { body: await res.json(), pages: Number(/[?&]page=(\d+)>; rel="last"/.exec(res.headers.get('link') ?? '')?.[1] ?? 1) };
};
const asOf = new Date();
const { body: repos } = await api(`/users/${user}/repos?per_page=100&sort=pushed`);
const quiet = repos.filter((r) => !r.fork && !r.private && r.created_at.startsWith(YEAR));
const rows = [];
await Promise.all(quiet.map(async (r) => {
  if (asOf - new Date(r.pushed_at) < QUIET_DAYS * DAY) return;
  const { body: head, pages: commits } = await api(`/repos/${user}/${r.name}/commits?per_page=1`);
  const { body: tail } = commits > 1 ? await api(`/repos/${user}/${r.name}/commits?per_page=1&page=${commits}`) : { body: head };
  rows.push({ name: r.name, url: r.html_url, description: r.description, commits, first: tail[0].commit.author.date, last: head[0].commit.author.date, lastWords: head[0].commit.message.split('\n')[0] });
}));
rows.sort((a, b) => a.last.localeCompare(b.last));
writeFileSync('data/graveyard-2026.json', JSON.stringify({ user, asOf: asOf.toISOString(), quietDays: QUIET_DAYS, made: quiet.length, rows }, null, 2) + '\n');
console.log(`${rows.length} of ${quiet.length} projects from ${YEAR} have been quiet for ${QUIET_DAYS} days.`);
for (const r of rows) console.log(`- ${r.name}: ${r.commits} commits, ${r.first.slice(0, 10)} to ${r.last.slice(0, 10)}`);
