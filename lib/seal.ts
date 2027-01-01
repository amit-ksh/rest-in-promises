/**
 * Sealed resolutions. The text is locked with a key made from the player's own key, so only they can
 * read it. Publishing that one lock key later opens it for everyone, and proves it never changed.
 */
import { gcm } from '@noble/ciphers/aes.js';
import { sha256 } from '@noble/hashes/sha2.js';
import bs58 from 'bs58';

const utf8 = new TextEncoder(), NONCE = new Uint8Array(12);
const digest = (label: string, data: Uint8Array) => sha256(Uint8Array.from([...utf8.encode(label), ...data]));
/** One key only ever locks one text, so a fixed nonce is safe here. */
export const sealKey = (secret: Uint8Array) => digest('DBQD1 seal', secret);

/** A fingerprint of the key goes first, so nobody can craft two keys that open two different texts. */
export function seal(text: string, secret: Uint8Array): string {
  const key = sealKey(secret), plain = utf8.encode(text);
  // Padded in steps, so the length gives little away.
  const padded = new Uint8Array(Math.ceil((plain.length + 1) / 48) * 48).fill(32);
  padded.set(plain);
  return bs58.encode(Uint8Array.from([...digest('DBQD1 print', key).slice(0, 16), ...gcm(key, NONCE).encrypt(padded)]));
}
export function unseal(sealed: string, key: Uint8Array): string | null {
  try {
    const all = bs58.decode(sealed), print = digest('DBQD1 print', key);
    if (key.length !== 32 || !all.slice(0, 16).every((b, i) => b === print[i])) return null;
    return new TextDecoder('utf-8', { fatal: true }).decode(gcm(key, NONCE).decrypt(all.slice(16))).trimEnd();
  } catch { return null; }
}
export const openWith = (sealed: string, keyText: string) => { try { return unseal(sealed, bs58.decode(keyText)); } catch { return null; } };
