import { ed25519 } from '@noble/curves/ed25519.js';
import bs58 from 'bs58';
import { describe, expect, it } from 'vitest';
import { decode, encode, moveText, newKeys, readSecret, sign } from '@/lib/codec';
import { LIMITS, apply, problem, type Game, type Payload } from '@/lib/game';
import { MAX_TX, buildTransaction } from '@/lib/tx';
import { seal } from '@/lib/seal';
import { SERIOUS, objection, tidy } from '@/lib/words';

const sponsor = newKeys(), player = newKeys(), other = newKeys();
const hash = bs58.encode(new Uint8Array(32).fill(9));
const check: Payload = { t: 'c', p: player.id, d: 20820 };

describe('memos', () => {
  it('round trips, including odd characters', () => {
    const m: Payload = { t: 'x', p: player.id, c: '} fake " {', e: 'नमस्ते 🌵 "quoted" } x y' };
    expect(decode(encode(m, sign(moveText(m), player), sponsor), sponsor.id)).toEqual(m);
  });
  it('rejects a move signed by someone else, a self-approved one and an edited one', () => {
    expect(decode(encode(check, sign(moveText(check), other), sponsor), sponsor.id)).toBeNull();
    expect(decode(encode(check, sign(moveText(check), player), other), sponsor.id)).toBeNull();
    const good = encode(check, sign(moveText(check), player), sponsor);
    expect(decode(good, sponsor.id)).toEqual(check);
    expect(decode(good.replace('20820', '20821'), sponsor.id)).toBeNull();
  });
  it('ignores memos that are not ours', () => {
    for (const s of ['', 'gm', 'DBQD1 {} a b', 'DBQD1 {"t":"c"} a b']) expect(decode(s, sponsor.id)).toBeNull();
  });
  it('reads both kinds of secret key', () => {
    const full = Uint8Array.from([...sponsor.secret, ...bs58.decode(sponsor.id)]);
    expect(readSecret(bs58.encode(full))).toEqual(sponsor.secret);
    expect(readSecret(JSON.stringify([...full]))).toEqual(sponsor.secret);
    expect(() => readSecret('abc')).toThrow();
  });
});

describe('transactions', () => {
  it('are signed by the sponsor', () => {
    const tx = buildTransaction(sponsor, 'hello', hash), bytes = Buffer.from(tx.base64, 'base64');
    expect(ed25519.verify(bs58.decode(tx.signature), bytes.subarray(65), bs58.decode(sponsor.id))).toBe(true);
  });
  it('fit in 1,232 bytes whenever the rules allow the text', () => {
    const at = 1798790400, game: Game = new Map();
    apply(game, { t: 'j', p: player.id, n: 'a', r: 'b', z: 0 }, at, 's');
    let allowed = 0;
    for (const ch of ['a', '"', 'é', 'न', '🌵']) for (const cut of [1, 0.9, 0.7]) {
      const wide = (n: number) => ch.repeat(Math.floor(n * cut));
      const moves: [Game, Payload][] = [
        [game, { t: 'x', p: player.id, c: wide(LIMITS.cause), e: wide(LIMITS.epitaph) }],
        [new Map(), { t: 'j', p: player.id, n: wide(LIMITS.name), r: wide(LIMITS.resolution), z: -720, b: other.id, s: 99990, k: 5, x: 'a'.repeat(15) }],
        [new Map(), { t: 'j', p: player.id, n: wide(LIMITS.name), q: seal(wide(LIMITS.resolution), player.secret), z: -720, b: other.id, s: 99990, k: 5, x: 'a'.repeat(15) }],
        [game, { t: 'c', p: player.id, d: 20820, u: wide(LIMITS.note) }],
      ];
      for (const [g, m] of moves) {
        if (problem(g, m, at)) continue;
        allowed++;
        const tx = buildTransaction(sponsor, encode(m, sign(moveText(m), player), sponsor), hash);
        expect(Buffer.from(tx.base64, 'base64').length).toBeLessThanOrEqual(MAX_TX);
      }
    }
    expect(allowed).toBeGreaterThan(40);
  });
});

describe('words', () => {
  it('blocks private details and links but not normal resolutions', () => {
    for (const s of ['mail me@x.com', 'ask @someone', 'see evil.xyz', 'call 98765 43210', 'https://a.b']) expect(objection(s)).toBeTruthy();
    for (const s of ['Read 52 books in 2027', 'Gym 4x a week, 6:30', 'Stop scrolling. Really.', 'Learn Node.js']) expect(objection(s)).toBeNull();
  });
  it('strips hidden characters', () => expect(tidy(' a\u202e\n\tb\u200b ')).toBe('a b'));
  it('knows when not to joke', () => {
    expect(SERIOUS.test('my dad passed away')).toBe(true);
    expect(SERIOUS.test('it was raining')).toBe(false);
  });
});
