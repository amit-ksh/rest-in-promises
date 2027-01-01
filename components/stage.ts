/** The moving picture: camera, gardener, weather of leaves and light. It knows nothing about React. */
import { wiltOf, type View } from '@/lib/game';
import { blight, paintGround } from '@/lib/ground';
import * as P from '@/lib/pixels';
import { BED_H, HEAD, MID, WIDTH, bedOf, bedTop, beds, heightOf, isSpot, landmarks, oldGraveAt, PER_BED, spotAt } from '@/lib/world';

export type Garden = { plants: View[]; reserved: number[]; alive: number; dead: number; old: string[]; me?: string; selected?: string; picking: boolean; chosen?: number; hush?: boolean; grave?: number };
export type Hooks = { plant(id: string): void; old(i: number): void; spot(n: number): void; ground(): void; touched(): void };
type Thing = { y: number; draw(c: CanvasRenderingContext2D): void };
type Bit = { x: number; y: number; vx: number; vy: number; c: string; until: number; born: number; fall: number; size: number };
type Target = { kind: 'plant'; id: string; x: number; y: number } | { kind: 'old'; i: number; x: number; y: number } | { kind: 'spot'; n: number; x: number; y: number };

const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function bake(s: P.Sheet) {
  const c = canvasOf(s.w, s.h);
  c.getContext('2d')!.putImageData(new ImageData(P.toRGBA(s), s.w, s.h), 0, 0);
  return c;
}
const store = new Map<string, HTMLCanvasElement>();
function art(key: string, make: () => P.Sheet) {
  let c = store.get(key);
  if (!c) { if (store.size > 1500) store.clear(); store.set(key, (c = bake(make()))); }
  return c;
}
const LEAVES: Record<P.Kind, string[]> = { oak: ['#7cc355', '#4b9f49'], cherry: ['#fbb9d2', '#ffe3ec'], maple: ['#e56b34', '#f79a45'], pine: ['#4f9f6a', '#2f7d5b'], sunflower: ['#ffd23f', '#f7b32b'], cactus: ['#6cc685', '#a9e5a5'] };
const FONT = '"Jersey 20", ui-monospace, monospace';

/** What the sky does to every colour, by the hour. */
function skyAt(h: number): [number, number, number] {
  const keys: [number, number, number, number][] = [[0, 96, 110, 190], [5, 104, 112, 190], [6.5, 255, 196, 186], [8.5, 255, 250, 240], [16, 255, 250, 238], [18, 255, 196, 150], [19.3, 150, 130, 200], [20.5, 96, 110, 190], [24, 96, 110, 190]];
  const i = keys.findIndex((k) => k[0] > h), a = keys[Math.max(0, i - 1)], b = keys[i < 0 ? keys.length - 1 : i], t = a === b ? 0 : (h - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((n) => Math.round(a[n] + (b[n] - a[n]) * t)) as [number, number, number];
}

export class Stage {
  private g: Garden = { plants: [], reserved: [], alive: 0, dead: 0, old: [], picking: false };
  private ctx: CanvasRenderingContext2D; private low = canvasOf(1, 1); private lit = canvasOf(1, 1);
  private scale = 3; private dpr = 1; private vw = 1; private vh = 1;
  private cam = { x: MID, y: 180 }; private aim = { x: MID, y: 180 }; private follow = false;
  private me = { x: MID, y: 150, tx: MID, ty: 150, facing: 'down' as P.Facing, flip: false, step: 0 };
  private then?: () => void; private job?: { kind: 'dig' | 'pour'; x: number; y: number };
  private pops = new Map<string, number>(); private bits: Bit[] = []; private taken = new Set<number>();
  private keys = new Set<string>(); private hover?: Target; private near?: Target; private raf = 0; private last = 0; private offset = 0;
  private bubble?: { id: string; until: number }; private calm: boolean; private gone = false; private stop = new AbortController();
  /** CSS pixels covered by panels, so that "the middle" is the part you can see. */
  inset = { right: 0, bottom: 0 };
  hour?: number;

  constructor(private canvas: HTMLCanvasElement, private hooks: Hooks) {
    this.ctx = canvas.getContext('2d')!;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const signal = this.stop.signal;
    new ResizeObserver((_, o) => (this.gone ? o.disconnect() : this.resize())).observe(canvas);
    this.resize(); this.listen(signal);
    const loop = (t: number) => { if (this.gone) return; this.frame(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
  }
  destroy() { this.gone = true; cancelAnimationFrame(this.raf); this.stop.abort(); }

  set(g: Garden, now: number) {
    const before = new Map(this.g.plants.map((p) => [p.id, p]));
    if (before.size) for (const p of g.plants) { const b = before.get(p.id); if (!b || b.days !== p.days || b.alive !== p.alive) this.pop(p); }
    this.g = g; this.offset = now - Date.now() / 1000;
    this.taken = new Set([...g.plants.map((p) => p.spot), ...g.reserved]);
  }
  private now() { return Date.now() / 1000 + this.offset; }
  private find(id?: string) { return id ? this.g.plants.find((p) => p.id === id) : undefined; }
  private pop(p: View) {
    const a = spotAt(p.spot); this.pops.set(p.id, performance.now());
    this.burst(a.x, a.y - 14, p.alive ? [...LEAVES[p.kind], '#fff6cf'] : ['#806049', '#5b3a2a', '#a3a0b8'], 22);
  }
  private burst(x: number, y: number, colours: string[], n: number) {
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
  look(id: string, jump = false) { const p = this.find(id); if (p) { const a = spotAt(p.spot); this.visit(a.x, a.y, true, jump); } }
  lookAtOld(i: number) { const a = oldGraveAt(i); this.visit(a.x, a.y); }
  lookAtSpot(n: number) { const a = spotAt(n); this.visit(a.x, a.y); }
  /** Starts digging or watering, and goes on until `rest` is called. */
  work(kind: 'dig' | 'pour', spot: number) { const a = spotAt(spot); this.aim = { x: a.x, y: a.y - 14 }; this.follow = false; this.walk(a.x - 21, a.y + 3, () => { this.me.flip = false; this.me.facing = 'side'; this.job = { kind, ...a }; }, true); }
  rest() { this.job = undefined; this.then = undefined; this.me.facing = 'down'; }
  private walk(x: number, y: number, then?: () => void, quiet = false) {
    this.me.tx = x; this.me.ty = y; this.then = then; this.job = undefined; if (!quiet) this.follow = true;
    if (this.calm) { this.me.x = x; this.me.y = y; }
  }
  /** For tests: where a spot is on the screen. */
  screen(spot: number) { const a = spotAt(spot), s = this.scale / this.dpr, v = this.view(); return { x: (a.x - v.x) * s, y: (a.y - 6 - v.y) * s }; }

  private resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const css = Math.max(2, Math.round(w / 440), Math.ceil(w / (WIDTH - 8)), Math.ceil(h / (heightOf(2) - 8)));
    this.scale = Math.max(2, Math.round(css * this.dpr));
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.vw = this.canvas.width / this.scale; this.vh = this.canvas.height / this.scale;
    for (const c of [this.low, this.lit]) { c.width = Math.ceil(this.vw) + 2; c.height = Math.ceil(this.vh) + 2; }
    this.frame(performance.now(), true);
  }
  private view() {
    const s = this.scale / this.dpr, r = this.inset.right / s, b = this.inset.bottom / s, H = heightOf(this.count());
    const x = Math.min(Math.max(this.cam.x - (this.vw - r) / 2, 0), WIDTH - this.vw + r), y = Math.min(Math.max(this.cam.y - (this.vh - b) / 2, 0), H - this.vh + b);
    return { x, y };
  }
  private count() { return beds(this.taken); }

  private listen(signal: AbortSignal) {
    const c = this.canvas; let down: { x: number; y: number; cx: number; cy: number; moved: boolean } | undefined;
    const world = (e: PointerEvent) => { const r = c.getBoundingClientRect(), s = this.scale / this.dpr, v = this.view(); return { x: (e.clientX - r.left) / s + v.x, y: (e.clientY - r.top) / s + v.y }; };
    c.addEventListener('pointerdown', (e) => { if (e.button) return; c.setPointerCapture(e.pointerId); const v = this.view(), s = this.scale / this.dpr; down = { x: e.clientX, y: e.clientY, cx: v.x + (this.vw - this.inset.right / s) / 2, cy: v.y + (this.vh - this.inset.bottom / s) / 2, moved: false }; }, { signal });
    c.addEventListener('pointermove', (e) => {
      const q = world(e);
      if (!down) { this.hover = this.hit(q.x, q.y); c.style.cursor = this.hover ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) < 7) return;
      if (!down.moved) { down.moved = true; this.hooks.touched(); }
      const s = this.scale / this.dpr; c.style.cursor = 'grabbing'; this.follow = false; this.cam = { x: down.cx - dx / s, y: down.cy - dy / s }; this.aim = { ...this.cam };
    }, { signal });
    c.addEventListener('pointerup', (e) => {
      const d = down; down = undefined; c.style.cursor = 'grab';
      if (!d) return;
      if (d.moved) { const v = this.view(), s = this.scale / this.dpr; this.cam = { x: v.x + (this.vw - this.inset.right / s) / 2, y: v.y + (this.vh - this.inset.bottom / s) / 2 }; this.aim = { ...this.cam }; return; }
      this.hooks.touched();
      const q = world(e), t = this.hit(q.x, q.y);
      if (t) this.use(t); else { this.walk(Math.min(Math.max(q.x, 14), WIDTH - 14), Math.max(q.y, 56)); if (!this.g.picking) this.hooks.ground(); }
    }, { signal });
    c.addEventListener('pointercancel', () => { down = undefined; }, { signal });
    c.addEventListener('wheel', (e) => { e.preventDefault(); const s = this.scale / this.dpr; this.follow = false; const v = this.view(), x = v.x + (this.vw - this.inset.right / s) / 2, y = v.y + (this.vh - this.inset.bottom / s) / 2; this.cam = { x: x + e.deltaX / s, y: y + e.deltaY / s }; this.aim = { ...this.cam }; this.hooks.touched(); }, { signal, passive: false });
    const free = () => { const a = document.activeElement; return !a || a === document.body || a === c; };
    window.addEventListener('keydown', (e) => {
      if (!free() || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (MOVES[k]) { e.preventDefault(); if (!this.keys.size) this.hooks.touched(); this.keys.add(k); }
      else if ((k === 'enter' || k === ' ') && this.near) { e.preventDefault(); this.use(this.near); }
    }, { signal });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()), { signal });
    window.addEventListener('blur', () => this.keys.clear(), { signal });
  }
  private use(t: Target) { if (t.kind === 'plant') this.hooks.plant(t.id); else if (t.kind === 'old') this.hooks.old(t.i); else this.hooks.spot(t.n); }

  private freeNear(x: number, y: number, reach: number): Target | undefined {
    let best: Target | undefined, d = reach;
    for (let b = Math.max(0, bedOf0(y) - 1); b <= Math.min(this.count() - 1, bedOf0(y) + 1); b++) for (let n = b * PER_BED; n < (b + 1) * PER_BED; n++) {
      if (!isSpot(n) || this.taken.has(n)) continue;
      const a = spotAt(n), q = Math.hypot(a.x - x, a.y - y); if (q < d) { d = q; best = { kind: 'spot', n, ...a }; }
    }
    return best;
  }
  private hit(x: number, y: number): Target | undefined {
    if (this.g.picking) return this.freeNear(x, y + 4, 26);
    let best: Target | undefined, front = -1;
    for (const p of this.g.plants) {
      const a = spotAt(p.spot), tall = p.alive ? 16 + 46 * P.growth(p.days) : 32, wide = p.alive ? 12 + 10 * P.growth(p.days) : 14;
      if (Math.abs(x - a.x) < wide && y < a.y + 9 && y > a.y - tall && a.y > front) { front = a.y; best = { kind: 'plant', id: p.id, ...a }; }
    }
    this.g.old.forEach((_, i) => { const a = oldGraveAt(i); if (Math.abs(x - a.x) < 15 && y < a.y + 8 && y > a.y - 30 && a.y > front) { front = a.y; best = { kind: 'old', i, ...a }; } });
    return best;
  }
  private closest(): Target | undefined {
    const { x, y } = this.me;
    if (this.g.picking) return this.freeNear(x, y, 34);
    let best: Target | undefined, d = 34;
    for (const p of this.g.plants) { const a = spotAt(p.spot), q = Math.hypot(a.x - x, a.y - y); if (q < d) { d = q; best = { kind: 'plant', id: p.id, ...a }; } }
    this.g.old.forEach((_, i) => { const a = oldGraveAt(i), q = Math.hypot(a.x - x, a.y - y); if (q < d) { d = q; best = { kind: 'old', i, ...a }; } });
    return best;
  }

  private move(dt: number) {
    const m = this.me; let vx = 0, vy = 0;
    for (const k of this.keys) { vx += MOVES[k][0]; vy += MOVES[k][1]; }
    if (vx || vy) { this.follow = true; this.then = undefined; this.job = undefined; m.tx = m.x + vx * 6; m.ty = m.y + vy * 6; }
    const dx = m.tx - m.x, dy = m.ty - m.y, far = Math.hypot(dx, dy), pace = (this.keys.size ? 78 : 92 + Math.max(0, far - 130) * 1.6) * dt;
    if (far < 1.2) { if (m.step) { m.step = 0; if (!this.keys.size && !this.job) m.facing = 'down'; } const go = this.then; this.then = undefined; go?.(); } else {
      const x0 = m.x, y0 = m.y;
      m.x += (dx / far) * Math.min(pace, far); m.y += (dy / far) * Math.min(pace, far); m.step += dt * 8;
      if (Math.abs(dx) > Math.abs(dy) * 0.8) { m.facing = 'side'; m.flip = dx < 0; } else m.facing = dy < 0 ? 'up' : 'down';
      // Walk round the pond, the hut and the edges.
      for (const o of this.solid()) { const q = Math.hypot((m.x - o.x) / o.rx, (m.y - o.y) / o.ry); if (q < 1) { m.x = o.x + ((m.x - o.x) / (q || 1)) + Math.sign(m.x - o.x || 1) * 0.3; m.y = o.y + (m.y - o.y) / (q || 1) + (Math.abs(dy) < 4 ? 0.9 : 0); } }
      m.x = Math.min(Math.max(m.x, 12), WIDTH - 12); m.y = Math.min(Math.max(m.y, 54), heightOf(this.count()) - 14);
      if (Math.hypot(m.x - x0, m.y - y0) < pace * 0.12) { m.tx = m.x; m.ty = m.y; }
    }
    if (this.follow) this.aim = { x: m.x, y: m.y - 10 };
    const ease = this.calm ? 1 : 1 - Math.exp(-dt * 5);
    this.cam.x += (this.aim.x - this.cam.x) * ease; this.cam.y += (this.aim.y - this.cam.y) * ease;
  }
  private solid() {
    const out = [{ x: 66, y: 112, rx: 42, ry: 15 }];
    for (let b = 0; b < this.count(); b++) for (const l of landmarks(b)) out.push({ x: l.x, y: l.y - (l.kind === 'pond' ? 0 : 3), rx: l.kind === 'pond' ? 62 : 17, ry: l.kind === 'pond' ? 33 : 7 });
    return out;
  }

  private frame(t: number, still = false) {
    const dt = Math.min(0.05, (t - this.last) / 1000 || 0); if (!still) { this.last = t; this.move(dt); this.near = this.closest(); }
    const v = this.view(), x0 = Math.floor(v.x), y0 = Math.floor(v.y), c = this.low.getContext('2d')!, now = this.now(), W = this.low.width, H = this.low.height, clock = this.calm ? 0 : t;
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#2b5f3d'; c.fillRect(0, 0, W, H); c.setTransform(1, 0, 0, 1, -x0, -y0);
    const seen = (x: number, y: number, pad = 70) => x > x0 - pad && x < x0 + W + pad && y > y0 - 30 && y < y0 + H + 90;
    const count = this.count();
    for (let b = -1; b < count; b++) { const top = b < 0 ? 0 : bedTop(b); if (top < y0 + H && top + (b < 0 ? HEAD : BED_H) > y0) c.drawImage(art(`ground${b}`, () => paintGround(b)), 0, top); }
    c.fillStyle = '#2b5f3d'; c.fillRect(0, bedTop(count), WIDTH, 40);

    const things: Thing[] = [], lights: { x: number; y: number; r: number }[] = [];
    const put = (s: HTMLCanvasElement, x: number, y: number, ax: number, ay: number, flip = false): void => { if (seen(x, y)) things.push({ y, draw: (k) => { if (!flip) return k.drawImage(s, Math.round(x - ax), Math.round(y - ay)); k.save(); k.translate(Math.round(x - ax) + s.width, Math.round(y - ay)); k.scale(-1, 1); k.drawImage(s, 0, 0); k.restore(); } }); };
    this.scenery(put, lights, count, c, clock, y0, H);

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

  private scenery(put: (s: HTMLCanvasElement, x: number, y: number, ax: number, ay: number, flip?: boolean) => void, lights: { x: number; y: number; r: number }[], count: number, c: CanvasRenderingContext2D, clock: number, y0: number, H: number) {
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
  private gardener(things: Thing[], t: number) {
    const m = this.me, k = P.hash(this.g.me ?? 'guest'), moving = m.step > 0 && Math.hypot(m.tx - m.x, m.ty - m.y) > 1.2, f = (moving ? [1, 0, 2, 0][Math.floor(m.step) % 4] : 0) as 0 | 1 | 2, job = this.job;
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
  private marks(c: CanvasRenderingContext2D, clock: number) {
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
  private creatures(c: CanvasRenderingContext2D, clock: number, lights: { x: number; y: number; r: number }[]) {
    if (this.calm) return;
    const v = this.view(), dark = skyAt(this.time())[0] < 150, H = heightOf(this.count());
    if (dark) {
      for (const [i, p] of this.g.plants.filter((q) => !q.alive).slice(0, 12).entries()) { const a = spotAt(p.spot), x = a.x + Math.sin(clock / 1900 + i * 2) * 13, y = a.y - 40 + Math.sin(clock / 700 + i) * 3; c.globalAlpha = 0.82; c.drawImage(art(`ghost${Math.floor(clock / 260 + i * 7) % 12 === 0}`, () => P.ghost(Math.floor(clock / 260 + i * 7) % 12 === 0)), Math.round(x - 7), Math.round(y)); c.globalAlpha = 1; lights.push({ x, y: y + 7, r: 22 }); }
      for (let i = 0; i < 26; i++) { const x = ((i * 137.5) % WIDTH) + Math.sin(clock / 1700 + i) * 16, y = 70 + ((i * 211.3) % (H - 90)) + Math.cos(clock / 1300 + i * 2) * 10; if (Math.sin(clock / 500 + i * 3) < -0.1) continue; c.fillStyle = '#fbff9c'; c.fillRect(Math.round(x), Math.round(y), 1, 1); lights.push({ x, y, r: 8 }); }
      return;
    }
    for (let i = 0; i < 9; i++) { const x = ((i * 191.7 + clock / (70 + i * 9)) % (WIDTH + 40)) - 20, y = 84 + ((i * 97.3) % (H - 120)) + Math.sin(clock / 420 + i * 2) * 9; if (x < v.x - 8 || x > v.x + this.vw + 8) continue; const open = Math.floor(clock / 130 + i) % 2 === 0, col = [0xffffff, 0xffd35c, 0xffa3c4][i % 3]; c.drawImage(art(`fly${open}${col}`, () => P.butterfly(open, col)), Math.round(x), Math.round(y)); }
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

  private labels(c: CanvasRenderingContext2D, v: { x: number; y: number }, t: number) {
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
const MOVES: Record<string, [number, number]> = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
