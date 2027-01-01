/**
 * The map. Spots are saved on Solana by number, so this layout must never change once people have
 * planted. The garden has beds of 4 rows, and a new bed opens to the south whenever the last is used.
 */
export const COLS = 14, ROWS = 4, PER_BED = COLS * ROWS;
export const CELL = { w: 44, h: 40 } as const;
const EDGE = 44, AISLE = 52, CROSS = 40;
/** The gate, the hut and the 2026 graves sit above the first bed. */
export const HEAD = 212;
export const BED_H = ROWS * CELL.h + CROSS;
export const WIDTH = EDGE * 2 + COLS * CELL.w + AISLE;
export const MID = WIDTH / 2;
/** Beside the main path, just inside the gate. */
export const ENTRY = 6;

export type Landmark = { kind: 'pond' | 'well' | 'bench'; x: number; y: number };
/** Column and row, within a bed, that hold something other than a plant. */
const TAKEN: [number, number][][] = [
  [[10, 1], [11, 1], [12, 1], [10, 2], [11, 2], [12, 2]],
  [[2, 1], [3, 1]],
  [[9, 2], [10, 2]],
];
export const bedOf = (spot: number) => Math.floor(spot / PER_BED);
export const bedTop = (bed: number) => HEAD + bed * BED_H;
const cellAt = (bed: number, col: number, row: number) => ({
  x: EDGE + col * CELL.w + CELL.w / 2 + (col >= COLS / 2 ? AISLE : 0) + (row % 2 ? 7 : -7),
  y: bedTop(bed) + row * CELL.h + 32,
});
export const spotAt = (spot: number) => cellAt(bedOf(spot), spot % COLS, Math.floor((spot % PER_BED) / COLS));
export function isSpot(spot: unknown): spot is number {
  if (!Number.isInteger(spot) || (spot as number) < 0) return false;
  const s = spot as number, col = s % COLS, row = Math.floor((s % PER_BED) / COLS);
  return !TAKEN[bedOf(s) % 3].some(([c, r]) => c === col && r === row);
}
export function landmarks(bed: number): Landmark[] {
  if (bed % 3 === 0) { const a = cellAt(bed, 11, 1); return [{ kind: 'pond', x: a.x - 7, y: a.y + 10 }]; }
  if (bed % 3 === 1) { const a = cellAt(bed, 2, 1), b = cellAt(bed, 3, 1); return [{ kind: 'well', x: a.x, y: a.y + 4 }, { kind: 'bench', x: b.x, y: b.y + 2 }]; }
  const a = cellAt(bed, 9, 2), b = cellAt(bed, 10, 2);
  return [{ kind: 'bench', x: (a.x + b.x) / 2, y: a.y + 2 }];
}
/** There is always one empty bed after the last one in use. */
export const beds = (taken: Iterable<number>) => { let top = 0; for (const s of taken) top = Math.max(top, bedOf(s)); return top + 2; };
export const heightOf = (count: number) => HEAD + count * BED_H + 30;

/** The spot asked for, or the closest free one. */
export function freeSpot(taken: ReadonlySet<number>, want: number = ENTRY): number {
  const end = beds(taken) * PER_BED;
  if (!isSpot(want) || want >= end) want = ENTRY;
  if (!taken.has(want)) return want;
  const from = spotAt(want);
  let best = -1, near = Infinity;
  for (let s = 0; s < end; s++) {
    if (taken.has(s) || !isSpot(s)) continue;
    const a = spotAt(s), d = (a.x - from.x) ** 2 + (a.y - from.y) ** 2;
    if (d < near) { near = d; best = s; }
  }
  return best;
}
/** Where the old 2026 graves stand, to the right of the gate. */
export const oldGraveAt = (i: number) => ({ x: MID + 62 + (i % 7) * 40 + (i >= 7 ? 20 : 0), y: 102 + Math.floor(i / 7) * 50 });
