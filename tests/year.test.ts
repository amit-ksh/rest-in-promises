import { describe, expect, it } from 'vitest';
import { isUser, readRoots } from '@/lib/github';
import { mine, quiet, roots } from '@/lib/mine';
import { SOIL, drawRoots } from '@/lib/roots';
import { yardOf } from '@/lib/yard';
import { fate, isQuiet, monthOf, rootsOf, tally } from '@/lib/year';

const c = (day: string, words: string) => ({ at: `${day}T12:00:00Z`, words });

describe('roots', () => {
  it('keeps the first, last and busiest days, in order', () => {
    const many = Array.from({ length: 30 }, (_, i) => c(`2026-11-${String(i + 1).padStart(2, '0')}`, `day ${i + 1}`));
    const r = rootsOf([...many, c('2026-11-17', 'more'), c('2026-11-17', 'even more')].reverse());
    expect(r.days).toHaveLength(30); expect(r.marks).toHaveLength(7);
    expect(r.marks.map((m) => m.at)).toEqual([...r.marks.map((m) => m.at)].sort());
    expect([r.marks[0].is, r.marks[6].is]).toEqual(['first', 'last']);
    expect(r.marks.find((m) => m.is === 'busiest')).toMatchObject({ at: '2026-11-17', commits: 3 });
  });
  it('handles one day, no days and long silences', () => {
    expect(rootsOf([])).toEqual({ days: [], marks: [] });
    expect(rootsOf([c('2026-05-01', 'only')]).marks).toEqual([{ at: '2026-05-01', words: 'only', commits: 1, is: 'only' }]);
    expect(rootsOf([c('2026-05-01', 'a'), c('2026-06-01', 'b')]).marks[1].gap).toBe(30);
  });
  it('fetches the first commit on its own when a history is too long', async () => {
    const asked: string[] = [], node = (d: string, w: string) => ({ committedDate: `${d}T00:00:00Z`, messageHeadline: w });
    const r = await readRoots(async (q) => { asked.push(q); return q.includes('object(') ? { repository: { object: { history: { nodes: [node('2020-01-01', 'zero')] } } } } : { repository: { isPrivate: false, defaultBranchRef: { target: { oid: 'abc', history: { totalCount: 900, pageInfo: { hasNextPage: true, endCursor: 'abc 99' }, nodes: [node('2026-01-02', 'new')] } } } } }; }, 'a', 'b', 2);
    expect(asked).toHaveLength(3); expect(asked[2]).toContain('"abc 898"'); expect(r!.partial).toBe(true); expect(r!.marks[0].words).toBe('zero');
  });
  it('never shows private history', async () => { expect(await readRoots(async () => ({ repository: { isPrivate: true, defaultBranchRef: { target: { oid: 'a', history: {} } } } }), 'a', 'b')).toBeNull(); });
  it('draws every project of mine at the height the page expects', () => {
    for (const p of mine.projects) { const s = drawRoots(p, roots[p.name]); expect(s.h).toBe(SOIL.sky + roots[p.name].marks.length * SOIL.row + SOIL.foot); }
  });
});
describe('the year', () => {
  it('calls a project quiet after three weeks without a push', () => { expect(isQuiet('2026-12-10T23:59:59Z')).toBe(true); expect(isQuiet('2026-12-11T00:00:00Z')).toBe(false); });
  it('decides who is dead from the state of the repository', () => {
    const now = '2026-12-31T00:00:00Z', old = '2026-09-01T00:00:00Z';
    expect(fate({ pushed: now })).toEqual({ quiet: false });
    expect(fate({ pushed: old })).toEqual({ quiet: true });
    expect(fate({ pushed: now, archived: true })).toEqual({ quiet: true });
    expect(fate({ pushed: old, topics: ['game', 'Delivered'] })).toEqual({ quiet: false, done: true });
    expect(fate({ pushed: old, archived: true, topics: ['finished'] })).toEqual({ quiet: false, done: true });
    expect(fate({ pushed: old, topics: ['undelivered'] })).toEqual({ quiet: true });
  });
  it('puts older projects in January', () => { expect(monthOf({ first: '2025-12-15T00:00:00Z' })).toBe(0); expect(monthOf({ first: '2026-12-31T23:59:59Z' })).toBe(11); });
  it('gives every project its own spot, off the path', () => {
    const y = yardOf(mine.projects, mine.months), at = mine.projects.map((_, i) => y.spots[i]);
    for (const [i, a] of at.entries()) { expect(Math.abs(a.x - 378)).toBeGreaterThan(60); expect(a.x > 30 && a.x < 726).toBe(true); for (const b of at.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(40); }
  });
  it('never buries what I finished', () => { expect(mine.projects.filter((p) => p.done).map((p) => p.name).sort()).toEqual(['daily-peak', 'emote-exchange', 'kanta']); expect(quiet).toHaveLength(10); expect(tally(mine.projects)).toEqual({ dead: 10, done: 3, alive: 24 }); });
  it('has my own words for every grave', () => { for (const p of quiet) expect(mine.epitaphs![p.name], p.name).toBeTruthy(); });
  it('accepts only real GitHub names', () => { for (const s of ['amit-ksh', 'a', 'A1']) expect(isUser(s)).toBe(true); for (const s of ['', '-a', 'a-', 'a--b', 'a"b', 'a/b', 'a'.repeat(40)]) expect(isUser(s)).toBe(false); });
});
