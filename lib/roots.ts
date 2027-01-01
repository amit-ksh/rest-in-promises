/** What is under a project: one root going down through time, with a side root for every day somebody worked. */
import { GRAVE, PLANT, Px, star, blobs, dice, grain, grave, hash, KINDS, mix, plant, type Kind } from './pixels';
import { dayOf, sizeOf, type Roots } from './year';

/** In art pixels. The page draws them twice as large and puts the words of each mark next to its knot. */
export const SOIL = { w: 196, sky: 100, row: 42, foot: 30, text: 76 } as const;
const X = 36;
export const kindOf = (name: string): Kind => KINDS[(hash(name) >>> 3) % KINDS.length];
/** The plant or the old stone that stands for a project, above the ground. */
export const standing = (name: string, commits: number, quiet: boolean) => (quiet ? { sheet: grave(hash(name), { old: true, carved: true }), ...at(GRAVE) } : { sheet: plant(kindOf(name), hash(name), sizeOf(commits), 0, false), ...at(PLANT) });
const at = (o: { x: number; y: number }) => ({ x: o.x, y: o.y });

const LIVE = [0x6b4226, 0xb98250, 0xe6bd85, 0xfbe3b4], DEAD = [0x2d2320, 0x5c4a40, 0x7d6859, 0x978271];
const SKULL = ['..wwwww..', '.wwwwwww.', '.wkkwkkw.', '.wkkwkkw.', '.wwwkwww.', '..wwwww..', '..wkwkw..'];

export function drawRoots(p: { name: string; commits: number; quiet: boolean; done?: boolean }, roots: Roots | null): Px {
  const marks = roots?.marks ?? [], { w, sky, row, foot } = SOIL, h = sky + Math.max(1, marks.length) * row + foot, out = new Px(w, h), seed = hash(p.name), roll = dice(seed), k = seed & 255;
  for (let y = 0; y < sky; y++) for (let x = 0; x < w; x++) out.set(x, y, p.quiet ? (y < 44 ? 0xc3c9cf : y < 74 ? 0xd1d3cd : 0xdcdac4) : y < 44 ? 0xbfe6ea : y < 74 ? 0xd3eed6 : 0xe3f3c4);
  for (let y = sky - 7; y < h; y++) for (let x = 0; x < w; x++) {
    const d = y - sky - Math.round((blobs(x, 0, 9, k) - 0.5) * 3);
    if (d < -5) continue;
    if (d < 0) { const c = p.quiet ? [0x8a8a55, 0x75784a, 0x5f6340] : [0x79bd5c, 0x5ba14c, 0x3f7a44]; out.set(x, y, c[d < -3 ? (grain(x, y, k) > 0.5 ? 0 : 1) : d < -1 ? 1 : 2]); continue; }
    const deep = Math.min(1, d / 260), n = blobs(x, y, 9, k) * 0.6 + blobs(x, y, 3, k + 1) * 0.4;
    let c = mix(n > 0.64 ? 0x5f3d2b : n > 0.36 ? 0x54352a : 0x482d26, 0x2b1d20, deep);
    if (d < 3) c = mix(c, 0x2a1d1b, 0.4); else if (grain(x, y, 5) > 0.992) c = mix(c, 0xb9997a, 0.5);
    out.set(x, y, c);
  }
  // Stones, kept out from under the words.
  for (let i = 0; i < marks.length * 2; i++) { const x = roll() > 0.3 ? 4 + roll() * 10 : 58 + roll() * 12, y = sky + 14 + roll() * (h - sky - 24), r = 2 + roll() * 2.4; out.oval(x, y, r + 1, r * 0.7 + 1, 0x241817).oval(x, y, r, r * 0.7, (dx, dy) => (dx + dy < -0.5 ? 0x9a8c86 : dx + dy < 0.4 ? 0x776a68 : 0x574c4f)); }

  const r = p.quiet ? DEAD : LIVE, knots = marks.map((_, i) => ({ x: X + (i % 2 ? 1 : -1) * (3 + roll() * 6), y: sky + 20 + i * row }));
  // The same wandering line for the root and for whatever grows from it.
  const line = (y: number) => { const i = knots.findIndex((q) => y <= q.y), a = i > 0 ? knots[i - 1] : i < 0 ? knots[knots.length - 1] : { x: X, y: sky - 2 }, b = i < 0 ? { x: a.x - 3, y: h } : knots[i], t = (y - a.y) / Math.max(1, b.y - a.y), s = t * t * (3 - 2 * t); return a.x + (b.x - a.x) * s + Math.sin(y * 0.33 + seed) * 1.1; };
  if (marks.length) {
    const days = roots!.days, most = Math.max(...days.map((d) => d[1]));
    marks.forEach((m, i) => {
      const end = dayOf(m.at), start = i ? dayOf(marks[i - 1].at) : -1, own = days.filter(([d]) => d > start && d <= end), y0 = i ? knots[i - 1].y : sky + 2;
      // Every active day grows at least one side root. Busy days grow more, and longer ones.
      const sides = own.flatMap(([, n], j) => Array.from({ length: Math.min(5, 1 + Math.floor(n / 7)) }, (_, q) => ({ n: n / (1 + q * 0.5), at: (j + 1) / own.length, up: q })));
      sides.forEach(({ n, at, up }, j) => {
        const side = (i + j) % 2 ? 1 : -1, long = 8 + 22 * Math.sqrt(n / most), from = Math.max(y0 + 1, y0 + (knots[i].y - y0) * at - up * 4.5);
        let x = line(from), y = from, dy = 0.15 + roll() * 0.4;
        for (let s = 0; s < long; s++) { x += side * (0.95 - s * 0.012); y += dy; dy += 0.018 + (roll() - 0.5) * 0.16; if (x < 3 || x > SOIL.text - 6) break; out.set(x, y + 1, r[0]); out.set(x, y, r[s < long * 0.35 ? 2 : 1]); if (s < long * 0.3) out.set(x, y - 1, r[2]); if (s % 6 === 4) for (let q = 1; q < 4; q++) out.set(x + side * q * 0.5, y + q + 1, r[1]); }
        if (!p.quiet) out.set(x, y, r[3]);
      });
    });
    const last = knots[knots.length - 1].y, bottom = p.quiet ? last : last + 17;
    for (let y = sky - 3; y <= bottom; y++) {
      const t = (y - sky) / (bottom - sky), wide = Math.max(1, Math.round(6 * (1 - t * 0.78))), x = line(y), i = knots.findIndex((q) => y <= q.y);
      // A long silence shows as a thin, broken stretch.
      if (i > 0 && marks[i].gap && y > knots[i - 1].y + 8 && y < knots[i].y - 6) { if (y % 4 < 2) out.set(x, y, r[1]); continue; }
      out.set(x - wide / 2 - 1, y, r[0]); out.set(x + wide / 2 + 1, y, r[0]);
      for (let q = 0; q <= wide; q++) out.set(x - wide / 2 + q, y, r[q < wide * 0.3 ? 3 : q < wide * 0.7 ? 2 : 1]);
    }
    if (!p.quiet) { const x = line(bottom); out.set(x, bottom + 1, 0xd9f2a0).set(x, bottom + 2, 0xa9dc6a); }
  }
  knots.forEach((q, i) => {
    const big = marks[i].is === 'busiest' ? 5 : 4, c = p.quiet ? [0x8f8a80, 0xcfc8b8, 0xf1ecdd] : marks[i].is === 'busiest' ? [0xc9742a, 0xffd35c, 0xfff6cf] : [0x3f8a3d, 0x86c957, 0xdaf3a8];
    out.oval(q.x, q.y, big + 1, big + 1, 0x1d1315).oval(q.x, q.y, big, big, (dx, dy) => (dx + dy < -0.5 ? c[2] : dx + dy < 0.5 ? c[1] : c[0]));
    // A thread to the words.
    for (let x = Math.round(q.x) + big + 3; x < SOIL.text - 2; x += 3) out.set(x, q.y, p.quiet ? 0x7d6859 : 0xb98250);
  });
  if (p.quiet && marks.length) { const q = knots[knots.length - 1]; SKULL.forEach((s, j) => [...s].forEach((ch, i) => { if (ch !== '.') out.set(Math.round(q.x) - 4 + i, q.y + 11 + j, ch === 'w' ? (i > 6 ? 0xbdb6a6 : 0xe9e4d4) : 0x1d1315); })); }
  const s = standing(p.name, p.commits, p.quiet);
  out.stamp(s.sheet, X - s.x, sky - 2 - s.y);
  return p.done ? out.stamp(star(), X + 15, sky - 15) : out;
}
