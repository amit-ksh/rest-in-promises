import { describe, expect, it } from 'vitest';
import { newKeys } from '@/lib/codec';
import { seal, sealKey } from '@/lib/seal';
import { ENTRY, PER_BED, beds, freeSpot, isSpot, spotAt } from '@/lib/world';
import bs58 from 'bs58';
import { wiltOf, GRACE, apply, dayOf, deadline, isAlive, problem, quittersDay, views, type Game, type Payload } from '@/lib/game';

const IST = 330;
/** A moment on the Indian calendar in January 2027. */
const ist = (day: number, h = 12, m = 0, s = 0) => Date.UTC(2027, 0, day, h, m, s) / 1000 - IST * 60;
const join = (p: string, b?: string): Payload => ({ t: 'j', p, n: p, r: 'gym', z: IST, ...(b ? { b } : {}) });
const D = (day: number) => dayOf(ist(day), IST);
const start = (...ids: string[]) => { const g: Game = new Map(); ids.forEach((id) => apply(g, join(id), ist(1), id)); return g; };

describe('days', () => {
  it('follows the player\'s own midnight, not UTC', () => {
    expect(dayOf(ist(2, 0, 0, 0), IST)).toBe(D(2));
    expect(dayOf(ist(1, 23, 59, 59), IST)).toBe(D(1));
    expect(dayOf(Date.UTC(2027, 0, 2, 3) / 1000, -480)).toBe(dayOf(Date.UTC(2027, 0, 1, 12) / 1000, 0));
  });
  it('finds the second Friday of January', () => {
    expect([2025, 2026, 2027, 2028, 2021].map(quittersDay)).toEqual([10, 9, 8, 14, 8]);
  });
});

describe('staying alive', () => {
  it('counts joining as day 1 and dies after one whole missed day plus the grace', () => {
    const g = start('a'), p = g.get('a')!;
    expect(deadline(p)).toBe(ist(3, 0, 0, 0) + GRACE);
    expect(isAlive(p, ist(3, 0, 9, 59))).toBe(true);
    expect(isAlive(p, ist(3, 0, 10, 0))).toBe(false);
  });
  it('accepts one check-in a day and no early ones', () => {
    const g = start('a');
    expect(apply(g, { t: 'c', p: 'a', d: D(2) }, ist(1, 20), 's')).toBe(false);
    expect(apply(g, { t: 'c', p: 'a', d: D(2) }, ist(2), 's')).toBe(true);
    expect(apply(g, { t: 'c', p: 'a', d: D(2) }, ist(2, 13), 's')).toBe(false);
    expect(apply(g, { t: 'c', p: 'a', d: D(3) }, ist(2, 13), 's')).toBe(false);
    expect(views(g, ist(2, 14))[0]).toMatchObject({ alive: true, watered: true, days: 2 });
  });
  it('lets yesterday land just after midnight, then today as well', () => {
    const g = start('a');
    expect(apply(g, { t: 'c', p: 'a', d: D(3) }, ist(3, 0, 5), 's')).toBe(false);
    expect(apply(g, { t: 'c', p: 'a', d: D(2) }, ist(3, 0, 5), 's')).toBe(true);
    expect(apply(g, { t: 'c', p: 'a', d: D(3) }, ist(3, 0, 6), 's')).toBe(true);
  });
  it('never brings the dead back', () => {
    const g = start('a');
    for (const d of [2, 3, 4]) expect(apply(g, { t: 'c', p: 'a', d: D(d) }, ist(4), 's')).toBe(false);
    expect(views(g, ist(4))[0]).toMatchObject({ alive: false, days: 1, quit: false, diedAt: ist(3, 0, 0) + GRACE });
  });
});

describe('stones', () => {
  const x: Payload = { t: 'x', p: 'a', c: 'rain', e: 'It rained.' };
  it('quits early if carved while alive', () => {
    const g = start('a');
    apply(g, x, ist(1, 15), 's');
    expect(views(g, ist(1, 16))[0]).toMatchObject({ alive: false, quit: true, diedAt: ist(1, 15), epitaph: 'It rained.' });
    expect(apply(g, { t: 'c', p: 'a', d: D(2) }, ist(2), 's')).toBe(false);
  });
  it('is carved once', () => {
    const g = start('a');
    expect(apply(g, x, ist(9), 's')).toBe(true);
    expect(apply(g, { ...x, e: 'Edited.' } as Payload, ist(9), 's')).toBe(false);
    expect(views(g, ist(9))[0].quit).toBe(false);
  });
});

describe('the chain', () => {
  it('adds up whole branches and ignores unknown parents', () => {
    const g: Game = new Map();
    apply(g, join('a', 'ghost'), ist(1), '1');
    apply(g, join('b', 'a'), ist(1), '2');
    apply(g, join('c', 'b'), ist(1), '3');
    apply(g, { t: 'x', p: 'b', c: 'x', e: 'x' }, ist(1, 13), '4');
    const [a, b] = views(g, ist(1, 14));
    expect(a).toMatchObject({ parent: undefined, branch: 2, branchAlive: 1 });
    expect(b).toMatchObject({ parent: { id: 'a' }, branch: 1, branchAlive: 1 });
  });
  it('hides players without breaking the rest', () => {
    const g: Game = new Map();
    apply(g, join('a'), ist(1), '1'); apply(g, join('b', 'a'), ist(1), '2');
    expect(views(g, ist(1), new Set(['a']))).toMatchObject([{ id: 'b', parent: undefined }]);
  });
  it('refuses bad joins', () => {
    const g = start('a'), bad = (o: object) => problem(g, { ...(join('z') as object), ...o } as Payload, ist(1));
    expect(problem(g, join('a'), ist(1))).toMatch(/already/);
    for (const o of [{ n: '' }, { n: 'x'.repeat(21) }, { r: ' gym' }, { z: 9999 }, { z: 1.5 }, { n: 5 }]) expect(bad(o)).toBeTruthy();
    expect(bad({ n: '🌵'.repeat(20) })).toBeNull();
  });
});

describe('the garden', () => {
  const at = (p: string, s?: number, b?: string): Payload => ({ ...(join(p, b) as object), s } as Payload);
  it('never puts two plants on one spot', () => {
    const g: Game = new Map();
    for (let i = 0; i < 200; i++) expect(apply(g, at(`p${i}`, i % 3 ? 20 : undefined), ist(1), 's')).toBe(true);
    const spots = [...g.values()].map((p) => p.spot);
    expect(new Set(spots).size).toBe(200);
    expect(spots.every(isSpot)).toBe(true);
    expect(g.get('p0')!.spot).toBe(ENTRY);
    expect(g.get('p1')!.spot).toBe(20);
  });
  it('puts a dared friend next to whoever dared them', () => {
    const g: Game = new Map();
    apply(g, at('a', 46), ist(1), 's'); apply(g, at('b', undefined, 'a'), ist(1), 's');
    const a = spotAt(46), b = spotAt(g.get('b')!.spot);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(60);
  });
  it('opens a new bed as it fills, and ignores faraway or impossible spots', () => {
    expect(beds([])).toBe(2); expect(beds([PER_BED + 3])).toBe(3);
    expect(freeSpot(new Set(), 1e9)).toBe(ENTRY);
    for (const s of [-1, 1.5, '6', null, 24]) expect(isSpot(s)).toBe(false);
    for (const s of [24, '6', -3]) expect(problem(new Map(), at('z', s as number), ist(1))).toMatch(/grow there/);
  });
  it('dries out through the day, and is fresh again once watered', () => {
    const g = start('a'), see = (d: number, h: number) => wiltOf(views(g, ist(d, h))[0], ist(d, h));
    expect([see(1, 13), see(2, 1), see(2, 13), see(2, 20)]).toEqual([0, 1, 2, 3]);
    apply(g, { t: 'c', p: 'a', d: D(2), u: 'Did it' }, ist(2, 21), 's');
    expect(see(2, 22)).toBe(0);
    expect(views(g, ist(2, 22))[0].note).toEqual({ text: 'Did it', day: D(2) });
  });
  it('refuses odd updates, plants and handles', () => {
    const g = start('a');
    for (const u of ['', ' x', 'x'.repeat(81), 5]) expect(problem(g, { t: 'c', p: 'a', d: D(2), u } as Payload, ist(2))).toMatch(/update/);
    for (const o of [{ k: 9 }, { k: 'length' }, { x: 'has space' }, { x: 12 }, { q: 'abc' }, { q: bs58.encode(new Uint8Array(80).fill(4)), r: 'both' }]) expect(problem(g, { ...(join('z') as object), ...o } as Payload, ist(1))).toBeTruthy();
  });
  it('changes a handle, but an old signed change cannot be sent again', () => {
    const g = start('a'), first: Payload = { t: 'h', p: 'a', i: 1, x: 'ana' };
    expect(apply(g, first, ist(1), 's')).toBe(true);
    expect(apply(g, { t: 'h', p: 'a', i: 2, x: '' }, ist(1), 's')).toBe(true);
    expect(views(g, ist(1))[0].handle).toBeUndefined();
    expect(apply(g, first, ist(1), 's')).toBe(false);
  });
});

describe('sealed resolutions', () => {
  it('stay locked until the owner reveals them', () => {
    const k = newKeys(), g: Game = new Map(), q = seal('call my sister 📞', k.secret);
    expect(apply(g, { t: 'j', p: k.id, n: 'Ana', z: IST, q }, ist(1), 's')).toBe(true);
    const v = views(g, ist(1))[0];
    expect(v.resolution).toBeUndefined(); expect(JSON.stringify(v)).not.toContain('sister');
    expect(apply(g, { t: 'r', p: k.id, k: bs58.encode(sealKey(newKeys().secret)) }, ist(1), 's')).toBe(false);
    expect(apply(g, { t: 'r', p: k.id, k: bs58.encode(sealKey(k.secret)) }, ist(1), 's')).toBe(true);
    expect(views(g, ist(1))[0]).toMatchObject({ resolution: 'call my sister 📞', seal: undefined });
  });
  it('do not give away how short they are', () => {
    const k = newKeys();
    expect(bs58.decode(seal('a', k.secret)).length).toBe(bs58.decode(seal('a much longer resolution', k.secret)).length);
  });
});
