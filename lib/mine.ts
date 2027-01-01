import { dateOf } from './format';
import graves from '@/data/graveyard-2026.json';
import jokes from '@/data/epitaphs.json';

const epitaphs: Record<string, string> = jokes.epitaphs;
export const quiet = graves.rows.filter((r) => !jokes.skip.includes(r.name)).map((r) => ({ ...r, epitaph: epitaphs[r.name] }));
export const facts = { made: graves.made - jokes.skip.length, asOf: Date.parse(graves.asOf) / 1000, quietDays: graves.quietDays, user: graves.user };
export const commits = quiet.reduce((n, r) => n + r.commits, 0);
const on = (iso: string) => dateOf(Date.parse(iso) / 1000);
/** The same projects, as the old graves by the garden gate. */
export const oldGraves = quiet.map((r) => ({ name: r.name, lines: `${on(r.first)} to ${on(r.last)}`, epitaph: r.epitaph, commits: r.commits, lastWords: r.lastWords, url: r.url }));
