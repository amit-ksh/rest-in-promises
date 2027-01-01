/**
 * How a move is written on Solana. One memo holds the move, the player's signature (only they
 * could make it) and the sponsor's signature (it passed the word filter). Anyone can check both.
 */
import { ed25519 } from '@noble/curves/ed25519.js';
import bs58 from 'bs58';
import { MOVES, type Payload } from './game';

// Short for the app's first name, Dead by Quitter's Day. Records already on Solana carry it, so it stays.
const TAG = 'DBQD1';
const utf8 = new TextEncoder();

export type Keys = { id: string; secret: Uint8Array };
export const keysFrom = (secret: Uint8Array): Keys => ({ id: bs58.encode(ed25519.getPublicKey(secret)), secret });
export const newKeys = () => keysFrom(ed25519.utils.randomSecretKey());

/** Accepts a base58 secret (32 or 64 bytes) or the JSON array Solana's own tools write. */
export function readSecret(s: string): Uint8Array {
  const bytes = s.trim().startsWith('[') ? Uint8Array.from(JSON.parse(s) as number[]) : bs58.decode(s.trim());
  if (bytes.length !== 32 && bytes.length !== 64) throw new Error('That key is the wrong length.');
  return bytes.slice(0, 32);
}

export const sign = (message: string, k: Keys) => bs58.encode(ed25519.sign(utf8.encode(message), k.secret));
export function verify(message: string, sig: string, id: string): boolean {
  try { return ed25519.verify(bs58.decode(sig), utf8.encode(message), bs58.decode(id)); } catch { return false; }
}

/** Fixed key order, so both sides sign the same text. */
export function canonical(m: Payload): string {
  // JSON.stringify leaves out the fields that are undefined.
  if (m.t === 'j') return JSON.stringify({ t: 'j', p: m.p, n: m.n, r: m.r, z: m.z, b: m.b || undefined, s: m.s, k: m.k, x: m.x, q: m.q, g: m.g });
  if (m.t === 'c') return JSON.stringify({ t: 'c', p: m.p, d: m.d, u: m.u });
  if (m.t === 'h') return JSON.stringify({ t: 'h', p: m.p, i: m.i, x: m.x });
  if (m.t === 'r') return JSON.stringify({ t: 'r', p: m.p, k: m.k });
  if (m.t === 'g') return JSON.stringify({ t: 'g', p: m.p, i: m.i, g: m.g });
  if (m.t === 'w') return JSON.stringify({ t: 'w', p: m.p, d: m.d, g: m.g, a: m.a });
  return JSON.stringify({ t: 'x', p: m.p, c: m.c, e: m.e });
}

export const moveText = (m: Payload) => `${TAG} ${canonical(m)}`;
export const askText = (id: string, excuse: string) => `${TAG} epitaph ${id} ${excuse}`;
const approvalText = (m: Payload, playerSig: string) => `${TAG} ok ${canonical(m)} ${playerSig}`;

export const encode = (m: Payload, playerSig: string, sponsor: Keys) =>
  `${moveText(m)} ${playerSig} ${sign(approvalText(m, playerSig), sponsor)}`;

export function decode(memo: string, sponsorId: string): Payload | null {
  const found = /^DBQD1 (\{.*\}) (\w+) (\w+)$/s.exec(memo);
  if (!found) return null;
  try {
    const m = JSON.parse(found[1]) as Payload;
    if (!MOVES.includes(m.t) || typeof m.p !== 'string' || canonical(m) !== found[1]) return null;
    if (!verify(approvalText(m, found[2]), found[3], sponsorId)) return null;
    // Only the site can report a push, and only for a plant whose owner linked that GitHub name.
    return verify(moveText(m), found[2], m.t === 'w' ? sponsorId : m.p) ? m : null;
  } catch { return null; }
}
