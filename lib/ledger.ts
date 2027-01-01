/** Where records live. Solana is the only database; practice mode uses a local file instead. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { decode, keysFrom, readSecret, type Keys } from './codec';
import { apply, type Game } from './game';
import { buildTransaction } from './tx';

type Row = { memo: string; at: number; sig: string };
interface Ledger {
  mode: 'solana' | 'practice'; cluster: string; sponsor: Keys;
  now(): number;
  /** Rows after the one given, oldest first. */
  since(sig?: string): Promise<Row[]>;
  write(memo: string): Promise<string>;
}
export class Trouble extends Error { constructor(message: string, readonly status = 400) { super(message); } }

const env = process.env;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function solana(secret: string): Ledger {
  const sponsor = keysFrom(readSecret(secret));
  const cluster = env.SOLANA_CLUSTER || 'devnet';
  // One or more servers, separated by commas. When one fails, the next one is asked.
  const urls = (env.SOLANA_RPC_URL || `https://api.${cluster}.solana.com`).split(',').map((u) => u.trim()).filter(Boolean);
  let turn = 0;
  async function rpc<T>(method: string, params: unknown[]): Promise<T> {
    for (let tries = 0; ; tries++) {
      const last = tries >= Math.max(3, urls.length);
      const res = await fetch(urls[turn % urls.length], {
        method: 'POST', headers: { 'content-type': 'application/json' }, cache: 'no-store',
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(8_000),
      }).catch(() => null);
      const body = (await res?.json().catch(() => null)) as { result?: T; error?: { message: string } } | null;
      if (!last && (!res?.ok || !body)) {
        if (urls.length > 1) turn++;
        if (urls.length === 1 && res?.status !== 429) throw new Trouble(`Solana said no: ${body?.error?.message ?? res?.status ?? 'no answer'}`, 502);
        await wait(urls.length > 1 ? 150 * (tries + 1) : 500 * 2 ** tries); continue;
      }
      if (!body || body.error || !res?.ok) throw new Trouble(`Solana said no: ${body?.error?.message ?? res?.status ?? 'no answer'}`, 502);
      return body.result as T;
    }
  }
  return {
    mode: 'solana', cluster, sponsor,
    now: () => Date.now() / 1000,
    async since(until) {
      type Sig = { signature: string; blockTime: number | null; err: unknown; memo: string | null };
      const rows: Row[] = [];
      let before: string | undefined;
      for (;;) {
        const page = await rpc<Sig[]>('getSignaturesForAddress', [sponsor.id, { limit: 1000, until, before, commitment: 'confirmed' }]);
        for (const s of page) {
          // The RPC writes memos as "[byte length] text".
          rows.push({ sig: s.signature, at: s.blockTime ?? 0, memo: s.err || !s.blockTime ? '' : (s.memo ?? '').replace(/^\[\d+\] /, '') });
        }
        if (page.length < 1000) return rows.reverse();
        before = page.at(-1)!.signature;
      }
    },
    async write(memo) {
      const { value } = await rpc<{ value: { blockhash: string } }>('getLatestBlockhash', [{ commitment: 'confirmed' }]);
      const tx = buildTransaction(sponsor, memo, value.blockhash);
      const send = () => rpc<string>('sendTransaction', [tx.base64, { encoding: 'base64', preflightCommitment: 'confirmed' }]);
      await send();
      for (let i = 1; i <= 25; i++) {
        await wait(1000);
        const r = await rpc<{ value: ({ err: unknown; confirmationStatus: string } | null)[] }>('getSignatureStatuses', [[tx.signature]]);
        const s = r.value[0];
        if (s?.err) throw new Trouble('Solana rejected that record. Try again.', 502);
        if (s && s.confirmationStatus !== 'processed') return tx.signature;
        if (i % 6 === 0) await send().catch(() => {});
      }
      throw new Trouble('Solana is slow right now. Wait a minute, then refresh before you try again.', 504);
    },
  };
}

function practice(): Ledger {
  // A fixed, public key. It never holds money and only signs practice records.
  const sponsor = keysFrom(new Uint8Array(32).fill(7));
  const file = join(/*turbopackIgnore: true*/ process.cwd(), env.PRACTICE_FILE || '.data/practice.json');
  type Store = { offset: number; rows: Row[] };
  const read = (): Store => { try { return JSON.parse(readFileSync(file, 'utf8')) as Store; } catch { return { offset: 0, rows: [] }; } };
  const now = () => Date.now() / 1000 + read().offset;
  return {
    mode: 'practice', cluster: 'practice', sponsor, now,
    async since(sig) {
      const { rows } = read();
      return rows.slice(rows.findIndex((r) => r.sig === sig) + 1);
    },
    async write(memo) {
      const store = read();
      const sig = `practice-${store.rows.length + 1}`;
      store.rows.push({ memo, sig, at: Math.floor(now()) });
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(store, null, 1));
      return sig;
    },
  };
}

type Cache = { ledger: Ledger; game: Game; last?: string; readAt: number; recent: number[]; seen: Set<string> };
// Kept on globalThis so that every route in one server shares it.
const box = globalThis as unknown as { __dbqd?: Cache };

function cache(): Cache {
  if (!box.__dbqd) {
    if (!env.SPONSOR_SECRET_KEY && (env.VERCEL || globalThis.navigator?.userAgent === 'Cloudflare-Workers')) throw new Trouble('SPONSOR_SECRET_KEY is not set on this deployment.', 503);
    box.__dbqd = { ledger: env.SPONSOR_SECRET_KEY ? solana(env.SPONSOR_SECRET_KEY) : practice(), game: new Map(), readAt: 0, recent: [], seen: new Set() };
  }
  return box.__dbqd;
}

async function refresh(c: Cache) {
  // Two visitors can read at the same moment. Cloudflare does not let one request wait for another's
  // network call, so both read, and every row is counted once.
  for (const row of await c.ledger.since(c.last)) {
    if (c.seen.has(row.sig)) continue;
    c.seen.add(row.sig);
    const move = row.memo && decode(row.memo, c.ledger.sponsor.id);
    if (move) apply(c.game, move, row.at, row.sig);
    c.recent.push(row.at);
    c.last = row.sig;
  }
  const dayAgo = c.ledger.now() - 86400;
  c.recent = c.recent.filter((at) => at > dayAgo);
  c.readAt = Date.now();
}

export async function load(maxAge = 6000): Promise<Cache> {
  const c = cache();
  if (c.ledger.mode === 'practice') maxAge = 0;
  if (Date.now() - c.readAt > maxAge) {
    try { await refresh(c); } catch (e) {
      // Slightly old news is better than an error page.
      if (!c.readAt) throw e;
    }
  }
  return c;
}

export async function record(memo: string, done: (c: Cache) => boolean): Promise<Cache> {
  const c = await load(0);
  if (c.recent.length >= Number(env.DAILY_CAP || 5000)) throw new Trouble('The garden is full for today. Try again tomorrow.', 503);
  await c.ledger.write(memo);
  for (let i = 0; i < 8; i++) {
    await load(0);
    if (done(c)) return c;
    await wait(700);
  }
  throw new Trouble('It was sent to Solana but is not showing yet. Refresh in a minute.', 504);
}
export const hidden = () => new Set((env.HIDDEN_PLAYERS || '').split(',').map((s) => s.trim()).filter(Boolean));
