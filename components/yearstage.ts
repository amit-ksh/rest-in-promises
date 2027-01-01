/** One person's 2026: a path from January to December, with everything they started on either side. */
import { blight } from '@/lib/ground';
import * as P from '@/lib/pixels';
import { kindOf } from '@/lib/roots';
import { MID, WIDTH } from '@/lib/world';
import { MONTHS, monthAt, paintYard, yardOf, type Yard } from '@/lib/yard';
import { sizeOf, type Project, type Year } from '@/lib/year';
import { FONT, Walk, art, type Scene } from './walk';

export type YearHooks = { project(i: number): void; gate(): void; ground(): void; touched(): void; month(m: number): void };
type Target = { x: number; y: number } & ({ kind: 'project'; i: number } | { kind: 'gate' });
const STEP = 62;

export class YearStage extends Walk<Target> {
  private yard: Yard; private list: Project[]; private open_?: number; private strolling = false; private pause = 0; private month = -1;
  constructor(canvas: HTMLCanvasElement, private year: Year, private hooks: YearHooks, private told: Record<string, string> = {}) {
    super(canvas, WIDTH, { x: MID, y: 150 });
    this.list = year.projects; this.yard = yardOf(year.projects, year.months);
    // The first thing anybody sees is the fullest part of the year.
    const full = this.yard.months.reduce((b, m, i, all) => (m.count >= all[b].count ? i : b), 0), m = this.yard.months[full];
    this.me.y = this.me.ty = m.top + 24; this.cam = { x: MID, y: m.top + Math.min(m.h / 2, 130) }; this.aim = { ...this.cam };
    this.open();
  }
  select(i?: number) { this.open_ = i; if (i !== undefined) { this.still(); const a = this.yard.spots[i]; this.visit(a.x, a.y); } }
  /** Walks the whole year, from the gate in January to the gate at the end. */
  stroll() {
    this.me.x = this.me.tx = MID; this.me.y = this.me.ty = this.yard.months[0].top - 24; this.cam = { x: MID, y: 100 }; this.aim = { ...this.cam }; this.month = -1; this.pause = 0;
    this.strolling = true; this.follow = true;
  }
  private still() { this.strolling = false; this.stride = undefined; }
  /** For tests: where a project is on the screen. */
  screen(i: number) { const a = this.yard.spots[i], s = this.scale / this.dpr, v = this.view(); return { x: (a.x - v.x) * s, y: (a.y - 8 - v.y) * s }; }

  protected tick() {
    if (this.strolling) {
      const end = this.yard.gate.y - 26, t = performance.now();
      // With animations turned off, it steps from month to month instead.
      if (this.calm) { if (t > this.pause) { const next = this.yard.months[this.month + 1]; this.me.y = this.month < 0 ? this.me.y : next ? next.top + 24 : end; this.pause = t + 1800; } this.me.x = MID; }
      this.stride = STEP; this.follow = true; this.me.tx = MID; this.me.ty = this.calm || t < this.pause ? this.me.y : Math.min(end, this.me.y + 30);
      if (this.me.y >= end - 2) this.still();
    }
    const m = this.me.y < this.yard.months[0].top - 30 ? -1 : this.me.y > this.yard.foot + 20 ? 12 : monthAt(this.yard, this.me.y);
    if (m !== this.month) {
      this.month = m; this.hooks.month(m);
      // Stops long enough to read what is written about this month.
      if (this.strolling && this.told[m]) this.pause = performance.now() + 1500 + this.told[m].length * 42;
    }
  }
  protected height() { return this.yard.height; }
  protected least() { return this.yard.height; }
  protected touched() { this.still(); this.hooks.touched(); }
  protected ground() { this.hooks.ground(); }
  protected who() { return this.year.user; }
  protected ghosts() { return this.list.flatMap((p, i) => (p.quiet ? [this.yard.spots[i]] : [])); }
  protected strips() { const y = this.yard, key = `yard${P.hash(y.months.map((m) => `${m.top}${m.life}`).join())}`, edges = [0, ...y.months.map((m) => m.top), y.foot]; return edges.map((top, i) => { const h = (edges[i + 1] ?? y.height) - top; return { key: `${key}:${i}`, top, h, paint: () => paintYard(y, top, h) }; }); }
  protected use(t: Target) { if (t.kind === 'gate') this.hooks.gate(); else this.hooks.project(t.i); }
  protected hit(x: number, y: number): Target | undefined {
    const g = this.yard.gate; if (Math.abs(x - g.x) < 44 && y > g.y - 42 && y < g.y + 26) return { kind: 'gate', ...g };
    let best: Target | undefined, front = -1;
    this.list.forEach((p, i) => { const a = this.yard.spots[i], grow = P.growth(sizeOf(p.commits)), tall = p.quiet ? 32 : 16 + 46 * grow, wide = p.quiet ? 15 : 13 + 10 * grow; if (Math.abs(x - a.x) < wide && y < a.y + 9 && y > a.y - tall && a.y > front) { front = a.y; best = { kind: 'project', i, ...a }; } });
    return best;
  }
  protected closest(): Target | undefined {
    const { x, y } = this.me, g = this.yard.gate; let best: Target | undefined, d = 40;
    if (Math.hypot(g.x - x, g.y - y) < 34) return { kind: 'gate', ...g };
    this.list.forEach((_, i) => { const a = this.yard.spots[i], q = Math.hypot(a.x - x, a.y - y); if (q < d) { d = q; best = { kind: 'project', i, ...a }; } });
    return best;
  }

  protected fill({ things, lights, put, seen, c, clock }: Scene) {
    const { yard } = this, lamp = art('lamp', P.lamp), fence = art('fence', P.fence);
    for (let i = 0; i < 24; i++) { const k = i * 977 + 5, x = i * 33 + (i % 3) * 5; if (Math.abs(x - MID) < 34) continue; put(art(`bare${i}`, () => P.plant(i % 4 === 2 ? 'pine' : 'oak', k, 34 + (i % 5) * 6, 3, false)), x, 34 + (i % 2) * 6, P.PLANT.x, P.PLANT.y); }
    for (const y of [50, yard.gate.y]) {
      for (let x = 0; x < WIDTH; x += 16) if (x + 16 < MID - 26 || x > MID + 26) put(fence, x, y, 0, 23);
      for (const side of [-1, 1]) put(art('pillar', P.pillar), MID + side * 32, y + 2, 9, 40);
    }
    for (const side of [-1, 1]) { put(lamp, MID + side * 48, yard.gate.y + 6, 6, 34); lights.push({ x: MID + side * 48, y: yard.gate.y - 21, r: 46 }); }
    for (let i = 0; i < 24; i++) { const x = i * 33 + (i % 3) * 5; if (Math.abs(x - MID) < 46) continue; put(art(`wood${i}`, () => P.plant(i % 4 === 2 ? 'pine' : 'oak', i * 977 + 5, 34 + (i % 5) * 6, 0, false)), x, yard.gate.y + 46 + (i % 2) * 8, P.PLANT.x, P.PLANT.y); }
    yard.months.forEach((m, i) => {
      const board = art('board', () => P.board(46, 13)); put(board, MID - 46, m.top + 30, board.width / 2, board.height - 2);
      if (i % 2 === 0) { put(lamp, MID + 27, m.top + 34, 6, 34); lights.push({ x: MID + 27, y: m.top + 7, r: 46 }); }
      if (m.life > 0.3) for (const side of [-1, 1]) put(art(`edge${i}${side}`, () => P.bush(i * 7 + side + 20, m.life > 0.5)), side < 0 ? 16 : WIDTH - 16, m.top + 44 + side * 8, 17, 23);
    });
    this.list.forEach((p, i) => {
      const a = yard.spots[i]; if (!seen(a.x, a.y)) return;
      const k = P.hash(p.name);
      if (p.quiet) {
        c.drawImage(art(`blight${k % 9}`, () => blight(k % 9)), Math.round(a.x - 28), Math.round(a.y - 14));
        put(art(`old${k}`, () => P.grave(k, { old: true, carved: true })), a.x, a.y, P.GRAVE.x, P.GRAVE.y);
        if (k % 4 === 0) { const peck = Math.floor(clock / 900 + k) % 5 === 0; put(art(`crow${peck}`, () => P.crow(peck)), a.x - 2, a.y + 0.1, 6, 37); }
        return;
      }
      const kind = kindOf(p.name), days = sizeOf(p.commits), s = art(`${kind}${k}:${days}:dry`, () => P.plant(kind, k, days, 0, false)), g = P.growth(days);
      things.push({ y: a.y, draw: (q) => {
        const left = Math.round(a.x - P.PLANT.x), top = Math.round(a.y - P.PLANT.y), sh = 11 + 12 * g, lean = kind === 'cactus' ? 0 : Math.round(Math.sin(clock / 900 + a.x / 60 + a.y / 90) * 0.9), cut = 50 - Math.round(20 * g);
        q.fillStyle = 'rgba(20,50,40,.22)'; q.beginPath(); q.ellipse(Math.round(a.x + 3), a.y + 1, sh, sh * 0.36, 0, 0, 7); q.fill();
        q.drawImage(s, 0, 0, P.PLANT.w, cut, left + lean, top, P.PLANT.w, cut); q.drawImage(s, 0, cut, P.PLANT.w, P.PLANT.h - cut, left, top + cut, P.PLANT.w, P.PLANT.h - cut);
      } });
      if (p.done) put(art('star', P.star), a.x + 17, a.y + 5, 5, 13);
    });
  }
  protected marks(c: CanvasRenderingContext2D, clock: number) {
    const at = this.open_ !== undefined ? this.yard.spots[this.open_] : this.hover?.kind === 'project' ? this.hover : this.near?.kind === 'project' ? this.near : undefined;
    if (!at) return;
    const o = Math.round(Math.sin(clock / 220) * 0.9); c.fillStyle = '#fff6cf';
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const x = Math.round(at.x) + sx * (17 + o), y = Math.round(at.y) + sy * (9 + o); c.fillRect(sx < 0 ? x : x - 4, y, 5, 1); c.fillRect(x, sy < 0 ? y : y - 3, 1, 4); }
  }
  protected labels(c: CanvasRenderingContext2D, v: { x: number; y: number }) {
    const s = this.scale, d = this.dpr, px = (x: number, y: number) => ({ x: (x - v.x) * s, y: (y - v.y) * s });
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `${Math.round(9.5 * s)}px ${FONT}`; c.fillStyle = '#fff2dc';
    this.yard.months.forEach((m, i) => { const q = px(MID - 46, m.top + 30 - 15.5); if (q.y > -40 && q.y < this.canvas.height + 40) c.fillText(MONTHS[i], q.x, q.y + s * 0.4, 42 * s); });
    const tag = (text: string, x: number, y: number) => { const q = px(x, y); c.font = `${19 * d}px ${FONT}`; const w = c.measureText(text).width + 14 * d; c.fillStyle = '#2a1d2bdd'; c.fillRect(Math.round(q.x - w / 2), Math.round(q.y - 11 * d), Math.round(w), 22 * d); c.fillStyle = '#fff8f0'; c.fillText(text, q.x, q.y + d); };
    tag('To the 2027 garden', this.yard.gate.x, this.yard.gate.y + 14);
    for (const t of new Set([this.hover, this.open_ === undefined ? this.near : undefined])) if (t?.kind === 'project') tag(this.list[t.i].name, t.x, t.y + 14);
    if (this.open_ !== undefined) { const a = this.yard.spots[this.open_]; tag(this.list[this.open_].name, a.x, a.y + 14); }
  }
}
