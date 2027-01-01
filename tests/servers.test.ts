import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { encode, keysFrom, moveText, sign } from '@/lib/codec';
import bs58 from 'bs58';
import type { Payload } from '@/lib/game';

const sponsor = keysFrom(new Uint8Array(32).fill(9)), player = keysFrom(new Uint8Array(32).fill(3));
const at = Math.floor(Date.now() / 1000) - 60;
const join: Payload = { t: 'j', p: player.id, n: 'Ana', r: 'run daily', z: 0, s: 3, k: 0 } as unknown as Payload;
const row = { signature: 'one', blockTime: at, err: null, memo: `[9] ${encode(join, sign(moveText(join), player), sponsor)}` };
const asked: string[] = [];
let down: string[] = [];

beforeEach(() => {
  vi.resetModules(); delete (globalThis as { __dbqd?: unknown }).__dbqd; asked.length = 0; down = [];
  vi.stubEnv('SPONSOR_SECRET_KEY', bs58.encode(sponsor.secret)); vi.stubEnv('SOLANA_RPC_URL', 'https://a.test, https://b.test');
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url); await new Promise((r) => setTimeout(r, 5));
    if (down.includes(url)) return Response.json({ error: { message: 'blocked' } }, { status: 403 });
    return Response.json({ result: [row] }); // A lagging server: it ignores "until" and repeats itself.
  });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it('asks the next server when one refuses', async () => {
  down = ['https://a.test'];
  const { load } = await import('@/lib/ledger');
  expect((await load()).game.size).toBe(1);
  expect(asked).toEqual(['https://a.test', 'https://b.test']);
});
it('says so when every server refuses', async () => {
  down = ['https://a.test', 'https://b.test'];
  const { load } = await import('@/lib/ledger');
  await expect(load()).rejects.toThrow(/blocked/);
});
it('counts a record once when visitors read together or a server repeats itself', async () => {
  const { load } = await import('@/lib/ledger');
  const [c] = await Promise.all([load(0), load(0), load(0)]);
  await load(0);
  expect(c.recent).toHaveLength(1);
  expect(c.game.get(player.id)!.receipts).toHaveLength(1);
});
