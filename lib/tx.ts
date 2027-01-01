/** Builds and signs the one kind of transaction this app sends: a memo, paid for by the sponsor. */
import { ed25519 } from '@noble/curves/ed25519.js';
import bs58 from 'bs58';
import type { Keys } from './codec';

export const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr';
const COMPUTE_BUDGET = 'ComputeBudget111111111111111111111111111111';
export const MAX_TX = 1232;

function shortLength(n: number): number[] {
  const out: number[] = [];
  do { out.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
  return out;
}

export function buildMessage(payer: string, memo: string, blockhash: string): Uint8Array {
  const data = new TextEncoder().encode(memo);
  const limit = new Uint8Array(5);
  limit[0] = 2; // SetComputeUnitLimit
  new DataView(limit.buffer).setUint32(1, 700_000, true);
  return Uint8Array.from([
    1, 0, 2, // one signer, two read-only programs
    3, ...bs58.decode(payer), ...bs58.decode(COMPUTE_BUDGET), ...bs58.decode(MEMO_PROGRAM),
    ...bs58.decode(blockhash),
    2,
    1, 0, limit.length, ...limit,
    2, 0, ...shortLength(data.length), ...data,
  ]);
}

export function buildTransaction(sponsor: Keys, memo: string, blockhash: string) {
  const message = buildMessage(sponsor.id, memo, blockhash);
  const sig = ed25519.sign(message, sponsor.secret);
  const bytes = Uint8Array.from([1, ...sig, ...message]);
  if (bytes.length > MAX_TX) throw new Error('That is too long for one Solana transaction.');
  return { signature: bs58.encode(sig), base64: Buffer.from(bytes).toString('base64') };
}
