// Makes the wallet that pays the fees and saves it to .env.local, so the secret never shows on screen.
import { appendFileSync, copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { ed25519 } from '@noble/curves/ed25519.js';
import bs58 from 'bs58';

const FILE = '.env.local';
if (!existsSync(FILE)) copyFileSync('.env.example', FILE);
const text = readFileSync(FILE, 'utf8');
if (/^SPONSOR_SECRET_KEY=\S/m.test(text)) { console.error(`${FILE} already has a SPONSOR_SECRET_KEY. Nothing changed.`); process.exit(1); }
const secret = ed25519.utils.randomSecretKey(), pub = ed25519.getPublicKey(secret);
const line = `SPONSOR_SECRET_KEY=${bs58.encode(Uint8Array.from([...secret, ...pub]))}`;
if (/^SPONSOR_SECRET_KEY=/m.test(text)) writeFileSync(FILE, text.replace(/^SPONSOR_SECRET_KEY=.*$/m, line)); else appendFileSync(FILE, `\n${line}\n`);
console.log(`Saved the secret to ${FILE}. Keep that file private.\n\nSend devnet SOL to this address from https://faucet.solana.com\n\n${bs58.encode(pub)}\n`);
