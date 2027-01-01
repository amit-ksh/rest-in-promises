// Fills .data/demo.json with an invented crowd, to see a busy garden on your own computer.
// Practice mode only. Run it with: npm run demo
import { mkdirSync, writeFileSync } from 'node:fs';
import { ed25519 } from '@noble/curves/ed25519.js';
import { gcm } from '@noble/ciphers/aes.js';
import { sha256 } from '@noble/hashes/sha2.js';
import bs58 from 'bs58';

const utf8 = (s) => new TextEncoder().encode(s), sponsor = new Uint8Array(32).fill(7), Z = 330, DAY = 86400;
const sign = (text, secret) => bs58.encode(ed25519.sign(utf8(text), secret));
const now = Math.floor(Date.now() / 1000), today = Math.floor((now + Z * 60) / DAY), rows = [];
const add = (who, move, at) => { const j = JSON.stringify(move), sig = sign(`DBQD1 ${j}`, who.secret); rows.push({ at: Math.floor(at), sig: `demo-${rows.length}`, memo: `DBQD1 ${j} ${sig} ${sign(`DBQD1 ok ${j} ${sig}`, sponsor)}` }); };
const lock = (text, secret) => { const key = sha256(Uint8Array.from([...utf8('DBQD1 seal'), ...secret])), pad = new Uint8Array(48).fill(32); pad.set(utf8(text)); return bs58.encode(Uint8Array.from([...sha256(Uint8Array.from([...utf8('DBQD1 print'), ...key])).slice(0, 16), ...gcm(key, new Uint8Array(12)).encrypt(pad)])); };

const PEOPLE = `Night Owl|write every day|Two pages. One of them is good.
Marigold|learn to swim|Put my face in the water!
Bix|read ten pages a day|Ten pages, one of them twice
Tess|call home every day|Mum says hi
Old Pete|no phone after ten|Slept like a log
Juno|draw one bad drawing a day|It was very bad. Perfect.
Maximilian L|finish the side project|Renamed a folder
Zed|stop buying keyboards|Looked. Did not buy.
Pixel Priya|run before breakfast|3 km and a dog chased me
Sam|cook at home|Burnt the rice, ate the rice
Kavi|learn the guitar|My fingers hurt
Luz|speak Spanish daily|Ordered a coffee. Got a tea.
Moth|sleep by eleven|10:58. Counts.
Fern|water my actual plants|The basil lives
Dot|no sugar|Somebody brought cake
Rook|one chess puzzle a day|Lost to a nine year old
Nell|meditate|Fell asleep. Counts?
Otto|journal|Dear diary, hello again
Wren|walk 8000 steps|Walked to the fridge 40 times
Iggy|ship something weekly|Shipped a button`.split('\n').map((l) => l.split('|'));
const KEEN = ['Poppy', 'Hugo', 'Ash', 'Bea', 'Cleo', 'Dev', 'Esme', 'Finn', 'Gus', 'Hana', 'Ivo', 'Jax', 'Kit', 'Lou', 'Mina', 'Nox', 'Ola', 'Pip', 'Quin', 'Ravi', 'Sol', 'Tam', 'Uma', 'Vik'];
let n = 1, first;
const spots = [6, 7, 20, 21, 5, 8, 19, 34, 33, 47, 48, 4, 9, 18, 22, 32, 46, 49, 3, 10, 17, 31, 45, 50, 2, 11, 16, 30, 44, 51, 12, 62, 63, 61, 64, 75, 76, 77, 78, 1, 13, 29, 43, 53];
[...PEOPLE, ...KEEN.map((k) => [k, 'do the thing'])].forEach(([name, r, u], i) => {
  const secret = sha256(utf8(`demo ${n++}`)), who = { secret, id: bs58.encode(ed25519.getPublicKey(secret)) }, age = [0, 1, 2, 4, 6, 9, 13, 20, 33][(i * 5) % 9], dead = i % 4 === 3, missed = dead ? 2 + (i % 2) : 0;
  const start = today - age - missed, noon = (d) => d * DAY - Z * 60 + 9 * 3600 + i * 60, hide = i % 6 === 2, last = dead ? start + Math.floor(age / 2) : i % 3 === 1 && age ? today - 1 : today;
  add(who, { t: 'j', p: who.id, n: name, ...(hide ? {} : { r }), z: Z, ...(first && i % 5 === 1 ? { b: first } : {}), s: spots[i], k: (i * 7 + (i >> 2)) % 6, ...(i % 4 === 0 ? { x: `${name.toLowerCase().replace(/\W/g, '')}_demo` } : {}), ...(hide ? { q: lock(r, secret) } : {}) }, Math.min(noon(start), now - 60));
  first ??= who.id;
  for (let d = start + 1; d <= last; d++) add(who, { t: 'c', p: who.id, d, ...(u && d >= last - 1 ? { u } : {}) }, Math.min(noon(d), now - 30));
  if (dead && i % 8 === 3) add(who, { t: 'x', p: who.id, c: 'A very comfortable sofa', e: `${name} meant every word of it, until Tuesday.` }, now - 20);
});
rows.sort((a, b) => a.at - b.at);
mkdirSync('.data', { recursive: true });
writeFileSync('.data/demo.json', JSON.stringify({ offset: 0, rows }));
console.log(`Wrote ${rows.length} invented records to .data/demo.json`);
