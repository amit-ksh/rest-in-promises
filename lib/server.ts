import { askText, encode, moveText, sign, verify } from './codec';
import { MOVES, dayOf, deadline, isAlive, problem, pushFor, views, type Detail, type Payload, type Player, type State } from './game';
import { pushes } from './gardens';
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
  if (!move || typeof sig !== 'string' || !MOVES.includes(move.t) || move.t === 'w' || typeof move.p !== 'string') throw new Trouble('That request makes no sense.');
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
  const link = move.t === 'j' || move.t === 'g' ? move.g : '';
  if (link && !(await pushes([link]))[0]) throw new Trouble(link.includes('/') ? 'GitHub has no public repository with that name.' : 'GitHub has nobody with that name.', 404);
  const names = [handle, link].filter((t): t is string => !!t);
  if (texts.length || names.length) { const bad = await moderate([...texts, ...names]); if (bad) throw new Trouble(bad); }
  const before = game.get(move.p)?.receipts.length ?? 0;
  await record(encode(move, sig, ledger.sponsor), (c) => (c.game.get(move.p)?.receipts.length ?? 0) > before);
  return (await getPlayer(move.p)).player!;
}

const ASK = 50, WRITE = 5;
/** Waters linked plants whose owners pushed to GitHub. With an id, only that one. Safe to run at any time, by anyone. */
export async function tend(id?: string): Promise<{ thirsty: number; watered: string[] }> {
  const { ledger, game } = await load(0), now = ledger.now(), secret = hidden();
  const due = (p: Player) => !!p.github && !secret.has(p.id) && isAlive(p, now) && p.lastDay < dayOf(now, p.tz);
  // Whoever dies first goes first. When there are more than one question can hold, runs take turns.
  const all = [...game.values()].filter((p) => due(p) && (!id || p.id === id)).sort((a, b) => deadline(a) - deadline(b));
  const from = all.length > ASK ? (Math.floor(now / 300) * ASK) % all.length : 0, some = [...all.slice(from), ...all.slice(0, from)].slice(0, ASK);
  if (!some.length) return { thirsty: 0, watered: [] };
  const found = await pushes(some.map((p) => p.github!)), watered: string[] = [];
  for (const [i, p] of some.entries()) {
    const day = p.lastDay + 1, push = pushFor(found[i] ?? [], day, p.tz); if (!push) continue;
    const move: Payload = { t: 'w', p: p.id, d: day, g: push.repo, a: push.at };
    if (problem(game, move, ledger.now())) continue;
    try { await record(encode(move, sign(moveText(move), ledger.sponsor), ledger.sponsor), (c) => c.game.get(p.id)!.lastDay >= day); watered.push(p.id); } catch (e) { console.error('not watered:', (e as Error).message); }
    if (watered.length >= WRITE) break;
  }
  return { thirsty: all.length, watered };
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
