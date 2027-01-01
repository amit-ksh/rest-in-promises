/** The shared 2027 garden. It knows nothing about React. */
import { wiltOf, type View } from '@/lib/game';
import { blight, paintGround } from '@/lib/ground';
import * as P from '@/lib/pixels';
import { FONT, Walk, art, type Put, type Scene } from './walk';
import { BED_H, HEAD, MID, WIDTH, bedOf, bedTop, beds, heightOf, isSpot, landmarks, oldGraveAt, PER_BED, spotAt } from '@/lib/world';

export type Garden = { plants: View[]; reserved: number[]; alive: number; dead: number; old: string[]; me?: string; selected?: string; picking: boolean; chosen?: number; hush?: boolean; grave?: number };
export type Hooks = { plant(id: string): void; old(i: number): void; spot(n: number): void; ground(): void; touched(): void };
type Target = { kind: 'plant'; id: string; x: number; y: number } | { kind: 'old'; i: number; x: number; y: number } | { kind: 'spot'; n: number; x: number; y: number };

const LEAVES: Record<P.Kind, string[]> = { oak: ['#7cc355', '#4b9f49'], cherry: ['#fbb9d2', '#ffe3ec'], maple: ['#e56b34', '#f79a45'], pine: ['#4f9f6a', '#2f7d5b'], sunflower: ['#ffd23f', '#f7b32b'], cactus: ['#6cc685', '#a9e5a5'] };

export class Stage extends Walk<Target> {
  private g: Garden = { plants: [], reserved: [], alive: 0, dead: 0, old: [], picking: false };
  private pops = new Map<string, number>(); private taken = new Set<number>(); private bubble?: { id: string; until: number };
  constructor(canvas: HTMLCanvasElement, private hooks: Hooks) { super(canvas, WIDTH, { x: MID, y: 150 }); this.open(); }

  set(g: Garden, now: number) {
    const before = new Map(this.g.plants.map((p) => [p.id, p]));
    if (before.size) for (const p of g.plants) { const b = before.get(p.id); if (!b || b.days !== p.days || b.alive !== p.alive) this.pop(p); }
    this.g = g; this.offset = now - Date.now() / 1000;
    this.taken = new Set([...g.plants.map((p) => p.spot), ...g.reserved]);
  }
  private find(id?: string) { return id ? this.g.plants.find((p) => p.id === id) : undefined; }
  private pop(p: View) {
    const a = spotAt(p.spot); this.pops.set(p.id, performance.now());
    this.burst(a.x, a.y - 14, p.alive ? [...LEAVES[p.kind], '#fff6cf'] : ['#806049', '#5b3a2a', '#a3a0b8'], 22);
  }
  look(id: string, jump = false) { const p = this.find(id); if (p) { const a = spotAt(p.spot); this.visit(a.x, a.y, true, jump); } }
  lookAtOld(i: number) { const a = oldGraveAt(i); this.visit(a.x, a.y); }
  lookAtSpot(n: number) { const a = spotAt(n); this.visit(a.x, a.y); }
  /** Starts digging or watering, and goes on until `rest` is called. */
  work(kind: 'dig' | 'pour', spot: number) { const a = spotAt(spot); this.aim = { x: a.x, y: a.y - 14 }; this.follow = false; this.walk(a.x - 21, a.y + 3, () => { this.me.flip = false; this.me.facing = 'side'; this.job = { kind, ...a }; }, true); }
  /** For tests: where a spot is on the screen. */
  screen(spot: number) { const a = spotAt(spot), s = this.scale / this.dpr, v = this.view(); return { x: (a.x - v.x) * s, y: (a.y - 6 - v.y) * s }; }

  protected height() { return heightOf(this.count()); }
  protected least() { return heightOf(2); }
  protected touched() { this.hooks.touched(); }
  protected ground() { if (!this.g.picking) this.hooks.ground(); }
  protected who() { return this.g.me ?? 'guest'; }
  protected ghosts() { return this.g.plants.filter((p) => !p.alive).map((p) => spotAt(p.spot)); }
  private count() { return beds(this.taken); }

  protected use(t: Target) { if (t.kind === 'plant') this.hooks.plant(t.id); else if (t.kind === 'old') this.hooks.old(t.i); else this.hooks.spot(t.n); }

  private freeNear(x: number, y: number, reach: number): Target | undefined {
    let best: Target | undefined, d = reach;
    for (let b = Math.max(0, bedOf0(y) - 1); b <= Math.min(this.count() - 1, bedOf0(y) + 1); b++) for (let n = b * PER_BED; n < (b + 1) * PER_BED; n++) {
      if (!isSpot(n) || this.taken.has(n)) continue;
      const a = spotAt(n), q = Math.hypot(a.x - x, a.y - y); if (q < d) { d = q; best = { kind: 'spot', n, ...a }; }
    }
    return best;
  }
  protected hit(x: number, y: number): Target | undefined {
    if (this.g.picking) return this.freeNear(x, y + 4, 26);
    let best: Target | undefined, front = -1;
    for (const p of this.g.plants) {
      const a = spotAt(p.spot), tall = p.alive ? 16 + 46 * P.growth(p.days) : 32, wide = p.alive ? 12 + 10 * P.growth(p.days) : 14;
      if (Math.abs(x - a.x) < wide && y < a.y + 9 && y > a.y - tall && a.y > front) { front = a.y; best = { kind: 'plant', id: p.id, ...a }; }
    }
    this.g.old.forEach((_, i) => { const a = oldGraveAt(i); if (Math.abs(x - a.x) < 15 && y < a.y + 8 && y > a.y - 30 && a.y > front) { front = a.y; best = { kind: 'old', i, ...a }; } });
    return best;
  }
  protected closest(): Target | undefined {
    const { x, y } = this.me;
    if (this.g.picking) return this.freeNear(x, y, 34);
    let best: Target | undefined, d = 34;
    for (const p of this.g.plants) { const a = spotAt(p.spot), q = Math.hypot(a.x - x, a.y - y); if (q < d) { d = q; best = { kind: 'plant', id: p.id, ...a }; } }
    this.g.old.forEach((_, i) => { const a = oldGraveAt(i), q = Math.hypot(a.x - x, a.y - y); if (q < d) { d = q; best = { kind: 'old', i, ...a }; } });
    return best;
  }

  protected solid() {
    const out = [{ x: 66, y: 112, rx: 42, ry: 15 }];
    for (let b = 0; b < this.count(); b++) for (const l of landmarks(b)) out.push({ x: l.x, y: l.y - (l.kind === 'pond' ? 0 : 3), rx: l.kind === 'pond' ? 62 : 17, ry: l.kind === 'pond' ? 33 : 7 });
    return out;
  }

  protected strips() { return Array.from({ length: this.count() + 1 }, (_, i) => ({ key: `ground${i - 1}`, top: i ? bedTop(i - 1) : 0, h: i ? BED_H : HEAD, paint: () => paintGround(i - 1) })); }
  protected fill({ things, lights, put, seen, c, clock, t, now, y0, H }: Scene) {
    this.scenery(put, lights, this.count(), c, clock, y0, H);
    for (const p of this.g.plants) {
      const a = spotAt(p.spot); if (!seen(a.x, a.y)) continue;
      const k = P.hash(p.id), since = t - (this.pops.get(p.id) ?? -1e9), pop = since < 520 && !this.calm ? Math.sin((since / 520) * Math.PI) * 0.22 * (1 - since / 900) : 0;
      if (!p.alive) {
        const look = { carved: !!p.epitaph, fresh: now - p.diedAt! < 86400 };
        c.drawImage(art(`blight${k % 9}`, () => blight(k % 9)), Math.round(a.x - 28), Math.round(a.y - 14));
        things.push({ y: a.y, draw: (q) => { const s = art(`grave${k}${look.carved}${look.fresh}`, () => P.grave(k, look)), h = Math.round(P.GRAVE.h * (1 + pop)); q.drawImage(s, Math.round(a.x - P.GRAVE.x), Math.round(a.y - P.GRAVE.y * (1 + pop)), P.GRAVE.w, h); } });
        if (k % 5 === 0) things.push({ y: a.y + 0.1, draw: (q) => q.drawImage(art(`crow${Math.floor(clock / 900 + k) % 5 === 0}`, () => P.crow(Math.floor(clock / 900 + k) % 5 === 0)), Math.round(a.x - 8), Math.round(a.y - 37)) });
        continue;
      }
      const wilt = wiltOf(p, now), days = Math.min(p.days, 70);
      things.push({ y: a.y, draw: (q) => {
        const s = art(`${p.kind}${k}:${days}:${wilt}`, () => P.plant(p.kind, k, days, wilt)), h = Math.round(P.PLANT.h * (1 + pop)), left = Math.round(a.x - P.PLANT.x), top = Math.round(a.y - P.PLANT.y * (1 + pop));
        q.fillStyle = 'rgba(20,50,40,.22)'; const sh = 11 + 12 * P.growth(days); q.beginPath(); q.ellipse(Math.round(a.x + 3), a.y + 1, sh, sh * 0.36, 0, 0, 7); q.fill();
        // The top of the plant leans with the wind, one whole pixel at a time.
        const lean = p.kind === 'cactus' ? 0 : Math.round(Math.sin(clock / 900 + a.x / 60 + a.y / 90) * 0.9), cut = 50 - Math.round(20 * P.growth(days));
        if (pop || !lean) q.drawImage(s, left, top, P.PLANT.w, h); else { q.drawImage(s, 0, 0, P.PLANT.w, cut, left + lean, top, P.PLANT.w, cut); q.drawImage(s, 0, cut, P.PLANT.w, P.PLANT.h - cut, left, top + cut, P.PLANT.w, P.PLANT.h - cut); }
      } });
      const leafy = wilt >= 2 ? 0.012 : p.kind === 'cherry' && days > 4 ? 0.006 : 0;
      if (!this.calm && Math.random() < leafy && this.bits.length < 160) this.bits.push({ x: a.x + (Math.random() - 0.5) * 24 * P.growth(days) * 2, y: a.y - 10 - 36 * P.growth(days), vx: 4 + Math.random() * 6, vy: 6, c: wilt >= 2 ? '#b98a3d' : '#fbb9d2', born: t, until: t + 2600, fall: 3, size: 1 });
    }
    this.g.old.forEach((name, i) => { const a = oldGraveAt(i), k = P.hash(name); put(art(`old${k}`, () => P.grave(k, { old: true, carved: true })), a.x, a.y, P.GRAVE.x, P.GRAVE.y); });
  }
  private scenery(put: Put, lights: { x: number; y: number; r: number }[], count: number, c: CanvasRenderingContext2D, clock: number, y0: number, H: number) {
    const fence = art('fence', P.fence), lamp = art('lamp', P.lamp);
    // A wood behind the fence, so the garden feels tucked away.
    for (let i = 0; i < 24; i++) { const k = i * 977 + 5, x = i * 33 + (i % 3) * 5; if (Math.abs(x - MID) < 34) continue; put(art(`wood${i}`, () => P.plant(i % 4 === 2 ? 'pine' : 'oak', k, 34 + (i % 5) * 6, 0, false)), x, 34 + (i % 2) * 6, P.PLANT.x, P.PLANT.y); }
    for (let x = 0; x < WIDTH; x += 16) if (x + 16 < MID - 26 || x > MID + 26) put(fence, x, 50, 0, 23);
    for (const side of [-1, 1]) { put(art('pillar', P.pillar), MID + side * 32, 52, 9, 40); put(lamp, MID + side * 27, 128, 6, 34); lights.push({ x: MID + side * 27, y: 101, r: 46 }); }
    put(art('hut', P.hut), 66, 118, 42, 79); lights.push({ x: 50, y: 98, r: 26 }, { x: 88, y: 98, r: 26 });
    const board = art(`sign${this.g.alive}/${this.g.dead}`, () => P.sign([`ALIVE ${this.g.alive}`, `DEAD ${this.g.dead}`]));
    put(board, MID - 62, 100, board.width / 2, board.height - 2);
    const year = art('year', () => P.sign(['2026'])); if (this.g.old.length) put(year, MID + 62 + 270, 64, year.width / 2, year.height - 2);
    for (const [x, y, k] of [[132, 88, 3], [176, 78, 7], [222, 92, 9], [20, 170, 12], [WIDTH - 22, 172, 5]]) put(art(`bush${k}`, () => P.bush(k)), x, y, 17, 23);
    for (let b = 0; b < count; b++) {
      const top = bedTop(b); if (top > y0 + H + 90 || top + BED_H < y0 - 30) continue;
      for (const side of [-1, 1]) { const x = MID + side * 27, y = top + 196; put(lamp, x, y - 4, 6, 34); lights.push({ x, y: y - 31, r: 46 }); put(art(`edge${b}${side}`, () => P.bush(b * 7 + side + 20, b % 2 === 0)), side < 0 ? 16 : WIDTH - 16, top + 60 + (b % 2) * 50, 17, 23); }
      for (const l of landmarks(b)) {
        if (l.kind === 'well') put(art('well', P.well), l.x, l.y, 20, 38); else if (l.kind === 'bench') put(art('bench', P.bench), l.x, l.y, 14, 15); else {
          for (const [i, [dx, dy]] of [[-30, 6], [18, -12], [30, 9], [-8, 16]].entries()) c.drawImage(art(`lily${i}`, () => P.lily(i)), Math.round(l.x + dx), Math.round(l.y + dy + Math.sin(clock / 1100 + i) * 0.6));
          c.fillStyle = 'rgba(255,255,255,.55)'; for (let i = 0; i < 9; i++) { const q = (clock / 1400 + i * 0.37) % 1, w = Math.round(Math.sin(q * Math.PI) * 7); c.fillRect(Math.round(l.x - 38 + ((i * 29) % 76) - w / 2), Math.round(l.y - 16 + ((i * 13) % 34)), w, 1); }
        }
      }
    }
  }
  protected marks(c: CanvasRenderingContext2D, clock: number) {
    const ring = (a: { x: number; y: number }, colour: string, w = 15, h = 8) => { const o = Math.round(Math.sin(clock / 220) * 0.9); c.fillStyle = colour; for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const x = Math.round(a.x) + sx * (w + o), y = Math.round(a.y) + sy * (h + o); c.fillRect(sx < 0 ? x : x - 4, y, 5, 1); c.fillRect(x, sy < 0 ? y : y - 3, 1, 4); } };
    {
      // Free patches are always faintly there, and light up while somebody is choosing.
      const v = this.view(), pick = this.g.picking;
      for (let b = 0; b < this.count(); b++) { if (bedTop(b) > v.y + this.vh || bedTop(b + 1) < v.y) continue; for (let n = b * PER_BED; n < (b + 1) * PER_BED; n++) if (isSpot(n) && !this.taken.has(n)) { const a = spotAt(n); c.fillStyle = pick ? 'rgba(58,34,22,.42)' : 'rgba(92,60,34,.2)'; c.beginPath(); c.ellipse(Math.round(a.x), Math.round(a.y), 11, 5, 0, 0, 7); c.fill(); if (!pick) continue; c.fillStyle = 'rgba(255,246,207,.9)'; c.fillRect(Math.round(a.x), Math.round(a.y) - 1, 1, 3); c.fillRect(Math.round(a.x) - 1, Math.round(a.y), 3, 1); } }
    }
    if (this.g.picking) {
      const t = this.g.chosen !== undefined ? spotAt(this.g.chosen) : this.hover?.kind === 'spot' ? this.hover : this.near?.kind === 'spot' ? this.near : undefined;
      if (t) { ring(t, '#fff6cf'); c.globalAlpha = 0.75; c.drawImage(art('hope', () => P.plant('oak', 5, 1, 0)), Math.round(t.x - P.PLANT.x), Math.round(t.y - P.PLANT.y)); c.globalAlpha = 1; }
      return;
    }
    const sel = this.find(this.g.selected), t = this.hover ?? this.near;
    if (this.g.grave !== undefined) ring(oldGraveAt(this.g.grave), '#fff6cf', 17, 9); else if (sel) ring(spotAt(sel.spot), '#fff6cf', 17, 9); else if (t) ring(t, '#fff6cf');
  }
  protected labels(c: CanvasRenderingContext2D, v: { x: number; y: number }, t: number) {
    const s = this.scale, d = this.dpr, at = (x: number, y: number) => ({ x: (x - v.x) * s, y: (y - v.y) * s }), shown = new Set<string>();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const tag = (p: View) => {
      if (shown.has(p.id)) return; shown.add(p.id);
      const a = spotAt(p.spot), q = at(a.x, a.y + 15); c.font = `${19 * d}px ${FONT}`;
      const text = `${p.name}, ${p.alive ? `day ${p.days}` : 'R.I.P.'}`, w = c.measureText(text).width + 14 * d;
      c.fillStyle = p.id === this.g.me ? '#d5321d' : '#2a1d2bdd'; c.fillRect(Math.round(q.x - w / 2), Math.round(q.y - 11 * d), Math.round(w), 22 * d); c.fillStyle = '#fff8f0'; c.fillText(text, q.x, q.y + d);
    };
    const mine = this.find(this.g.me);
    if (mine && !this.g.picking) {
      tag(mine); const a = spotAt(mine.spot), top = mine.alive ? 22 + 50 * P.growth(mine.days) : 40, q = at(a.x, a.y - top + (this.calm ? 0 : Math.round(Math.sin(t / 260) * 1.5)));
      c.fillStyle = '#2a1d2b'; for (let i = 0; i < 5; i++) c.fillRect(q.x - (5 - i) * s, q.y + (i - 1) * s, (11 - i * 2) * s, s * 2); c.fillStyle = '#ffd35c'; for (let i = 0; i < 4; i++) c.fillRect(q.x - (3 - i) * s - 0, q.y + i * s, (7 - i * 2) * s, s);
    }
    if (this.g.picking) return;
    const open = this.g.grave !== undefined ? { kind: 'old' as const, i: this.g.grave, ...oldGraveAt(this.g.grave) } : undefined, close = open || this.g.selected ? undefined : this.near;
    for (const h of [this.hover, open, close]) if (h?.kind === 'plant') { const p = this.find(h.id); if (p) tag(p); } else if (h?.kind === 'old' && h === (this.hover ?? open ?? close)) { const q = at(h.x, h.y + 13); c.font = `${19 * d}px ${FONT}`; const w = c.measureText(this.g.old[h.i]).width + 14 * d; c.fillStyle = '#2a1d2bdd'; c.fillRect(Math.round(q.x - w / 2), Math.round(q.y - 11 * d), Math.round(w), 22 * d); c.fillStyle = '#fff8f0'; c.fillText(this.g.old[h.i], q.x, q.y + d); }
    const sel = this.find(this.g.selected); if (sel) tag(sel);

    if (this.g.hush) return;
    // Now and then, a plant in view says what its owner has been up to.
    if (!this.bubble || this.bubble.until < t) {
      const inView = (p: View) => { const q = at(spotAt(p.spot).x, spotAt(p.spot).y), b = this.canvas.height - this.inset.bottom * d, r = this.canvas.width - this.inset.right * d; return q.x > 110 * d && q.x < r - 110 * d && q.y > 190 * d && q.y < b - 60 * d; };
      const all = this.g.plants.filter((p) => p.alive && p.note && p.id !== this.bubble?.id && inView(p));
      this.bubble = all.length ? { id: all[Math.floor(Math.random() * all.length)].id, until: t + 5200 } : undefined;
    }
    const p = this.find(this.bubble?.id);
    if (p?.note && p.alive) {
      const a = spotAt(p.spot), q = at(a.x, a.y - 22 - 52 * P.growth(p.days)), pad = 9 * d; c.font = `${19 * d}px ${FONT}`;
      const lines: string[] = []; for (const w of p.note.text.split(' ')) { const next = lines.length ? `${lines.at(-1)} ${w}` : w; if (lines.length && c.measureText(next).width <= 180 * d) lines[lines.length - 1] = next; else lines.push(w); }
      const w = Math.min(220 * d, Math.max(...lines.map((l) => c.measureText(l).width)) + pad * 2), h = lines.length * 18 * d + pad * 1.4, x = Math.round(q.x - w / 2), y = Math.round(q.y - h - 4 * s);
      c.fillStyle = '#2a1d2b'; c.fillRect(x - s, y, w + 2 * s, h); c.fillRect(x, y - s, w, h + 2 * s); c.fillRect(Math.round(q.x) - 2 * s, y + h, 5 * s, 2 * s); c.fillRect(Math.round(q.x) - s, y + h, 3 * s, 3 * s);
      c.fillStyle = '#fff8f0'; c.fillRect(x, y, w, h); c.fillRect(Math.round(q.x) - s, y + h - 1, 3 * s, s + 1); c.fillRect(Math.round(q.x), y + h + s - 1, s, s + 1);
      c.fillStyle = '#2a1d2b'; lines.forEach((l, i) => c.fillText(l, x + w / 2, y + pad * 0.7 + (i + 0.55) * 18 * d, w - pad));
    }
  }
}
const bedOf0 = (y: number) => Math.max(0, Math.floor((y - HEAD) / BED_H));
