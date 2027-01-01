'use client';
import bs58 from 'bs58';
import { keysFrom, moveText, askText, newKeys, readSecret, sign, type Keys } from './codec';
import type { Detail, Payload } from './game';
import type { Carving } from './gemini';

const SLOT = 'dbqd.key';
export function myKeys(): Keys | null {
  try { const s = localStorage.getItem(SLOT); return s ? keysFrom(readSecret(s)) : null; } catch { return null; }
}
export const keyText = (k: Keys) => bs58.encode(k.secret);
export function saveKeys(k: Keys) { localStorage.setItem(SLOT, keyText(k)); }
export function forgetKeys() { localStorage.removeItem(SLOT); }
export function useKeyText(s: string): Keys { const k = keysFrom(readSecret(s)); saveKeys(k); return k; }
export const freshKeys = newKeys;

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => { throw new Error('No connection. Check your internet and try again.'); });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'Something broke on our side. Try again.');
  return data;
}
export const send = (move: Payload, k: Keys) => post<Detail>('/api/act', { move, sig: sign(moveText(move), k) });
/** Asks the site to look at GitHub now instead of at its next round. */
export const tend = (id: string) => post<{ watered: string[] }>('/api/tend', { id });
export const askEpitaph = (excuse: string, turn: number, k: Keys) =>
  post<Carving>('/api/epitaph', { id: k.id, excuse, turn, sig: sign(askText(k.id, excuse), k) });

export const postOnX = (text: string, url: string) =>
  `https://x.com/intent/post?${new URLSearchParams({ text, url })}`;
