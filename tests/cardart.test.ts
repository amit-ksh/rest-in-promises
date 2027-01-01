import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { card, safe, wrap } from '@/lib/cardart';
import * as P from '@/lib/pixels';

describe('share cards', () => {
  it('spells names the font knows, and replaces the rest', () => {
    expect(safe('Zoë 🌱', 'Somebody')).toBe('Zoë');
    expect(safe('कविता', 'Somebody')).toBe('Somebody');
    expect(safe('🌱', 'Somebody')).toBe('Somebody');
    expect(safe(undefined, 'Somebody')).toBe('Somebody');
  });
  it('wraps long words without losing letters', () => {
    const s = `hi ${'W'.repeat(60)} there`;
    expect(wrap(s, 200).join('').replace(/ /g, '')).toBe(s.replace(/ /g, ''));
  });
  it('draws a whole 1200 by 630 picture, quickly, with the longest texts', () => {
    const star = { sheet: P.grave(5, { carved: true }), size: 10 };
    card('a', 'b', 'c', star); // warm up
    const t = performance.now(), b = card(`Here lies ${'W'.repeat(20)}`, `“${'mmmm '.repeat(28)}”`, 'It lasted 365 days. Can you do better?', star, 3);
    expect(performance.now() - t).toBeLessThan(60);
    expect([b.readUInt32BE(16), b.readUInt32BE(20)]).toEqual([1200, 630]);
    const at = b.indexOf('IDAT'); expect(inflateSync(b.subarray(at + 4, at + 4 + b.readUInt32BE(at - 4)))).toHaveLength(1201 * 630);
  });
});
