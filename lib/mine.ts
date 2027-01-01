/** The gardener's own 2026: facts from GitHub in data/year-2026.json, words in data/mine.json. */
import saved from '@/data/year-2026.json';
import words from '@/data/mine.json';
import { dateOf } from './format';
import type { Roots, Year } from './year';

export type Told = Year & { epitaphs?: Record<string, string>; memories?: Record<string, string>; moments?: Record<string, string> };
export const user = saved.user;
export const asOf = Date.parse(saved.asOf) / 1000;
export const notes = words.notes as [string, string][];
export const roots = saved.roots as unknown as Record<string, Roots>;
export const mine: Told = { user, months: saved.months, projects: saved.projects.filter((p) => !words.skip.includes(p.name)).map((p) => (Object.hasOwn(words.finished, p.name) ? { ...p, quiet: false, done: true } : p)), epitaphs: words.epitaphs, memories: { ...words.memories, ...words.finished }, moments: words.moments };
export const quiet = mine.projects.filter((p) => p.quiet);
const on = (iso: string) => dateOf(Date.parse(iso) / 1000);
/** The same quiet projects, as the old graves by the gate of the 2027 garden. */
export const oldGraves = quiet.map((p) => ({ name: p.name, lines: `${on(p.first)} to ${on(p.last)}`, epitaph: (words.epitaphs as Record<string, string>)[p.name], commits: p.commits, lastWords: p.lastWords, url: p.url }));
