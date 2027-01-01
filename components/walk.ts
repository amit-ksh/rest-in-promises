/** Walking about in a pixel garden: camera, gardener, input, light and creatures. Each garden adds what grows in it. */
import * as P from '@/lib/pixels';

export type Thing = { y: number; draw(c: CanvasRenderingContext2D): void };
export type Bit = { x: number; y: number; vx: number; vy: number; c: string; until: number; born: number; fall: number; size: number };

const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function bake(s: P.Sheet) {
  const c = canvasOf(s.w, s.h);
  c.getContext('2d')!.putImageData(new ImageData(P.toRGBA(s), s.w, s.h), 0, 0);
  return c;
}
const store = new Map<string, HTMLCanvasElement>();
export function art(key: string, make: () => P.Sheet) {
  let c = store.get(key);
  if (!c) { if (store.size > 1500) store.clear(); store.set(key, (c = bake(make()))); }
  return c;
}
export const FONT = '"Jersey 20", ui-monospace, monospace';

/** What the sky does to every colour, by the hour. */
function skyAt(h: number): [number, number, number] {
  const keys: [number, number, number, number][] = [[0, 96, 110, 190], [5, 104, 112, 190], [6.5, 255, 196, 186], [8.5, 255, 250, 240], [16, 255, 250, 238], [18, 255, 196, 150], [19.3, 150, 130, 200], [20.5, 96, 110, 190], [24, 96, 110, 190]];
  const i = keys.findIndex((k) => k[0] > h), a = keys[Math.max(0, i - 1)], b = keys[i < 0 ? keys.length - 1 : i], t = a === b ? 0 : (h - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((n) => Math.round(a[n] + (b[n] - a[n]) * t)) as [number, number, number];
}

export type Put = (s: HTMLCanvasElement, x: number, y: number, ax: number, ay: number, flip?: boolean) => void;
export type Light = { x: number; y: number; r: number };
export type Scene = { things: Thing[]; lights: Light[]; put: Put; seen(x: number, y: number): boolean; c: CanvasRenderingContext2D; clock: number; t: number; now: number; y0: number; H: number };
export type Strip = { key: string; top: number; h: number; paint(): P.Sheet };
type Spot = { x: number; y: number };

export abstract class Walk<T extends Spot> {
  protected ctx: CanvasRenderingContext2D; private low = canvasOf(1, 1); private lit = canvasOf(1, 1);
  protected scale = 3; protected dpr = 1; protected vw = 1; protected vh = 1;
  protected cam: Spot; protected aim: Spot; protected follow = false;
  protected me: Spot & { tx: number; ty: number; facing: P.Facing; flip: boolean; step: number };
  /** Set while walking at a steady pace, in pixels a second. */
  protected stride?: number;
  private then?: () => void; protected job?: { kind: 'dig' | 'pour'; x: number; y: number };
  protected bits: Bit[] = []; protected keys = new Set<string>(); protected hover?: T; protected near?: T; private raf = 0; private last = 0; protected offset = 0;
  protected calm: boolean; private gone = false; private stop = new AbortController();
  /** CSS pixels covered by panels, so that "the middle" is the part you can see. */
  inset = { right: 0, bottom: 0 };
  hour?: number;

  constructor(protected canvas: HTMLCanvasElement, protected wide: number, at: Spot) {
    this.ctx = canvas.getContext('2d')!; this.cam = { x: at.x, y: at.y + 30 }; this.aim = { ...this.cam };
    this.me = { ...at, tx: at.x, ty: at.y, facing: 'down', flip: false, step: 0 };
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  /** Call this at the end of the constructor, when the garden knows what is in it. */
  protected open() {
    const { canvas } = this, signal = this.stop.signal;
    new ResizeObserver((_, o) => (this.gone ? o.disconnect() : this.resize())).observe(canvas);
    this.resize(); this.listen(signal);
    const loop = (t: number) => { if (this.gone) return; this.frame(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  destroy() { this.gone = true; cancelAnimationFrame(this.raf); this.stop.abort(); }

  protected abstract height(): number;
  /** The garden is never zoomed out further than this height. */
  protected abstract least(): number;
  protected abstract strips(): Strip[];
  protected abstract fill(s: Scene): void;
  protected abstract hit(x: number, y: number): T | undefined;
  protected abstract closest(): T | undefined;
  protected abstract use(t: T): void;
  protected abstract touched(): void;
  protected abstract ground(): void;
  protected abstract labels(c: CanvasRenderingContext2D, v: Spot, t: number): void;
  protected marks(_: CanvasRenderingContext2D, __: number): void {}
  protected solid(): (Spot & { rx: number; ry: number })[] { return []; }
  protected ghosts(): Spot[] { return []; }
  protected who() { return 'guest'; }
  protected now() { return Date.now() / 1000 + this.offset; }

  protected burst(x: number, y: number, colours: string[], n: number) {
    if (this.calm) return;
    const t = performance.now();
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, v = 14 + Math.random() * 34; this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26, c: colours[i % colours.length], born: t, until: t + 600 + Math.random() * 700, fall: 70, size: Math.random() > 0.6 ? 2 : 1 }); }
  }

  /** Looks at a spot, and walks there unless told not to. */
  visit(x: number, y: number, walk = true, jump = false) {
    this.aim = { x, y: y - 14 }; this.follow = false;
    if (jump) { this.cam = { ...this.aim }; }
    if (walk) { const side = this.me.x > x ? 1 : -1; if (jump) { this.me.x = x - 21; this.me.y = y + 4; this.me.flip = false; this.me.facing = 'down'; } this.walk(jump ? x - 21 : x + side * 21, y + 4, undefined, true); }
  }
  rest() { this.job = undefined; this.then = undefined; this.me.facing = 'down'; }
  protected walk(x: number, y: number, then?: () => void, quiet = false) {
    this.me.tx = x; this.me.ty = y; this.then = then; this.job = undefined; if (!quiet) this.follow = true;
    if (this.calm) { this.me.x = x; this.me.y = y; }
  }
  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const css = Math.max(2, Math.round(w / 440), Math.ceil(w / (this.wide - 8)), Math.ceil(h / (this.least() - 8)));
    this.scale = Math.max(2, Math.round(css * this.dpr));
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.vw = this.canvas.width / this.scale; this.vh = this.canvas.height / this.scale;
    for (const c of [this.low, this.lit]) { c.width = Math.ceil(this.vw) + 2; c.height = Math.ceil(this.vh) + 2; }
    this.frame(performance.now(), true);
  }
  protected view() {
    const s = this.scale / this.dpr, r = this.inset.right / s, b = this.inset.bottom / s, H = this.height();
    const x = Math.min(Math.max(this.cam.x - (this.vw - r) / 2, 0), this.wide - this.vw + r), y = Math.min(Math.max(this.cam.y - (this.vh - b) / 2, 0), H - this.vh + b);
    return { x, y };
  }
  private listen(signal: AbortSignal) {
    const c = this.canvas; let down: { x: number; y: number; cx: number; cy: number; moved: boolean } | undefined;
    const world = (e: PointerEvent) => { const r = c.getBoundingClientRect(), s = this.scale / this.dpr, v = this.view(); return { x: (e.clientX - r.left) / s + v.x, y: (e.clientY - r.top) / s + v.y }; };
    c.addEventListener('pointerdown', (e) => { if (e.button) return; c.setPointerCapture(e.pointerId); const v = this.view(), s = this.scale / this.dpr; down = { x: e.clientX, y: e.clientY, cx: v.x + (this.vw - this.inset.right / s) / 2, cy: v.y + (this.vh - this.inset.bottom / s) / 2, moved: false }; }, { signal });
    c.addEventListener('pointermove', (e) => {
      const q = world(e);
      if (!down) { this.hover = this.hit(q.x, q.y); c.style.cursor = this.hover ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 7) return;
      if (!down.moved) { down.moved = true; this.touched(); }
      const s = this.scale / this.dpr; c.style.cursor = 'grabbing'; this.follow = false; this.cam = { x: down.cx - dx / s, y: down.cy - dy / s }; this.aim = { ...this.cam };
    }, { signal });
    c.addEventListener('pointerup', (e) => {
      const d = down; down = undefined; c.style.cursor = 'grab';
      if (!d) return;
      if (d.moved) { const v = this.view(), s = this.scale / this.dpr; this.cam = { x: v.x + (this.vw - this.inset.right / s) / 2, y: v.y + (this.vh - this.inset.bottom / s) / 2 }; this.aim = { ...this.cam }; return; }
      this.touched();
      const q = world(e), t = this.hit(q.x, q.y);
      if (t) this.use(t); else { this.walk(Math.min(Math.max(q.x, 14), this.wide - 14), Math.max(q.y, 56)); this.ground(); }
    }, { signal });
    c.addEventListener('pointercancel', () => { down = undefined; }, { signal });
    c.addEventListener('wheel', (e) => { e.preventDefault(); const s = this.scale / this.dpr; this.follow = false; const v = this.view(), x = v.x + (this.vw - this.inset.right / s) / 2, y = v.y + (this.vh - this.inset.bottom / s) / 2; this.cam = { x: x + e.deltaX / s, y: y + e.deltaY / s }; this.aim = { ...this.cam }; this.touched(); }, { signal, passive: false });
    const free = () => { const a = document.activeElement; return !a || a === document.body || a === c; };
    window.addEventListener('keydown', (e) => {
      if (!free() || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (MOVES[k]) { e.preventDefault(); if (!this.keys.size) this.touched(); this.keys.add(k); }
      else if ((k === 'enter' || k === ' ') && this.near) { e.preventDefault(); this.use(this.near); }
    }, { signal });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()), { signal });
    window.addEventListener('blur', () => this.keys.clear(), { signal });
  }
  /** Called before every step. */
  protected tick(): void {}
  private move(dt: number) {
    this.tick();
    const m = this.me; let vx = 0, vy = 0;
    for (const k of this.keys) { vx += MOVES[k][0]; vy += MOVES[k][1]; }
    if (vx || vy) { this.follow = true; this.then = undefined; this.job = undefined; m.tx = m.x + vx * 6; m.ty = m.y + vy * 6; }
    const dx = m.tx - m.x, dy = m.ty - m.y, far = Math.hypot(dx, dy), pace = (this.stride ? this.stride : this.keys.size ? 78 : 92 + Math.max(0, far - 130) * 1.6) * dt;
    if (far < 1.2) { if (m.step) { m.step = 0; if (!this.keys.size && !this.job) m.facing = 'down'; } const go = this.then; this.then = undefined; go?.(); } else {
      const x0 = m.x, y0 = m.y;
      m.x += (dx / far) * Math.min(pace, far); m.y += (dy / far) * Math.min(pace, far); m.step += dt * 8;
      if (Math.abs(dx) > Math.abs(dy) * 0.8) { m.facing = 'side'; m.flip = dx < 0; } else m.facing = dy < 0 ? 'up' : 'down';
      // Walk round the pond, the hut and the edges.
      for (const o of this.solid()) { const q = Math.hypot((m.x - o.x) / o.rx, (m.y - o.y) / o.ry); if (q < 1) { m.x = o.x + ((m.x - o.x) / (q || 1)) + Math.sign(m.x - o.x || 1) * 0.3; m.y = o.y + (m.y - o.y) / (q || 1) + (Math.abs(dy) < 4 ? 0.9 : 0); } }
      m.x = Math.min(Math.max(m.x, 12), this.wide - 12); m.y = Math.min(Math.max(m.y, 54), this.height() - 14);
      if (Math.hypot(m.x - x0, m.y - y0) < pace * 0.12) { m.tx = m.x; m.ty = m.y; }
    }
    if (this.follow) this.aim = { x: m.x, y: m.y - 10 };
    const ease = this.calm ? 1 : 1 - Math.exp(-dt * 5);
    this.cam.x += (this.aim.x - this.cam.x) * ease; this.cam.y += (this.aim.y - this.cam.y) * ease;
  }

  private frame(t: number, still = false) {
    const dt = Math.min(0.05, (t - this.last) / 1000 || 0); if (!still) { this.last = t; this.move(dt); this.near = this.closest(); }
    const v = this.view(), x0 = Math.floor(v.x), y0 = Math.floor(v.y), c = this.low.getContext('2d')!, now = this.now(), W = this.low.width, H = this.low.height, clock = this.calm ? 0 : t;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#2b5f3d'; c.fillRect(0, 0, W, H); c.setTransform(1, 0, 0, 1, -x0, -y0);
    const seen = (x: number, y: number, pad = 70) => x > x0 - pad && x < x0 + W + pad && y > y0 - 30 && y < y0 + H + 90;
    const all = this.strips();
    for (const g of all) if (g.top < y0 + H && g.top + g.h > y0) c.drawImage(art(g.key, g.paint), 0, g.top);
    const end = all[all.length - 1]; c.fillStyle = '#2b5f3d'; c.fillRect(0, end.top + end.h, this.wide, 40);

    const things: Thing[] = [], lights: { x: number; y: number; r: number }[] = [];
    const put = (s: HTMLCanvasElement, x: number, y: number, ax: number, ay: number, flip = false): void => { if (seen(x, y)) things.push({ y, draw: (k) => { if (!flip) return k.drawImage(s, Math.round(x - ax), Math.round(y - ay)); k.save(); k.translate(Math.round(x - ax) + s.width, Math.round(y - ay)); k.scale(-1, 1); k.drawImage(s, 0, 0); k.restore(); } }); };
    this.fill({ things, lights, put, seen, c, clock, t, now, y0, H });

    this.gardener(things, t);
    this.marks(c, clock);
    things.sort((a, b) => a.y - b.y).forEach((o) => o.draw(c));
    this.creatures(c, clock, lights);

    this.bits = this.bits.filter((b) => b.until > t);
    for (const b of this.bits) { b.vy += b.fall * dt; b.x += (b.vx + (b.fall < 5 ? Math.sin((t - b.born) / 260) * 9 : 0)) * dt; b.y += b.vy * dt; c.fillStyle = b.c; c.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size); }
    this.light(c, x0, y0, lights, clock);

    const ctx = this.ctx, s = this.scale;
    ctx.imageSmoothingEnabled = false; ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.low, Math.round((x0 - v.x) * s), Math.round((y0 - v.y) * s), W * s, H * s);
    this.labels(ctx, v, t);
  }
  private gardener(things: Thing[], t: number) {
    const m = this.me, k = P.hash(this.who()), moving = m.step > 0 && Math.hypot(m.tx - m.x, m.ty - m.y) > 1.2, f = (moving ? [1, 0, 2, 0][Math.floor(m.step) % 4] : 0) as 0 | 1 | 2, job = this.job;
    things.push({ y: m.y + 0.2, draw: (c) => {
      const bob = job && !this.calm ? (Math.floor(t / (job.kind === 'dig' ? 180 : 420)) % 2) : f ? 1 : 0, x = Math.round(m.x), y = Math.round(m.y);
      c.fillStyle = 'rgba(20,50,40,.3)'; c.beginPath(); c.ellipse(x, y, 7, 2.6, 0, 0, 7); c.fill();
      const s = art(`man${k}${m.facing}${f}`, () => P.gardener(k, m.facing, f));
      c.save(); c.translate(x, y - 20 - bob + (job?.kind === 'dig' ? bob * 2 : 0)); if (m.flip && m.facing === 'side') c.scale(-1, 1); c.drawImage(s, -8, 0);
      if (job?.kind === 'pour') c.drawImage(art('can', P.can), 2, 9); c.restore();
      if (job && !this.calm && Math.random() < 0.5) this.bits.push(job.kind === 'pour'
        ? { x: x + 14 + Math.random() * 3, y: y - 8, vx: 12 + Math.random() * 10, vy: 8, c: Math.random() > 0.5 ? '#86cfe0' : '#dff6ff', born: t, until: t + 330, fall: 90, size: 1 }
        : { x: job.x + (Math.random() - 0.5) * 14, y: job.y, vx: (Math.random() - 0.5) * 30, vy: -34 - Math.random() * 20, c: Math.random() > 0.5 ? '#7a5034' : '#4f3126', born: t, until: t + 520, fall: 150, size: Math.random() > 0.5 ? 2 : 1 });
    } });
  }
  private creatures(c: CanvasRenderingContext2D, clock: number, lights: { x: number; y: number; r: number }[]) {
    if (this.calm) return;
    const v = this.view(), dark = skyAt(this.time())[0] < 150, H = this.height();
    if (dark) {
      for (const [i, a] of this.ghosts().slice(0, 12).entries()) { const x = a.x + Math.sin(clock / 1900 + i * 2) * 13, y = a.y - 40 + Math.sin(clock / 700 + i) * 3; c.globalAlpha = 0.82; c.drawImage(art(`ghost${Math.floor(clock / 260 + i * 7) % 12 === 0}`, () => P.ghost(Math.floor(clock / 260 + i * 7) % 12 === 0)), Math.round(x - 7), Math.round(y)); c.globalAlpha = 1; lights.push({ x, y: y + 7, r: 22 }); }
      for (let i = 0; i < 26; i++) { const x = ((i * 137.5) % this.wide) + Math.sin(clock / 1700 + i) * 16, y = 70 + ((i * 211.3) % (H - 90)) + Math.cos(clock / 1300 + i * 2) * 10; if (Math.sin(clock / 500 + i * 3) < -0.1) continue; c.fillStyle = '#fbff9c'; c.fillRect(Math.round(x), Math.round(y), 1, 1); lights.push({ x, y, r: 8 }); }
      return;
    }
    for (let i = 0; i < 9; i++) { const x = ((i * 191.7 + clock / (70 + i * 9)) % (this.wide + 40)) - 20, y = 84 + ((i * 97.3) % (H - 120)) + Math.sin(clock / 420 + i * 2) * 9; if (x < v.x - 8 || x > v.x + this.vw + 8) continue; const open = Math.floor(clock / 130 + i) % 2 === 0, col = [0xffffff, 0xffd35c, 0xffa3c4][i % 3]; c.drawImage(art(`fly${open}${col}`, () => P.butterfly(open, col)), Math.round(x), Math.round(y)); }
  }
  private time() { const d = new Date(); return this.hour ?? d.getHours() + d.getMinutes() / 60; }
  private light(c: CanvasRenderingContext2D, x0: number, y0: number, lights: { x: number; y: number; r: number }[], clock: number) {
    const [r, g, b] = skyAt(this.time());
    if (r + g + b > 735) return;
    const l = this.lit.getContext('2d')!; l.globalCompositeOperation = 'source-over'; l.fillStyle = `rgb(${r} ${g} ${b})`; l.fillRect(0, 0, this.lit.width, this.lit.height);
    const power = Math.min(1, (560 - (r + g + b)) / 150);
    if (power > 0) { l.globalCompositeOperation = 'lighter'; for (const q of lights) for (const [f, a] of [[1, 0.16], [0.72, 0.2], [0.44, 0.3]]) { l.fillStyle = `rgba(255,205,120,${a * power})`; l.beginPath(); l.ellipse(Math.round(q.x - x0), Math.round(q.y - y0 + q.r * 0.2), q.r * f + Math.sin(clock / 300 + q.x) * 0.8, q.r * f * 0.8, 0, 0, 7); l.fill(); } }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply'; c.drawImage(this.lit, 0, 0); c.restore();
  }

}
const MOVES: Record<string, [number, number]> = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
