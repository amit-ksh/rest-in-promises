// Draws every sprite on one picture, test-results/sprites.png, to check the art by eye.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as P from '../lib/pixels.ts';
import { png } from '../lib/png.ts';

const p = new P.Px(1010, 800);
for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.set(x, y, P.blobs(x, y, 9) > 0.6 ? 0x6fb356 : 0x62a64f);
const ages = [1, 2, 3, 4, 5, 7, 10, 14, 21, 40];
P.KINDS.forEach((k, j) => {
  ages.forEach((d, i) => p.stamp(P.plant(k, 1234 + i * 0 + j * 77, d, 0), i * 64, j * 86));
  [1, 2, 3].forEach((w, i) => { p.stamp(P.plant(k, 99 + j * 7, 2, w), 650 + i * 50, j * 86); p.stamp(P.plant(k, 99 + j * 7, 18, w), 800 + i * 66, j * 86); });
});
for (let i = 0; i < 8; i++) p.stamp(P.grave(i * 9 + i, { carved: i % 2 === 0, fresh: i < 4, old: i > 5 }), i * 40, 530);
for (let i = 0; i < 4; i++) ['down', 'up', 'side'].forEach((f, j) => [0, 1, 2].forEach((n) => p.stamp(P.gardener(i * 17 + i, f, n), 330 + j * 54 + n * 18, 530 + i * 22)));
p.stamp(P.can(), 500, 530).stamp(P.crow(false), 520, 530).stamp(P.crow(true), 535, 530).stamp(P.butterfly(true, 0xffd35c), 550, 530).stamp(P.butterfly(false, 0xffd35c), 560, 530).stamp(P.ghost(false), 570, 530).stamp(P.ghost(true), 590, 530);
p.stamp(P.lamp(), 500, 560).stamp(P.bench(), 520, 560).stamp(P.bush(3), 560, 560).stamp(P.bush(7, false), 600, 560).stamp(P.sign(['ALIVE 128', 'DEAD 37']), 640, 530).stamp(P.pillar(), 700, 530).stamp(P.well(), 780, 530).stamp(P.hut(), 830, 530).stamp(P.lily(1), 720, 580).stamp(P.lily(2), 740, 580);
for (let i = 0; i < 4; i++) p.stamp(P.fence(), 716 + i * 16, 545);
for (let i = 0; i < 4; i++) p.stamp(P.stone(i + i * 8, 60, 76, { plain: true, old: i === 3 }), i * 76, 630);
for (let i = 0; i < 8; i++) p.stamp(P.plant('oak', 555 + i * 991, 16, 0), 320 + i * 66, 650);
mkdirSync('test-results', { recursive: true });
writeFileSync('test-results/sprites.png', png(p, 2));
const z = new P.Px(360, 260);
z.rect(0, 0, 360, 260, 0x62a64f);
P.KINDS.forEach((k, j) => [1, 2, 3, 4, 6].forEach((d, i) => z.stamp(P.plant(k, 1234 + j * 77, d, 0), i * 60 - 6 + (j % 2) * 0, j * 40 - 42)));
writeFileSync('test-results/twigs.png', png(z, 4));
