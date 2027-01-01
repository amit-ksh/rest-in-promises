// Saves your own 2026 from public GitHub history: npm run graveyard -- <username>
// It uses GITHUB_TOKEN if that is set, or else the GitHub command line tool, `gh`, where you are signed in.
// Nothing here is written by AI. Your jokes and memories live in data/mine.json, which this never touches.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, next) { try { return await next(s, c); } catch (e) { if (s.startsWith('.')) return next(s + '.ts', c); throw e; } }`));
const { readRoots, readYear } = await import('../lib/github.ts');

const user = process.argv[2] ?? 'amit-ksh', token = process.env.GITHUB_TOKEN;
const ask = async (query) => {
  const { data, errors } = token ? await (await fetch('https://api.github.com/graphql', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'user-agent': 'rest-in-promises' }, body: JSON.stringify({ query }) })).json()
    : JSON.parse(execFileSync('gh', ['api', 'graphql', '--input', '-'], { input: JSON.stringify({ query }), maxBuffer: 1e8 }));
  if (errors) console.warn(errors[0].message);
  return data;
};
const year = await readYear(ask, user);
if (!year) throw new Error(`GitHub has no user called ${user}`);
const roots = {};
for (const p of year.projects) roots[p.name] = await readRoots(ask, user, p.name, 20);
writeFileSync('data/year-2026.json', JSON.stringify({ asOf: new Date().toISOString(), ...year, roots }) + '\n');
console.log(`${year.projects.length} projects, ${year.projects.filter((p) => p.quiet).length} of them quiet. By month: ${year.months.join(', ')}`);
for (const p of year.projects) console.log(`${p.quiet ? 'quiet ' : 'active'} ${p.name}: ${p.commits} commits, ${p.first.slice(0, 10)} to ${p.last.slice(0, 10)}, ${roots[p.name]?.days.length} active days`);
