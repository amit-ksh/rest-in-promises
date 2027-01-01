/**
 * Draws a share card by copying pixels. An image library took 400 ms or more for each card, and
 * Cloudflare's free plan stops a request long before that. This takes a few milliseconds.
 */
import { inflateRawSync } from 'node:zlib';
import art from '@/assets/card.json';
import { indexed } from './png';
import type { Sheet } from './pixels';

const W = 1200, H = 630, INK = 0x2a1d2b, CREAM = 0xfff8ea;
const glyphs: Record<string, number[]> = { ...(art.glyphs as Record<string, number[]>) };
glyphs['\u00a0'] = glyphs[' ']; // Keeps two words on one line.
const backs: Uint8Array[] = [];
const LINE = 27, LEFT = 4, BASE = 32;

/** The text with emoji taken out, or the other words if the font cannot spell it. A wrong name is worse than none. */
export function safe(s: string | undefined, instead: string): string {
  const t = (s ?? '').normalize('NFC').replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f]/gu, '').replace(/\s+/g, ' ').trim();
  return t && [...t].every((c) => glyphs[c]) ? t : instead;
}
const width = (s: string) => [...s].reduce((n, c) => n + (glyphs[c]?.[0] ?? 0), 0);

export function wrap(s: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of s.split(' ')) {
    while (width(word) > max) { // One very long word is cut.
      let n = [...word].length; while (width([...word].slice(0, n).join('')) > max) n--;
      if (line) { lines.push(line); line = ''; }
      lines.push([...word].slice(0, n).join('')); word = [...word].slice(n).join('');
    }
    if (!line) line = word; else if (width(`${line} ${word}`) <= max) line += ` ${word}`; else { lines.push(line); line = word; }
  }
  return line ? [...lines, line] : lines;
}

export type Star = { sheet: Sheet; size: number; under?: Sheet };
export function card(title: string, line: string, foot: string, star: Star, seed = 0): Buffer {
  const px = new Uint8Array(W * H), colours = [...art.palette], known = new Map(colours.map((c, i) => [c, i]));
  const colour = (c: number) => { c &= 0xffffff; let i = known.get(c); if (i === undefined) { i = colours.length; colours.push(c); known.set(c, i); } return i; };
  const rect = (x: number, y: number, w: number, h: number, c: number) => { for (let j = Math.max(0, y); j < Math.min(H, y + h); j++) px.fill(c, j * W + Math.max(0, x), j * W + Math.min(W, x + w)); };
  const stamp = (s: Sheet, x: number, y: number, k: number) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const c = s.px[j * s.w + i]; if (c) rect(x + i * k, y + j * k, k, k, colour(c)); } };
  const text = (s: string, x: number, y: number, k: number, c: number) => {
    for (const ch of s) {
      const [wide, top, ...rows] = glyphs[ch] ?? [0, 0];
      // y is the top of the line. Capital letters start 7 squares below the font's highest point.
      rows.forEach((bits, j) => { for (let i = 0; i < 32; i++) if (bits & (1 << i)) { let n = 1; while (i + n < 32 && bits & (1 << (i + n))) n++; rect(x + (i - LEFT) * k, y + (top + j - (BASE - 20)) * k, n * k, k, c); i += n; } });
      x += wide * k;
    }
  };

  const back = (backs[seed % art.backs.length] ??= new Uint8Array(inflateRawSync(Buffer.from(art.backs[seed % art.backs.length], 'base64'))));
  for (let y = 0; y < H; y++) {
    if (y % 4) { px.copyWithin(y * W, (y - 1) * W, y * W); continue; }
    for (let x = 0; x < 300; x++) px.fill(back[(y >> 2) * 300 + x], y * W + x * 4, y * W + x * 4 + 4);
  }
  if (star.under) stamp(star.under, 784, 496, 4);
  stamp(star.sheet, Math.round(950 - (star.sheet.w * star.size) / 2), 590 - star.sheet.h * star.size, star.size);

  // The largest letters that fit the paper.
  const ink = colour(INK), cream = colour(CREAM), inner = 560, most = 404;
  const sizes: [number, number][] = [[4, 2], [3, 2], [4, 1], [3, 1], [2, 1]];
  const plan = sizes.map(([a, b]) => { const big = wrap(title, inner / a), small = wrap(line, inner / b); return { a, b, big, small, tall: big.length * LINE * a + 22 + small.length * LINE * b }; });
  const p = plan.find((q) => q.tall <= most && (q.a < 4 || q.big.length <= 2)) ?? plan[plan.length - 1], tall = Math.min(most, p.tall), high = Math.max(330, tall + 60), top = Math.round(28 + (470 - high) / 2);
  rect(48, top, 640, high, ink); rect(56, top + 8, 624, high - 16, cream);
  let y = top + Math.round((high - tall) / 2) + 3 * p.a;
  for (const l of p.big) { text(l, 88, y, p.a, ink); y += LINE * p.a; }
  y += 22;
  for (const l of p.small) { text(l, 88, y, p.b, ink); y += LINE * p.b; }
  rect(48, 514, width(foot) * 2 + 44, 64, ink); text(foot, 70, 527, 2, cream);
  return indexed(W, H, px, colours);
}
