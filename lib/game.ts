/** The rules. Pure functions, used by the server, the browser and the tests. */
import { KINDS, hash, type Kind, type Wilt } from './pixels';
import { openWith } from './seal';
import { freeSpot, isSpot } from './world';

export const LIMITS = { name: 20, resolution: 70, cause: 60, epitaph: 140, note: 80 } as const;
/** Ten minutes past midnight, because Solana needs a moment to confirm. */
export const GRACE = 600;
const DAY = 86400;

/** n name, r resolution or q sealed resolution, z time zone, b who dared them, s spot, k kind, x handle on X, g GitHub name or repository that waters it */
export type Join = { t: 'j'; p: string; n: string; r?: string; z: number; b?: string; s?: number; k?: number; x?: string; q?: string; g?: string };
/** d is the day being watered, u an update for everyone to read */
export type Check = { t: 'c'; p: string; d: number; u?: string };
export type Epitaph = { t: 'x'; p: string; c: string; e: string };
/** i is the number of records so far, so an old handle cannot be sent again by someone else */
export type Handle = { t: 'h'; p: string; i: number; x: string };
export type Reveal = { t: 'r'; p: string; k: string };
/** Links a GitHub name or one repository. From then on, a public push waters the plant. */
export type Link = { t: 'g'; p: string; i: number; g: string };
/** Watered by a push. Written by the site, not the player: g is the repository, a is GitHub's own time of the push. */
export type Push = { t: 'w'; p: string; d: number; g: string; a: number };
export type Payload = Join | Check | Epitaph | Handle | Reveal | Link | Push;
export const MOVES = ['j', 'c', 'x', 'h', 'r', 'g', 'w'];

export type Receipt = { kind: 'join' | 'check' | 'epitaph' | 'handle' | 'reveal' | 'link' | 'push'; day: number; at: number; sig: string; note?: string; repo?: string };
export type Player = {
  id: string; name: string; resolution?: string; seal?: string; tz: number; parent?: string;
  spot: number; kind: Kind; handle?: string; github?: string;
  joinDay: number; lastDay: number;
  epitaph?: { cause: string; text: string; at: number; quit: boolean };
  receipts: Receipt[];
};
export type Game = Map<string, Player>;

/** Days since 1970 on the player's own calendar. tz is minutes ahead of UTC. */
export const dayOf = (at: number, tz: number) => Math.floor((at + tz * 60) / DAY);

/** The moment a player dies unless they check in for the day after their last one. */
export const deadline = (p: Player) => (p.lastDay + 2) * DAY - p.tz * 60 + GRACE;

export const isAlive = (p: Player, at: number) => !p.epitaph?.quit && at < deadline(p);

const length = (s: string) => [...s].length;
/** Emoji and many scripts take 3 or 4 bytes a character, and one transaction holds 1,232. */
const MAX_BYTES = 640;
const bytes = (...s: string[]) => new TextEncoder().encode(JSON.stringify(s)).length;
export const handle = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(s);
const MAX_HANDLES = 5;
/** "name" or "name/repository", by GitHub's own rules. */
export const isLink = (s: unknown): s is string => typeof s === 'string' && /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}(?:\/[\w.-]{1,100})?$/i.test(s);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
/** The push that waters this day. Ten minutes past midnight still count for the day before, as they do by hand. */
export const pushFor = <T extends { at: number }>(pushes: T[], day: number, tz: number) => pushes.find((q) => dayOf(q.at, tz) === day || dayOf(q.at - GRACE, tz) === day);
const text = (s: unknown, max: number): s is string =>
  typeof s === 'string' && s.trim() === s && length(s) >= 1 && length(s) <= max;

/** Why this move is not allowed at this moment, or null if it is. */
export function problem(game: Game, m: Payload, at: number): string | null {
  const p = game.get(m.p);
  if (m.t === 'j') {
    if (p) return 'You already have a plot.';
    if (!text(m.n, LIMITS.name)) return `Use a name of 1 to ${LIMITS.name} characters.`;
    if (m.q !== undefined) {
      if (m.r !== undefined || typeof m.q !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{60,480}$/.test(m.q)) return 'That sealed resolution is damaged.';
    } else if (!text(m.r, LIMITS.resolution)) return `Use a resolution of 1 to ${LIMITS.resolution} characters.`;
    if (!Number.isInteger(m.z) || m.z < -720 || m.z > 840) return 'That time zone does not exist.';
    if (m.s !== undefined && !isSpot(m.s)) return 'Nothing can grow there.';
    if (m.k !== undefined && !(Number.isInteger(m.k) && KINDS[m.k])) return 'We do not have that plant.';
    if (m.x !== undefined && !handle(m.x)) return 'That is not a handle on X.';
    if (m.g !== undefined && !isLink(m.g)) return 'That is not a GitHub name or repository.';
    return null;
  }
  if (!p) return 'There is no plot with that key.';
  if (m.t === 'g') {
    if (!isAlive(p, at)) return 'Too late. This one is already dead.';
    if (m.i !== p.receipts.length) return 'Something changed. Refresh and try again.';
    if (m.g !== '' && !isLink(m.g)) return 'That is not a GitHub name or repository.';
    if (m.g === (p.github ?? '')) return 'That is already linked.';
    return p.receipts.filter((r) => r.kind === 'link').length >= MAX_HANDLES ? 'You have changed this enough times.' : null;
  }
  if (m.t === 'w') {
    if (!isAlive(p, at)) return 'Too late. This one is already dead.';
    if (!p.github || !isLink(m.g) || !(same(m.g, p.github) || same(m.g.split('/')[0], p.github))) return 'That repository does not water this plant.';
    if (!Number.isInteger(m.d) || m.d !== p.lastDay + 1) return 'That day is already watered.';
    if (!Number.isInteger(m.a) || m.a > at + 60 || !pushFor([{ at: m.a }], m.d, p.tz)) return 'That push was on another day.';
    return m.d > dayOf(at, p.tz) ? 'Already watered today.' : null;
  }
  if (m.t === 'c') {
    if (!isAlive(p, at)) return 'Too late. This one is already dead.';
    if (!Number.isInteger(m.d) || m.d !== p.lastDay + 1) return 'That day is already watered.';
    if (m.d > dayOf(at, p.tz)) return 'Already watered today. Come back tomorrow.';
    if (m.u !== undefined && !text(m.u, LIMITS.note)) return `Keep the update to ${LIMITS.note} characters.`;
    return null;
  }
  if (m.t === 'h') {
    if (m.i !== p.receipts.length) return 'Something changed. Refresh and try again.';
    if (m.x !== '' && !handle(m.x)) return 'That is not a handle on X.';
    if (m.x === (p.handle ?? '')) return 'That is already your handle.';
    return p.receipts.filter((r) => r.kind === 'handle').length >= MAX_HANDLES ? 'You have changed your handle enough times.' : null;
  }
  if (m.t === 'r') {
    if (!p.seal || p.resolution) return 'There is nothing to reveal.';
    return text(openWith(p.seal, m.k), LIMITS.resolution) ? null : 'That key does not open this resolution.';
  }
  if (p.epitaph) return 'This stone is already carved.';
  if (!text(m.c, LIMITS.cause)) return `Use a cause of death of 1 to ${LIMITS.cause} characters.`;
  if (!text(m.e, LIMITS.epitaph)) return `Use an epitaph of 1 to ${LIMITS.epitaph} characters.`;
  if (bytes(m.c, m.e) > MAX_BYTES) return 'That does not fit in one Solana transaction. Use fewer emoji.';
  return null;
}

export const spotsTaken = (game: Game) => new Set([...game.values()].map((p) => p.spot));

/** Plays one record. `at` is Solana's block time, so nobody can backdate it. */
export function apply(game: Game, m: Payload, at: number, sig: string): boolean {
  if (problem(game, m, at)) return false;
  if (m.t === 'j') {
    const day = dayOf(at, m.z), parent = m.b ? game.get(m.b) : undefined, taken = spotsTaken(game);
    game.set(m.p, {
      id: m.p, name: m.n, resolution: m.r, seal: m.q, tz: m.z, parent: parent?.id, handle: m.x, github: m.g,
      kind: KINDS[m.k ?? hash(m.p) % KINDS.length],
      // Two people can ask for one spot at the same moment. The second gets the closest free one.
      spot: freeSpot(taken, m.s ?? parent?.spot),
      joinDay: day, lastDay: day, receipts: [{ kind: 'join', day, at, sig }],
    });
    return true;
  }
  const p = game.get(m.p)!;
  if (m.t === 'c') {
    p.lastDay = m.d;
    p.receipts.push({ kind: 'check', day: m.d, at, sig, ...(m.u ? { note: m.u } : {}) });
  } else if (m.t === 'w') {
    p.lastDay = m.d;
    p.receipts.push({ kind: 'push', day: m.d, at, sig, repo: m.g });
  } else if (m.t === 'g') {
    p.github = m.g || undefined;
    p.receipts.push({ kind: 'link', day: dayOf(at, p.tz), at, sig });
  } else if (m.t === 'h') {
    p.handle = m.x || undefined;
    p.receipts.push({ kind: 'handle', day: dayOf(at, p.tz), at, sig });
  } else if (m.t === 'r') {
    p.resolution = openWith(p.seal!, m.k)!;
    p.receipts.push({ kind: 'reveal', day: dayOf(at, p.tz), at, sig });
  } else {
    p.epitaph = { cause: m.c, text: m.e, at, quit: isAlive(p, at) };
    p.receipts.push({ kind: 'epitaph', day: dayOf(at, p.tz), at, sig });
  }
  return true;
}

export type View = {
  id: string; name: string; tz: number; joinDay: number; lastDay: number;
  /** Missing while it is sealed. `seal` is the locked text, which only the owner can open. */
  resolution?: string; seal?: string;
  spot: number; kind: Kind; handle?: string; github?: string;
  /** Their latest update. */
  note?: { text: string; day: number };
  parent?: { id: string; name: string };
  alive: boolean; watered: boolean;
  /** Days kept, counting the day they joined. */
  days: number;
  deadline: number; diedAt?: number; quit: boolean; cause?: string; epitaph?: string;
  /** Everyone below them in the chain, not only direct friends. */
  branch: number; branchAlive: number;
};
export type Detail = View & { receipts: Receipt[]; recruits: View[] };
export type State = {
  mode: 'solana' | 'practice'; cluster: string; sponsor: string; now: number;
  /** Changes whenever anything in the garden does. */
  version: string;
  total: number; alive: number; dead: number; plants: View[];
  /** Spots that look free but are not. */
  reserved: number[];
};

/** How dry a living plant is. It starts to die on any day it is not watered. */
export function wiltOf(v: Pick<View, 'watered' | 'deadline'>, now: number): Wilt {
  const hours = (v.deadline - GRACE - now) / 3600;
  return v.watered || hours > 24 ? 0 : hours > 12 ? 1 : hours > 5 ? 2 : 3;
}

export function views(game: Game, at: number, hidden: ReadonlySet<string> = new Set()): View[] {
  const branch = new Map<string, [number, number]>();
  // A parent always joined before their recruits, so going backwards adds up whole branches.
  for (const p of [...game.values()].reverse()) {
    if (!p.parent) continue;
    const own = branch.get(p.id) ?? [0, 0];
    const up = branch.get(p.parent) ?? [0, 0];
    branch.set(p.parent, [up[0] + own[0] + 1, up[1] + own[1] + (isAlive(p, at) ? 1 : 0)]);
  }
  return [...game.values()].filter((p) => !hidden.has(p.id)).map((p) => {
    const alive = isAlive(p, at);
    const parent = p.parent && !hidden.has(p.parent) ? game.get(p.parent) : undefined;
    const last = p.receipts.findLast((r) => r.note), note = last && { text: last.note!, day: last.day };
    const [b, ba] = branch.get(p.id) ?? [0, 0];
    return {
      id: p.id, name: p.name, resolution: p.resolution, seal: p.resolution ? undefined : p.seal, tz: p.tz, spot: p.spot, kind: p.kind, handle: p.handle, github: p.github, note, joinDay: p.joinDay, lastDay: p.lastDay,
      parent: parent && { id: parent.id, name: parent.name },
      alive, watered: alive && p.lastDay >= dayOf(at, p.tz), days: p.lastDay - p.joinDay + 1,
      deadline: deadline(p), diedAt: alive ? undefined : p.epitaph?.quit ? p.epitaph.at : deadline(p),
      quit: !!p.epitaph?.quit, cause: p.epitaph?.cause, epitaph: p.epitaph?.text, branch: b, branchAlive: ba,
    };
  });
}

/** Quitter's Day is the second Friday of January. */
export function quittersDay(year: number): number {
  const first = new Date(Date.UTC(year, 0, 1)).getUTCDay();
  return 1 + ((5 - first + 7) % 7) + 7;
}
export const days = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`;
