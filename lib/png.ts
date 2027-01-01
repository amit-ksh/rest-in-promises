/** A tiny PNG writer, for share cards. Scales up in whole pixels so the edges stay sharp. */
import { crc32, deflateSync } from 'node:zlib';
import { toRGBA, type Sheet } from './pixels.ts';

function chunk(type: string, data: Uint8Array): Buffer {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}
export function png(s: Sheet, scale = 1): Buffer {
  const rgba = toRGBA(s), w = s.w * scale, h = s.h * scale, raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = (Math.floor(y / scale) * s.w + Math.floor(x / scale)) * 4;
    raw.set(rgba.subarray(from, from + 4), y * (w * 4 + 1) + 1 + x * 4);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/** A PNG with a colour table, one byte for each pixel. Rows that repeat cost almost nothing. */
export function indexed(w: number, h: number, px: Uint8Array, colours: number[]): Buffer {
  if (colours.length > 256) throw new Error('Too many colours for one picture.');
  const raw = Buffer.alloc((w + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = px.subarray(y * w, (y + 1) * w);
    // Filter 2 means "the same as the row above, plus these differences", and here there are none.
    if (y && Buffer.compare(row, px.subarray((y - 1) * w, y * w)) === 0) raw[y * (w + 1)] = 2; else raw.set(row, y * (w + 1) + 1);
  }
  const head = Buffer.alloc(13), table = Buffer.from(colours.flatMap((c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255]));
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 3, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', table), chunk('IDAT', deflateSync(raw, { level: 3 })), chunk('IEND', Buffer.alloc(0))]);
}
