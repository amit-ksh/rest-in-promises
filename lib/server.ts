import { askText, encode, moveText, verify } from './codec';
import { MOVES, problem, views, type Detail, type Payload, type State } from './game';
import { carve, moderate, type Carving } from './gemini';
import { Trouble, hidden, load, record } from './ledger';
import { openWith } from './seal';
import { tidy } from './words';

export async function getState(): Promise<State> {
  const { ledger, game, last } = await load();
  const now = ledger.now(), secret = hidden();
  const all = views(game, now, secret);
  // The longest-lived first, then the newest graves.
  const plants = all.sort((a, b) => +b.alive - +a.alive || (a.alive ? b.days - a.days || b.branch - a.branch : b.diedAt! - a.diedAt!));
  const alive = all.filter((p) => p.alive).length, watered = all.filter((p) => p.watered).length;
  return {
    mode: ledger.mode, cluster: ledger.cluster, sponsor: ledger.sponsor.id, now,
    version: `${last ?? ''}:${alive}:${watered}`, total: all.length, alive, dead: all.length - alive, plants: plants.slice(0, 3000),
    reserved: [...secret].flatMap((id) => game.get(id)?.spot ?? []),
  };
}

export async function getPlayer(id: string): Promise<{ player: Detail | null; now: number; cluster: string }> {
  let { ledger, game } = await load();
  // A new plant may have been written through another server a moment ago.
  if (!game.has(id)) ({ ledger, game } = await load(1000));
  const now = ledger.now();
  const all = views(game, now, hidden());
  const v = all.find((p) => p.id === id);
  return { now, cluster: ledger.cluster, player: v ? { ...v, receipts: game.get(id)!.receipts, recruits: all.filter((p) => p.parent?.id === id) } : null };
}

export async function act(raw: unknown): Promise<Detail> {
  const { move, sig } = (raw ?? {}) as { move?: Payload; sig?: string };
  if (!move || typeof sig !== 'string' || !MOVES.includes(move.t) || typeof move.p !== 'string') throw new Trouble('That request makes no sense.');
  if (!verify(moveText(move), sig, move.p)) throw new Trouble('That signature does not match the key.', 403);
  const { ledger, game } = await load(0);
  const no = problem(game, move, ledger.now());
  if (no) throw new Trouble(no, 409);
  // A sealed resolution cannot be read here, so it is screened when it is revealed.
  const texts = (move.t === 'j' ? [move.n, move.r] : move.t === 'x' ? [move.c, move.e] : move.t === 'c' ? [move.u]
    : move.t === 'r' ? [openWith(game.get(move.p)!.seal!, move.k)] : []).filter((t): t is string => typeof t === 'string');
  const handle = move.t === 'j' || move.t === 'h' ? move.x?.replace(/\d/g, '') : '';
  if (texts.some((t) => t !== tidy(t))) throw new Trouble('Use plain text on one line.');
  if (move.t === 'j' && move.b && !game.has(move.b)) throw new Trouble('That invite link is broken. Join without it.');
  if (texts.length || handle) { const bad = await moderate(handle ? [...texts, handle] : texts); if (bad) throw new Trouble(bad); }
  const before = game.get(move.p)?.receipts.length ?? 0;
  await record(encode(move, sig, ledger.sponsor), (c) => (c.game.get(move.p)?.receipts.length ?? 0) > before);
  return (await getPlayer(move.p)).player!;
}

export async function suggest(raw: unknown): Promise<Carving> {
  const { id, excuse, sig, turn } = (raw ?? {}) as { id?: string; excuse?: string; sig?: string; turn?: number };
  const clean = tidy(excuse);
  if (typeof id !== 'string' || typeof sig !== 'string' || !clean) throw new Trouble('Give an excuse first.');
  if ([...clean].length > 200) throw new Trouble('Keep the excuse under 200 characters.');
  if (!verify(askText(id, clean), sig, id)) throw new Trouble('That signature does not match the key.', 403);
  const { player } = await getPlayer(id);
  if (!player) throw new Trouble('There is no plot with that key.', 404);
  if (player.epitaph) throw new Trouble('This stone is already carved.', 409);
  return carve(player, clean, Number.isInteger(turn) ? Math.max(0, turn!) : 0);
}

const hits = new Map<string, number[]>();
/** A light brake for each server. DAILY_CAP is the limit that protects the wallet. */
export function limit(req: Request, kind: string, max: number) {
  const key = `${kind}:${(req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim()}`;
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 600_000);
  if (recent.length >= max) throw new Trouble('Slow down. Try again in a few minutes.', 429);
  hits.set(key, [...recent, now]);
  if (hits.size > 5000) hits.clear();
}

export async function reply(work: () => Promise<unknown>): Promise<Response> {
  try { return Response.json(await work(), { headers: { 'cache-control': 'no-store' } }); } catch (e) {
    if (e instanceof Trouble) return Response.json({ error: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: 'Something broke on our side. Try again.' }, { status: 500 });
  }
}
