/** One person's 2026 on GitHub, and the history under each project. Plain facts, no opinions. */
export const YEAR = 2026;
/** A project that was not delivered counts as dead if nothing was pushed in the last three weeks of the year. */
export const QUIET_DAYS = 21;
const DAY = 86400e3, START = Date.UTC(YEAR, 0, 1), END = Date.UTC(YEAR + 1, 0, 1);

export type Project = { name: string; url: string; about?: string; language?: string; commits: number; first: string; last: string; lastWords: string; quiet: boolean; done?: boolean };
export type Year = { user: string; projects: Project[]; months: number[]; more?: number };
export type Commit = { at: string; words: string };
/** A day worth stopping at. `gap` is how many silent days came before it. */
export type Mark = { at: string; words: string; commits: number; gap?: number; is?: 'first' | 'last' | 'only' | 'busiest' };
/** `days` is every active day as [day number, commits]. `partial` means the oldest commits are missing. */
export type Roots = { days: [number, number][]; marks: Mark[]; partial?: boolean };

export const isQuiet = (pushed: string) => Date.parse(pushed) < END - QUIET_DAYS * DAY;
/** Topics an owner can add to a repository on GitHub to say that it was delivered, not dropped. */
export const DELIVERED = ['delivered', 'finished', 'completed'];
/** Delivered wins, because finished projects are often archived too. Otherwise archived or not updated means dead. */
export const fate = (r: { pushed: string; archived?: boolean; topics?: string[] }): Pick<Project, 'quiet' | 'done'> =>
  r.topics?.some((t) => DELIVERED.includes(t.toLowerCase())) ? { quiet: false, done: true } : { quiet: !!r.archived || isQuiet(r.pushed) };
/** The month a project is planted in, 0 to 11. Anything begun earlier stands in January. */
export const monthOf = (p: Pick<Project, 'first'>) => new Date(Math.min(Math.max(Date.parse(p.first), START), END - 1)).getUTCMonth();
export const dayOf = (iso: string) => Math.floor(Date.parse(iso) / DAY);

/** Picks the days that tell the story: the first, the last, the busiest, and a few spread between them. */
export function rootsOf(commits: Commit[], most = 7, partial = false): Roots {
  const byDay = new Map<number, Commit[]>();
  for (const c of [...commits].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) { const d = dayOf(c.at); byDay.set(d, [...(byDay.get(d) ?? []), c]); }
  const days = [...byDay].map(([d, c]) => [d, c.length] as [number, number]);
  if (!days.length) return { days, marks: [] };
  const end = days.length - 1, top = days.reduce((best, d, i) => (d[1] > days[best][1] ? i : best), 0), picked = new Set([0, end, top]);
  // Then whichever day is furthest, counted in active days, from the ones already picked.
  while (picked.size < Math.min(most, days.length)) {
    let best = -1, far = 0;
    for (let i = 0; i <= end; i++) { const near = Math.min(...[...picked].map((p) => Math.abs(p - i))); if (near > far) { far = near; best = i; } }
    picked.add(best);
  }
  const marks = [...picked].sort((a, b) => a - b).map((i): Mark => {
    const [d, n] = days[i], all = byDay.get(d)!, gap = i ? d - days[i - 1][0] - 1 : 0;
    return { at: new Date(d * DAY).toISOString().slice(0, 10), words: (i === end && i > 0 ? all[all.length - 1] : all[0]).words, commits: n, ...(gap >= 7 ? { gap } : {}), ...(!end ? { is: 'only' as const } : !i ? { is: 'first' as const } : i === end ? { is: 'last' as const } : i === top && n > 1 ? { is: 'busiest' as const } : {}) };
  });
  return { days, marks, ...(partial ? { partial } : {}) };
}

/** Dead, finished and growing. Only the owner can say that something is finished: in data/mine.json, or with a topic on GitHub. */
export const tally = (projects: Project[]) => ({ dead: projects.filter((p) => p.quiet).length, done: projects.filter((p) => p.done).length, alive: projects.filter((p) => !p.quiet && !p.done).length });

/** How many days old a plant should look. More commits, bigger plant. */
export const sizeOf = (commits: number) => Math.min(60, Math.round(2 + Math.sqrt(commits) * 2.3));
