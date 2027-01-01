/** Prepares the slow parts of the share cards once, so the server only has to copy pixels: npm run cardart */
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import * as P from '../lib/pixels.ts';

// A corner of the garden, 300 by 158 pixels, in four versions. The server adds the star of the card.
function corner(seed) {
  const s = new P.Px(300, 158);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const n = P.blobs(x, y, 13, 1) * 0.7 + P.blobs(x, y, 5, 2) * 0.3; s.set(x, y, [0x4f9349, 0x5ba14c, 0x68ae52, 0x79bd5c][n > 0.66 ? 3 : n > 0.5 ? 2 : n > 0.3 ? 1 : 0]); }
  for (let i = 0; i < 9; i++) s.stamp(P.plant(P.KINDS[(seed + i) % 4], seed + i * 77, 30 + (i % 3) * 9, 0, false), i * 36 - 30, (i % 2) * 5 - 40);
  for (let x = 0; x < 300; x += 16) s.stamp(P.fence(), x, 28);
  for (const [i, x] of [22, 64, 108, 152, 282].entries()) { if (i % 3 === 1) s.stamp(P.grave(seed + i * 31, { old: true, carved: true }), x - 20, 122 - (i % 2) * 8); else s.stamp(P.plant(P.KINDS[(seed + i * 2) % 6], seed + i, 1 + ((seed + i * 3) % 6), 0), x - 36, 78 - (i % 2) * 6); }
  return s;
}
const corners = [7, 1201, 4422, 9103].map(corner), palette = [...new Set(corners.flatMap((s) => [...s.px].map((c) => c & 0xffffff)))];
const backs = corners.map((s) => deflateRawSync(Uint8Array.from(s.px, (c) => palette.indexOf(c & 0xffffff)), { level: 9 }).toString('base64'));

/** The characters a font really has, from its own table (cmap format 4). */
function letters(f) {
  const u16 = (i) => f.readUInt16BE(i), u32 = (i) => f.readUInt32BE(i), out = new Set();
  let cmap = 0; for (let i = 0; i < u16(4); i++) if (f.toString('latin1', 12 + i * 16, 16 + i * 16) === 'cmap') cmap = u32(20 + i * 16);
  for (let i = 0; i < u16(cmap + 2); i++) {
    const t = cmap + u32(cmap + 8 + i * 8); if (u16(t) !== 4) continue;
    const n = u16(t + 6) / 2;
    for (let k = 0; k < n; k++) for (let c = u16(t + 16 + n * 2 + k * 2); c <= u16(t + 14 + k * 2) && c < 0xffff; c++) {
      const delta = u16(t + 16 + n * 4 + k * 2), at = t + 16 + n * 6 + k * 2, off = u16(at), g = off ? u16(at + off + (c - u16(t + 16 + n * 2 + k * 2)) * 2) : c;
      if (g && (g + delta) & 0xffff) out.add(String.fromCharCode(c));
    }
  }
  return [...out];
}

// Jersey 20 is drawn on a grid of 34 squares to the em, so at 34px every square is exactly one pixel.
const font = readFileSync('assets/jersey-20.ttf');
const browser = await chromium.launch({ executablePath: process.env.CHROME || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome') });
const page = await browser.newPage();
const glyphs = await page.evaluate(async ([font, all]) => {
  const face = new FontFace('J', `url(data:font/ttf;base64,${font})`); document.fonts.add(await face.load());
  const c = Object.assign(document.createElement('canvas'), { width: 80, height: 48 }).getContext('2d', { willReadFrequently: true }), out = {};
  for (const ch of all) {
    c.font = '34px J'; c.clearRect(0, 0, 80, 48); c.fillText(ch, 4, 32); const a = c.measureText(ch).width;
    const d = c.getImageData(0, 0, 80, 48).data, rows = [];
    for (let y = 0; y < 40; y++) { let n = 0; for (let x = 0; x < 32; x++) if (d[(y * 80 + x) * 4 + 3] > 127) n += 2 ** x; rows.push(n); }
    const top = rows.findIndex(Boolean); let end = rows.length; while (end > 0 && !rows[end - 1]) end--;
    out[ch] = [Math.round(a), Math.max(0, top), ...(top < 0 ? [] : rows.slice(top, end))];
  }
  return out;
}, [font.toString('base64'), letters(font)]);
await browser.close();
writeFileSync('assets/card.json', JSON.stringify({ palette, backs, glyphs }));
console.log(`${backs.length} corners in ${palette.length} colours, ${Object.keys(glyphs).length} letters, ${Math.round(JSON.stringify({ palette, backs, glyphs }).length / 1024)} KB`);
