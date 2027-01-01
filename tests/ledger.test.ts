import { ed25519 } from '@noble/curves/ed25519.js';
import bs58 from 'bs58';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { encode, moveText, newKeys, sign, type Keys } from '@/lib/codec';
import type { Payload } from '@/lib/game';
import { seal, sealKey } from '@/lib/seal';

/** A small stand-in for a Solana node. It checks signatures and stamps its own time. */
const sponsor = newKeys();
type Tx = { signature: string; blockTime: number; memo: string | null; err: unknown };
let chain: Tx[], clock: number, pages: number, busyReplies: number;

function node(method: string, params: any[]): unknown {
  if (method === 'getLatestBlockhash') return { value: { blockhash: bs58.encode(new Uint8Array(32).fill(3)) } };
  if (method === 'getSignatureStatuses') return { value: params[0].map((s: string) => chain.some((t) => t.signature === s) ? { err: null, confirmationStatus: 'confirmed' } : null) };
  if (method === 'sendTransaction') {
    const raw = Buffer.from(params[0], 'base64'), sig = raw.subarray(1, 65), message = raw.subarray(65);
    expect(raw.length).toBeLessThanOrEqual(1232);
    expect(ed25519.verify(sig, message, bs58.decode(sponsor.id))).toBe(true);
    const memo = message.toString('utf8').slice(message.toString('utf8').indexOf('DBQD1'));
    chain.push({ signature: bs58.encode(sig), blockTime: clock, memo: `[${memo.length}] ${memo}`, err: null });
    return bs58.encode(sig);
  }
  if (method === 'getSignaturesForAddress') {
    pages++;
    const { until, before, limit } = params[1], newest = [...chain].reverse();
    const from = before ? newest.findIndex((t) => t.signature === before) + 1 : 0;
    const to = until ? newest.findIndex((t) => t.signature === until) : newest.length;
    return newest.slice(from, Math.min(to, from + limit));
  }
  throw new Error(method);
}
const outside = (k: Keys, m: Payload, approver: Keys, extra: Partial<Tx> = {}) =>
  chain.push({ signature: `x${chain.length}`, blockTime: clock, memo: `[9] ${encode(m, sign(moveText(m), k), approver)}`, err: null, ...extra });
const joinMove = (k: Keys): Payload => ({ t: 'j', p: k.id, n: 'Ana', r: 'swim', z: 0 });

async function server() {
  delete (globalThis as { __dbqd?: unknown }).__dbqd;
  return import('@/lib/server');
}
beforeEach(() => {
  chain = []; pages = 0; busyReplies = 0; clock = Math.floor(Date.now() / 1000);
  vi.stubEnv('SPONSOR_SECRET_KEY', bs58.encode(sponsor.secret)); vi.stubEnv('GEMINI_API_KEY', '');
  vi.stubGlobal('fetch', async (_: string, init: { body: string }) => {
    if (busyReplies-- > 0) return new Response('slow down', { status: 429 });
    const { method, params } = JSON.parse(init.body);
    return Response.json({ result: node(method, params) });
  });
});

describe('the Solana ledger', () => {
  it('writes a join, then reads it back with the chain\'s own time', async () => {
    const { act, getState } = await server(), k = newKeys(), move = joinMove(k);
    busyReplies = 1;
    const p = await act({ move, sig: sign(moveText(move), k) });
    expect(p).toMatchObject({ name: 'Ana', alive: true, days: 1 });
    expect(p.receipts[0]).toMatchObject({ at: clock, sig: chain[0].signature });
    expect(await getState()).toMatchObject({ mode: 'solana', cluster: 'devnet', total: 1, alive: 1 });
    await expect(act({ move, sig: sign(moveText(move), k) })).rejects.toThrow('already');
    expect(chain).toHaveLength(1);
  });
  it('screens a sealed resolution when it is revealed, not before', async () => {
    const { act, getState } = await server(), k = newKeys();
    const move: Payload = { t: 'j', p: k.id, n: 'Ana', z: 0, q: seal('buy from evil.xyz', k.secret) };
    expect(await act({ move, sig: sign(moveText(move), k) })).toMatchObject({ name: 'Ana', resolution: undefined });
    const open: Payload = { t: 'r', p: k.id, k: bs58.encode(sealKey(k.secret)) };
    await expect(act({ move: open, sig: sign(moveText(open), k) })).rejects.toThrow('links');
    expect((await getState()).plants[0].resolution).toBeUndefined();
  });
  it('keeps an update with its day, and refuses links in it', async () => {
    const { act } = await server(), k = newKeys(), day = Math.floor(clock / 86400), real = clock;
    clock = real - 86400; outside(k, joinMove(k), sponsor); clock = real;
    const say = (u: string): Payload => ({ t: 'c', p: k.id, d: day, u });
    await expect(act({ move: say('see evil.xyz'), sig: sign(moveText(say('see evil.xyz')), k) })).rejects.toThrow('links');
    expect(await act({ move: say('Ten lengths'), sig: sign(moveText(say('Ten lengths')), k) })).toMatchObject({ days: 2, note: { text: 'Ten lengths', day } });
  });
  it('ignores forged, failed and unrelated transactions', async () => {
    const { getState } = await server(), k = newKeys();
    outside(k, joinMove(k), k);
    outside(k, joinMove(k), sponsor, { err: { InstructionError: [0, 'Custom'] } });
    chain.push({ signature: 'gm', blockTime: clock, memo: '[2] gm', err: null }, { signature: 'none', blockTime: clock, memo: null, err: null });
    expect(await getState()).toMatchObject({ total: 0 });
  });
  it('does not let a late record undo a death', async () => {
    const { getPlayer } = await server(), k = newKeys(), day = Math.floor(clock / 86400), real = clock;
    clock = real - 5 * 86400; outside(k, joinMove(k), sponsor);
    clock = real; for (const d of [day - 4, day - 3, day]) outside(k, { t: 'c', p: k.id, d }, sponsor);
    expect((await getPlayer(k.id)).player).toMatchObject({ alive: false, days: 1 });
  });
  it('reads long histories page by page, in order', async () => {
    const { getState } = await server(), k = newKeys();
    outside(k, joinMove(k), sponsor);
    for (let i = 0; i < 2100; i++) chain.push({ signature: `n${i}`, blockTime: clock, memo: null, err: null });
    expect(await getState()).toMatchObject({ total: 1 });
    expect(pages).toBe(3);
  });
  it('stops at the daily cap', async () => {
    vi.stubEnv('DAILY_CAP', '1');
    const { act } = await server(), a = newKeys(), b = newKeys();
    await act({ move: joinMove(a), sig: sign(moveText(joinMove(a)), a) });
    await expect(act({ move: joinMove(b), sig: sign(moveText(joinMove(b)), b) })).rejects.toThrow('full for today');
    expect(chain).toHaveLength(1);
  });
});
