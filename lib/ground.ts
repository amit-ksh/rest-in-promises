/** Paints the ground, one bed at a time: grass, paths, ponds and small flowers. */
import { Px, blobs, grain, mix } from './pixels';
import { BED_H, CELL, HEAD, MID, ROWS, WIDTH, bedTop, landmarks } from './world';

const GRASS = [0x4f9349, 0x5ba14c, 0x68ae52, 0x79bd5c], PATH = [0xb98a5a, 0xcda06c, 0xdcb57f, 0xeaca98], WATER = [0x2f6f9f, 0x3c8ab5, 0x55a9cb, 0x86cfe0];

/** How deep inside a path this point is. Above 0 is path. */
function path(x: number, y: number): number {
  const rough = (blobs(x, y, 7, 11) - 0.5) * 9, main = 17 - Math.abs(x - MID);
  let d = main;
  if (y > HEAD - 34) { const t = (y - HEAD) % BED_H, c = y < HEAD ? HEAD - 14 : bedTop(Math.floor((y - HEAD) / BED_H)) + ROWS * CELL.h + 22; if (y < HEAD || t > ROWS * CELL.h - 10) d = Math.max(d, (x > 26 && x < WIDTH - 26 ? 11 : 11 - Math.max(26 - x, x - WIDTH + 26)) - Math.abs(y - c)); }
  if (y > 118 && y < 150 && x > 88 && x < MID) d = Math.max(d, 8 - Math.abs(y - 136 - Math.sin(x / 26) * 4));
  return d + rough;
}
/** bed -1 is the strip by the gate. */
export function paintGround(bed: number): Px {
  const y0 = bed < 0 ? 0 : bedTop(bed), h = bed < 0 ? HEAD : BED_H, p = new Px(WIDTH, h), pond = bed < 0 ? undefined : landmarks(bed).find((l) => l.kind === 'pond');
  for (let j = 0; j < h; j++) for (let x = 0; x < WIDTH; x++) {
    const y = y0 + j, n = blobs(x, y, 13, 1) * 0.7 + blobs(x, y, 5, 2) * 0.3;
    let c = GRASS[n > 0.66 ? 3 : n > 0.5 ? 2 : n > 0.3 ? 1 : 0];
    if (grain(x, y, 3) > 0.965) c = mix(c, 0xd8ef8a, 0.35);
    const d = path(x, y);
    if (d > 0) { const t = blobs(x, y, 6, 5); c = d < 1.6 ? 0x3f7a44 : d < 3.4 ? PATH[0] : t > 0.68 ? PATH[3] : t > 0.36 ? PATH[2] : PATH[1]; if (d > 5 && grain(Math.floor(x / 2), Math.floor(y / 2), 6) > 0.975) c = (x + y) % 2 ? 0xa37a50 : 0xf3dcb3; }
    if (pond) {
      const r = Math.hypot((x - pond.x) / 62, (y - pond.y) / 33) + (blobs(x, y, 15, 8) - 0.5) * 0.3;
      if (r < 1) c = r > 0.93 ? 0x3b6b45 : r > 0.86 ? 0xcaa36e : r > 0.81 ? 0xe9dcae : WATER[r > 0.75 ? 3 : r > 0.55 ? 2 : blobs(x, y * 2, 12, 9) > 0.6 ? 0 : 1];
    }
    p.set(x, j, c);
  }
  // Tufts and flowers, kept off paths and water.
  for (let j = 4; j < h - 4; j += 5) for (let i = 4; i < WIDTH - 4; i += 5) {
    const r = grain(i, y0 + j, 20), x = i + Math.floor(grain(i, y0 + j, 21) * 4), y = j + Math.floor(grain(i, y0 + j, 22) * 4);
    if (r < 0.84 || path(x, y0 + y) > -4 || (pond && Math.hypot((x - pond.x) / 72, (y0 + y - pond.y) / 42) < 1)) continue;
    if (r < 0.95) { const c = r > 0.9 ? 0x3d7f43 : 0x97d568; p.set(x, y, c); p.set(x + 2, y, c); p.set(x + 1, y + 1, c); p.set(x, y - 1, c); p.set(x + 3, y - 1, c); } else {
      const c = [0xffffff, 0xffd35c, 0xff9fc0, 0xb9a5ff][Math.floor(r * 1000) % 4];
      p.set(x, y + 2, 0x3d7f43); p.set(x - 1, y, c); p.set(x + 1, y, c); p.set(x, y - 1, c); p.set(x, y + 1, c); p.set(x, y, c === 0xffd35c ? 0xc9742a : 0xffe27a);
    }
  }
  return p;
}
/** Dull, dry ground under a grave. */
export function blight(seed: number): Px {
  const p = new Px(56, 34);
  for (let y = 0; y < 34; y++) for (let x = 0; x < 56; x++) { const r = Math.hypot((x - 28) / 28, (y - 17) / 17) + (blobs(x, y, 6, seed & 255) - 0.5) * 0.5; if (r < 0.62 || (r < 0.95 && (x + y) % 2 === 0)) p.set(x, y, grain(x, y, 4) > 0.82 ? 0x8a8a55 : blobs(x, y, 5, 7) > 0.5 ? 0x5f7347 : 0x546a45); }
  return p;
}
