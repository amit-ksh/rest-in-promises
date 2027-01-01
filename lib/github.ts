/** Reads public GitHub history. The caller says how to ask, so the site and the scripts share this. */
import { YEAR, fate, rootsOf, type Commit, type Project, type Roots, type Year } from './year';
import { rude, clip, tidy } from './words';

export type Ask = (query: string) => Promise<any>;
/** GitHub's own rule for names. Checked before a name goes into a query. */
export const isUser = (s: string) => /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(s);
export const isRepo = (s: string) => /^[\w.-]{1,100}$/.test(s);
const MOST = 48;

/** The first line of a commit message, short, and with the worst words kept out of other people's gardens. */
const words = (s: unknown) => { const t = tidy(s); return !t ? 'No message' : rude(t) ? 'A few words best left in the ground' : [...t].length > 96 ? `${clip(t, 94)}…` : t; };

/** With `brief`, it skips the months and the first dates, which a share picture does not show. */
export async function readYear(ask: Ask, user: string, brief = false): Promise<Year | null> {
  const months = Array.from({ length: 12 }, (_, m) => `m${m}: contributionsCollection(from: "${new Date(Date.UTC(YEAR, m, 1)).toISOString()}", to: "${new Date(Date.UTC(YEAR, m + 1, 1) - 1000).toISOString()}") { restrictedContributionsCount contributionCalendar { totalContributions } }`).join(' ');
  const who = `user(login: ${JSON.stringify(user)})`;
  // Two slow questions, asked side by side.
  const active = brief ? Promise.resolve(null) : ask(`{ ${who} { ${months} } }`); active.catch(() => {});
  // Search finds only this year's projects, so GitHub has far fewer commits to count.
  const d = await ask(`{ ${who} { login } search(type: REPOSITORY, first: 100, query: ${JSON.stringify(`user:${user} created:${YEAR}-01-01..${YEAR}-12-31 fork:false is:public`)}) { nodes { ... on Repository {
    name url description createdAt pushedAt isPrivate isArchived repositoryTopics(first: 20) { nodes { topic { name } } } primaryLanguage { name }
    defaultBranchRef { target { ... on Commit { oid committedDate messageHeadline history { totalCount } } } } } } } }`);
  const u = d?.user; if (!u) return null;
  const each = (list: any[], part: (r: any) => string) => `{ ${list.map((r, i) => `r${i}: repository(owner: ${JSON.stringify(u.login)}, name: ${JSON.stringify(r.name)}) { ${part(r)} }`).join(' ')} }`;
  const all = ((d.search?.nodes ?? []) as any[]).filter((r) => !r.isPrivate && r.createdAt?.startsWith(String(YEAR)) && r.defaultBranchRef?.target?.history);
  // The busiest ones, when somebody made more than the garden can hold.
  const kept = [...all].sort((a, b) => b.defaultBranchRef.target.history.totalCount - a.defaultBranchRef.target.history.totalCount).slice(0, MOST);
  const firsts = kept.length && !brief ? await ask(each(kept, (r) => { const t = r.defaultBranchRef.target, n = t.history.totalCount; return `object(oid: "${t.oid}") { ... on Commit { history(first: 1${n > 1 ? `, after: "${t.oid} ${n - 2}"` : ''}) { nodes { committedDate } } } }`; })) : {};
  const projects = kept.map((r, i): Project => {
    const t = r.defaultBranchRef.target;
    return { name: r.name, url: r.url, ...(r.description ? { about: words(r.description) } : {}), ...(r.primaryLanguage ? { language: r.primaryLanguage.name } : {}), commits: t.history.totalCount, first: firsts?.[`r${i}`]?.object?.history?.nodes?.[0]?.committedDate ?? r.createdAt, last: t.committedDate, lastWords: words(t.messageHeadline), ...fate({ pushed: r.pushedAt, archived: r.isArchived, topics: (r.repositoryTopics?.nodes ?? []).map((n: any) => n.topic.name) }) };
  }).sort((a, b) => Date.parse(a.first) - Date.parse(b.first));
  const by = (await active)?.user;
  // Private work is left out, even for people who show its totals on their profile.
  return { user: u.login, projects, months: Array.from({ length: 12 }, (_, m) => !by ? 0 : Math.max(0, by[`m${m}`].contributionCalendar.totalContributions - by[`m${m}`].restrictedContributionsCount)), ...(all.length > MOST ? { more: all.length - MOST } : {}) };
}

export type Pushed = { repo: string; at: number };
/** The latest public pushes behind each link, by GitHub's clock. A commit's own date can be faked, so it is not used. */
export async function readPushes(ask: Ask, links: string[]): Promise<(Pushed[] | null)[]> {
  const d = await ask(`{ ${links.map((l, i) => { const [owner, name] = l.split('/');
    return name ? `l${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { nameWithOwner pushedAt isPrivate }`
      : `l${i}: user(login: ${JSON.stringify(owner)}) { repositories(first: 10, privacy: PUBLIC, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) { nodes { nameWithOwner pushedAt isPrivate } } }`; }).join(' ')} }`);
  return links.map((_, i) => { const r = d?.[`l${i}`]; if (!r || r.isPrivate) return null;
    return ((r.repositories?.nodes ?? [r]) as any[]).filter((n) => n && !n.isPrivate && n.pushedAt).map((n) => ({ repo: n.nameWithOwner, at: Math.floor(Date.parse(n.pushedAt) / 1000) })); });
}

/** Reads up to `pages` hundred commits, newest first. If there are more, the very first one is fetched on its own. */
export async function readRoots(ask: Ask, user: string, repo: string, pages = 5): Promise<Roots | null> {
  const commits: Commit[] = []; let after = '', total = 0, oid = '';
  const take = (nodes: any[]) => { for (const n of nodes) commits.push({ at: n.committedDate, words: words(n.messageHeadline) }); };
  for (let i = 0; i < pages; i++) {
    const d = await ask(`{ repository(owner: ${JSON.stringify(user)}, name: ${JSON.stringify(repo)}) { isPrivate defaultBranchRef { target { ... on Commit { oid history(first: 100${after ? `, after: ${JSON.stringify(after)}` : ''}) { totalCount pageInfo { hasNextPage endCursor } nodes { committedDate messageHeadline } } } } } } }`);
    const r = d?.repository, h = r?.defaultBranchRef?.target?.history; if (!h || r.isPrivate) return null;
    ({ totalCount: total } = h); oid = r.defaultBranchRef.target.oid; take(h.nodes);
    if (!h.pageInfo.hasNextPage) return rootsOf(commits);
    after = h.pageInfo.endCursor;
  }
  const d = await ask(`{ repository(owner: ${JSON.stringify(user)}, name: ${JSON.stringify(repo)}) { object(oid: "${oid}") { ... on Commit { history(first: 1, after: "${oid} ${total - 2}") { nodes { committedDate messageHeadline } } } } } }`);
  take(d?.repository?.object?.history?.nodes ?? []);
  return rootsOf(commits, 7, true);
}
