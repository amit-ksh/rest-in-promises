/** Other people's years, read from GitHub when somebody asks. Kept in memory for a while, never stored. */
import { isRepo, isUser, readPushes, readRoots, readYear, type Ask } from './github';
import { Trouble } from './ledger';
import { mine, roots, user } from './mine';
import type { Roots, Year } from './year';

const KEEP = 15 * 60_000;
const kept = new Map<string, { at: number; value: Year | Roots | null }>();
export const ready = () => !!process.env.GITHUB_TOKEN;
const ask: Ask = async (query) => {
  const res = await fetch(process.env.GITHUB_API || 'https://api.github.com/graphql', { method: 'POST', headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'rest-in-promises', 'content-type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(15_000), cache: 'no-store' }).catch(() => null);
  if (!res?.ok) { console.error('GitHub answered', res?.status); throw new Trouble('GitHub is not answering right now. Try again in a few minutes.', 502); }
  const { data, errors } = await res.json() as { data?: unknown; errors?: { type?: string; message: string }[] };
  // A name that does not exist is an answer, not a failure.
  if (errors?.some((e) => e.type !== 'NOT_FOUND')) { console.error('GitHub said', errors[0].message); if (!data) throw new Trouble('GitHub is not answering right now. Try again in a few minutes.', 502); }
  return data;
};
async function remember<T extends Year | Roots>(key: string, work: () => Promise<T | null>): Promise<T | null> {
  const was = kept.get(key); if (was && Date.now() - was.at < KEEP) return was.value as T | null;
  if (!ready()) throw new Trouble('This copy of the site cannot read GitHub yet.', 503);
  const value = await work(); if (kept.size > 200) kept.clear(); kept.set(key, { at: Date.now(), value });
  return value;
}
/** Never cached: a push from a minute ago should count. */
export const pushes = async (links: string[]) => { if (!ready()) throw new Trouble('This copy of the site cannot read GitHub yet.', 503); return readPushes(ask, links); };
export const isMe = (name: string) => name.toLowerCase() === user.toLowerCase();
export async function getYear(name: string): Promise<Year | null> {
  if (isMe(name)) return mine;
  return isUser(name) ? remember(name.toLowerCase(), () => readYear(ask, name)) : null;
}
/** Enough of a year for its share picture, in one question. */
export async function getBrief(name: string): Promise<Year | null> {
  const key = name.toLowerCase(), full = kept.get(key);
  if (isMe(name) || (full && Date.now() - full.at < KEEP)) return getYear(name);
  return isUser(name) ? remember(`${key} brief`, () => readYear(ask, name, true)) : null;
}
export async function getRoots(name: string, repo: string): Promise<Roots | null> {
  if (isMe(name)) return Object.hasOwn(roots, repo) ? roots[repo] : null;
  return isUser(name) && isRepo(repo) ? remember(`${name}/${repo}`.toLowerCase(), () => readRoots(ask, name, repo)) : null;
}
