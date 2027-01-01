/** The map of a year: one path from January down to December, and everything you started on either side. */
import { Px, blobs, grain, hash, mix } from './pixels';
import { MID, WIDTH } from './world';
import { monthOf, type Project } from './year';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const TOP = 132, FOOT = 150, EMPTY = 66, ROW = 62, SIDE = 4;
export type Yard = { height: number; months: { top: number; h: number; count: number; life: number }[]; spots: { x: number; y: number }[]; gate: { x: number; y: number }; foot: number };

export function yardOf(projects: Pick<Project, 'name' | 'first'>[], active: number[]): Yard {
  const inMonth = Array.from({ length: 12 }, () => [] as number[]), most = Math.max(1, ...active);
  projects.forEach((p, i) => inMonth[monthOf(p)].push(i));
  const spots: Yard['spots'] = []; let top = TOP;
  const months = inMonth.map((list, m) => {
    const rows = Math.ceil(list.length / (SIDE * 2)), at = top, h = rows ? 34 + rows * ROW : EMPTY;
    // Closest to the path first, left and right in turn.
    list.forEach((i, n) => { const row = Math.floor(n / (SIDE * 2)), k = n % (SIDE * 2), out = Math.floor(k / 2), s = hash(projects[i].name); spots[i] = { x: MID + (k % 2 ? 1 : -1) * (84 + out * 76 + (s % 9) - 4), y: at + 58 + row * ROW + ((s >>> 4) % 9) - 4 + (out % 2) * 6 }; });
    top += h;
    return { top: at, h, count: list.length, life: Math.sqrt(active[m] / most) };
  });
  return { height: top + FOOT, months, spots, gate: { x: MID, y: top + 84 }, foot: top };
}
export const monthAt = (y: Yard, at: number) => Math.max(0, y.months.findLastIndex((m) => at >= m.top));

const GRASS = [0x4f9349, 0x5ba14c, 0x68ae52, 0x79bd5c], DRY = [0x8d7643, 0x9f874d, 0xae975a, 0xbda76a], PATH = [0xb98a5a, 0xcda06c, 0xdcb57f, 0xeaca98];
/** How green the ground is here, from 0 to 1, easing from one month into the next. */
function life(yard: Yard, y: number) {
  const ms = yard.months, mid = (i: number) => ms[i].top + ms[i].h / 2;
  if (y <= mid(0)) return ms[0].life; if (y >= mid(11)) return ms[11].life;
  const i = ms.findIndex((_, n) => y < mid(n + 1)), t = (y - mid(i)) / (mid(i + 1) - mid(i));
  return ms[i].life * (1 - t) + ms[i + 1].life * t;
}
export function paintYard(yard: Yard, y0: number, h: number): Px {
  const p = new Px(WIDTH, h), path = (x: number, y: number) => 17 - Math.abs(x - MID) + (blobs(x, y, 7, 11) - 0.5) * 9;
  for (let j = 0; j < h; j++) {
    const y = y0 + j, l = life(yard, y);
    for (let x = 0; x < WIDTH; x++) {
      const n = blobs(x, y, 13, 1) * 0.7 + blobs(x, y, 5, 2) * 0.3, k = n > 0.66 ? 3 : n > 0.5 ? 2 : n > 0.3 ? 1 : 0;
      // Green comes back in patches, not as an even fade.
      const green = Math.min(1, Math.max(0, (l * 1.5 - blobs(x, y, 34, 31) * 0.75) * 2.2)), step = Math.round(green * 4) / 4;
      let c = mix(DRY[k], GRASS[k], step);
      if (grain(x, y, 3) > 0.965) c = mix(c, step > 0.5 ? 0xd8ef8a : 0xe6d29a, 0.35);
      const d = path(x, y);
      if (d > 0) { const t = blobs(x, y, 6, 5); c = d < 1.6 ? mix(0x6e5a36, 0x3f7a44, step) : d < 3.4 ? PATH[0] : t > 0.68 ? PATH[3] : t > 0.36 ? PATH[2] : PATH[1]; if (d > 5 && grain(Math.floor(x / 2), Math.floor(y / 2), 6) > 0.975) c = (x + y) % 2 ? 0xa37a50 : 0xf3dcb3; }
      p.set(x, j, c);
    }
  }
  // Flowers where the year was busy, pebbles and dry tufts where it was not.
  for (let j = 4; j < h - 4; j += 5) for (let i = 4; i < WIDTH - 4; i += 5) {
    const r = grain(i, y0 + j, 20), x = i + Math.floor(grain(i, y0 + j, 21) * 4), y = j + Math.floor(grain(i, y0 + j, 22) * 4), l = life(yard, y0 + y);
    if (path(x, y0 + y) > -4) continue;
    if (r > 1 - l * 0.06) { const c = [0xffffff, 0xffd35c, 0xff9fc0, 0xb9a5ff][Math.floor(r * 1000) % 4]; p.set(x, y + 2, 0x3d7f43); p.set(x - 1, y, c); p.set(x + 1, y, c); p.set(x, y - 1, c); p.set(x, y + 1, c); p.set(x, y, c === 0xffd35c ? 0xc9742a : 0xffe27a); }
    else if (r < 0.1) { const c = l > 0.35 ? (r > 0.05 ? 0x3d7f43 : 0x97d568) : r > 0.05 ? 0x7a6336 : 0xd0ba7c; p.set(x, y, c); p.set(x + 2, y, c); p.set(x + 1, y + 1, c); p.set(x, y - 1, c); p.set(x + 3, y - 1, c); }
    else if (r < 0.1 + (1 - l) * 0.012) { p.oval(x, y, 3, 2, 0x857a7c).oval(x - 0.5, y - 0.6, 2, 1.1, 0xb9b0aa); }
  }
  return p;
}
