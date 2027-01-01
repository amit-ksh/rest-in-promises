import { describe, expect, it } from 'vitest';
import { decode, encode, moveText, newKeys, sign } from '@/lib/codec';
import { apply, dayOf, isLink, problem, pushFor, views, GRACE, type Game, type Payload } from '@/lib/game';
import { readPushes } from '@/lib/github';

const IST = 330, ist = (day: number, h = 12, m = 0) => Date.UTC(2027, 0, day, h, m) / 1000 - IST * 60, D = (day: number) => dayOf(ist(day), IST);
const start = (g?: string) => { const game: Game = new Map(); expect(apply(game, { t: 'j', p: 'a', n: 'a', r: 'ship', z: IST, ...(g ? { g } : {}) }, ist(1), 's0')).toBe(true); return game; };
const push = (day: number, a: number, g = 'me/app'): Payload => ({ t: 'w', p: 'a', d: D(day), g, a });

describe('watering from GitHub', () => {
  it('waters the day of the push and remembers the repository', () => {
    const g = start('me');
    expect(apply(g, push(2, ist(2, 9)), ist(2, 9, 5), 's1')).toBe(true);
    expect(views(g, ist(2, 10))[0]).toMatchObject({ alive: true, watered: true, days: 2, github: 'me' });
    expect(g.get('a')!.receipts.at(-1)).toMatchObject({ kind: 'push', repo: 'me/app', day: D(2) });
    expect(apply(g, push(2, ist(2, 11)), ist(2, 11, 5), 's2')).toBe(false);
    expect(apply(g, push(3, ist(3, 11)), ist(3, 11, 5), 's3')).toBe(true);
  });
  it('ignores pushes from another day, from the future and from strangers', () => {
    const g = start('me/app');
    for (const m of [push(2, ist(1, 20)), push(2, ist(2, 15)), push(2, ist(2, 9), 'you/app'), push(2, ist(2, 9), 'me/other'), push(3, ist(2, 9)), push(2, 0), push(2, ist(2, 9), 'me/app/x')]) expect(problem(g, m, ist(2, 10)), JSON.stringify(m)).toBeTruthy();
    expect(problem(g, push(2, ist(2, 9), 'Me/App'), ist(2, 10))).toBeNull();
    expect(problem(start(), push(2, ist(2, 9)), ist(2, 10))).toBeTruthy();
  });
  it('cannot save a plant that is already dead', () => { expect(apply(start('me'), push(2, ist(2, 9)), ist(3, 0, 10), 's')).toBe(false); });
  it('gives a push the same ten minutes after midnight', () => {
    expect(pushFor([{ at: ist(3, 0, 5) }], D(2), IST)).toBeTruthy(); expect(pushFor([{ at: ist(3, 0, 0) + GRACE }], D(2), IST)).toBeUndefined();
    expect(apply(start('me'), push(2, ist(3, 0, 5)), ist(3, 0, 6), 's')).toBe(true);
  });
  it('links, changes and stops, and never takes an old link twice', () => {
    const g = start(), link = (i: number, x: string): Payload => ({ t: 'g', p: 'a', i, g: x });
    expect(apply(g, link(1, 'me'), ist(1, 13), 's1')).toBe(true); expect(apply(g, link(1, 'you'), ist(1, 13), 's2')).toBe(false);
    expect(apply(g, link(2, ''), ist(1, 14), 's3')).toBe(true); expect(g.get('a')!.github).toBeUndefined();
    expect(apply(g, link(3, 'me'), ist(4), 's4')).toBe(false);
  });
  it('accepts only real GitHub names and repositories', () => {
    for (const s of ['amit-ksh', 'a/b', 'A1/my.app_2']) expect(isLink(s), s).toBe(true);
    for (const s of ['', '-a', 'a/', 'a/b/c', 'a b', 'a"b', 'a/"){', null, 5]) expect(isLink(s), String(s)).toBe(false);
  });
  it('only the site can sign a watering, not even the owner', () => {
    const me = newKeys(), site = newKeys(), m: Payload = { t: 'w', p: me.id, d: 20820, g: 'me/app', a: 1 };
    expect(decode(encode(m, sign(moveText(m), site), site), site.id)).toEqual(m);
    expect(decode(encode(m, sign(moveText(m), me), site), site.id)).toBeNull();
    expect(decode(encode(m, sign(moveText(m), me), me), site.id)).toBeNull();
  });
  it('reads public pushes only', async () => {
    const t = '2027-01-02T03:04:05Z', r = await readPushes(async (q) => { expect(q).toContain('l1: repository(owner: "me", name: "app")'); return { l0: { repositories: { nodes: [{ nameWithOwner: 'me/a', pushedAt: t, isPrivate: false }, { nameWithOwner: 'me/b', pushedAt: null, isPrivate: false }] } }, l1: { nameWithOwner: 'me/app', pushedAt: t, isPrivate: true }, l2: null }; }, ['me', 'me/app', 'ghost']);
    expect(r).toEqual([[{ repo: 'me/a', at: Date.parse(t) / 1000 }], null, null]);
  });
});
