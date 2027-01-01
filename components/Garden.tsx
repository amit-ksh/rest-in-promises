'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { days, quittersDay, type Detail, type State, type View } from '@/lib/game';
import { myKeys } from '@/lib/client';
import type { Keys } from '@/lib/codec';
import { freeSpot } from '@/lib/world';
import { PlantForm, Restore } from './PlantForm';
import { PlantPanel } from './PlantPanel';
import { Sprite, Stone } from './Sprite';
import { Stage } from './stage';

export type OldGrave = { name: string; lines: string; epitaph?: string; commits: number; lastWords: string; url: string };
type Props = { first: State; focus: Detail | null; inviter: Detail | null; old: OldGrave[] };

function countdown(now: number) {
  const d = new Date(now * 1000), year = d.getUTCFullYear(), n = Date.UTC(year, 0, quittersDay(year)) / 86400e3 - Math.floor(now / 86400);
  if (d.getUTCMonth() > 0 || n < -9) return null;
  return n > 0 ? `${days(n)} to Quitter’s Day` : n === 0 ? 'Today is Quitter’s Day' : 'Quitter’s Day has passed';
}

export function Garden({ first, focus, inviter, old }: Props) {
  const [s, setS] = useState(first), [detail, setDetail] = useState<Detail | null>(focus), [keys, setKeys] = useState<Keys | null>(null);
  const [intro, setIntro] = useState(!focus), [mode, setMode] = useState<'look' | 'pick' | 'form'>('look'), [spot, setSpot] = useState<number>();
  const [grave, setGrave] = useState<number>(), [dare, setDare] = useState<View | null>(inviter), [blocked, setBlocked] = useState('');
  const path = usePathname(), selected = path.startsWith('/p/') ? decodeURIComponent(path.slice(3)) : undefined;
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage>(null), panel = useRef<HTMLElement>(null), version = useRef(first.version), busy = useRef(false);
  const p = s.plants.find((q) => q.id === selected), mine = s.plants.find((q) => q.id === keys?.id);
  const taken = useMemo(() => new Set([...s.plants.map((q) => q.spot), ...s.reserved]), [s]);
  const open = mode === 'form' || (mode === 'look' && (!!p || grave !== undefined));

  const go = useCallback((id?: string) => {
    setGrave(undefined); setMode('look');
    const to = id ? `/p/${id}` : '/garden';
    if (location.pathname !== to) history.pushState(null, '', to);
  }, []);
  const refresh = useCallback(async () => {
    const r = await fetch(`/api/state?v=${encodeURIComponent(version.current)}`).catch(() => null);
    if (!r?.ok) return;
    const d = (await r.json()) as State & { same?: boolean };
    version.current = d.same ? version.current : d.version;
    setS((was) => (d.same ? { ...was, now: d.now } : d));
  }, []);

  useEffect(() => {
    setKeys(myKeys());
    const t = setInterval(() => { if (!document.hidden) void refresh(); }, 20_000);
    return () => clearInterval(t);
  }, [refresh]);

  // The stage calls back with whatever was true at the last render.
  const act = useRef({ plant: (_: string) => {}, old: (_: number) => {}, spot: (_: number) => {}, ground: () => {}, touched: () => {} });
  act.current = {
    plant: (id) => { setIntro(false); go(id); },
    old: (i) => { setIntro(false); go(); setGrave(i); },
    spot: (n) => { if (busy.current) return; setSpot(n); setMode('form'); },
    ground: () => { if (!busy.current && (selected || grave !== undefined)) go(); },
    touched: () => setIntro(false),
  };
  useEffect(() => {
    const g = new Stage(canvas.current!, { plant: (id) => act.current.plant(id), old: (i) => act.current.old(i), spot: (n) => act.current.spot(n), ground: () => act.current.ground(), touched: () => act.current.touched() });
    const hour = new URLSearchParams(location.search).get('hour'); if (hour) g.hour = Number(hour);
    stage.current = g; (window as unknown as { garden: Stage }).garden = g;
    return () => g.destroy();
  }, []);

  useEffect(() => {
    stage.current!.set({ plants: s.plants, reserved: s.reserved, alive: s.alive, dead: s.dead, old: old.map((o) => o.name), me: keys?.id, selected, picking: mode !== 'look', chosen: mode === 'form' ? spot : undefined, hush: intro && innerWidth <= 760, grave }, s.now);
  }, [s, old, keys, selected, mode, spot, intro, grave]);

  // Keep what you are looking at in the part of the screen that no panel covers.
  useEffect(() => {
    const fit = () => { const r = open ? panel.current?.getBoundingClientRect() : undefined, side = innerWidth > 760; stage.current!.inset = r ? (side ? { right: r.width + 24, bottom: 0 } : { right: 0, bottom: innerHeight - r.top }) : { right: 0, bottom: 0 }; };
    fit(); const o = new ResizeObserver(fit); if (panel.current) o.observe(panel.current);
    return () => o.disconnect();
  }, [open, selected, grave]);

  const arrived = useRef(false);
  useEffect(() => { if (selected) { stage.current!.look(selected, !arrived.current); setIntro(false); } arrived.current = true; }, [selected]);
  useEffect(() => { if (grave !== undefined) stage.current!.lookAtOld(grave); }, [grave]);
  useEffect(() => { if (mode === 'form' && spot !== undefined) stage.current!.lookAtSpot(spot); }, [mode, spot]);
  useEffect(() => { if (open) panel.current?.focus({ preventScroll: true }); }, [open, selected, grave]);
  useEffect(() => {
    if (!selected) { document.title = '2027 garden | Rest in Promises'; return; }
    let live = true;
    fetch(`/api/player/${selected}`).then((r) => r.json()).then((d: { player: Detail | null }) => { if (live && d.player) { setDetail(d.player); document.title = `${d.player.name} | Rest in Promises`; } }).catch(() => {});
    return () => { live = false; };
  }, [selected, s.version]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy.current) go(); };
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, [go]);

  const start = (from: View | null = dare) => {
    setIntro(false); setDare(from);
    if (mine) { setBlocked(mine.alive ? 'You already have a plant. Look after that one first.' : ''); go(mine.id); return; }
    go(); setMode('pick');
    const near = freeSpot(taken, from?.spot); stage.current!.lookAtSpot(near);
  };
  const close = () => { if (!busy.current) { setBlocked(''); go(); } };
  const count = countdown(s.now);

  return (
    <div className="garden">
      <canvas ref={canvas} tabIndex={0} role="img" aria-label={`The garden. ${s.alive} resolutions alive, ${s.dead} dead. Use the arrow keys to walk and Enter to look closer, or open the list of everyone.`} />
      {intro && (
        <section className="intro">
          <h1>2027, so far</h1>
          <div className="paper stack">
            {dare ? <p className="lede">{dare.name} dares you. {dare.alive ? `Their ${dare.kind} is on day ${dare.days}.` : 'Their plant is already dead.'} Plant your own resolution next to it, water it every day, and see who lasts.</p>
              : <p className="lede">This part of the garden is for everyone&rsquo;s 2027 resolutions. Yours starts as a twig and grows every day you keep it. Miss a day and it becomes a tombstone.</p>}
            {count && <p className="soon">{count}</p>}
            <div className="row">
              {mine ? <button className="btn" onClick={() => go(mine.id)}>{!mine.alive ? 'Visit my grave' : mine.watered ? 'Visit my plant' : 'Water my plant'}</button> : <button className="btn" onClick={() => start()}>{dare ? `Outlast ${dare.name}` : 'Plant mine'}</button>}
              <button className="btn plain" onClick={() => { setIntro(false); canvas.current?.focus(); }}>Look around</button>
            </div>
            {!mine && <Restore onDone={(id) => { setKeys(myKeys()); setIntro(false); go(id); }} />}
          </div>
        </section>
      )}
      {mode === 'pick' && (
        <div className="banner paper" role="status">
          <p>Tap a free patch of soil</p>
          <button className="btn" onClick={() => { setSpot(freeSpot(taken, dare?.spot)); setMode('form'); }}>Choose for me</button>
          <button className="btn plain" onClick={() => go()}>Cancel</button>
        </div>
      )}
      <div className="hud">
        <Link href="/all" className="tally" aria-label={`${s.alive} alive, ${s.dead} dead. See everyone`}>
          <span><Sprite art={{ of: 'plant', kind: 'oak', id: 'hud', days: 1 }} scale={2} /><b>{s.alive}</b> alive</span>
          <span><Sprite art={{ of: 'grave', id: 'hud', carved: true }} scale={1} /><b>{s.dead}</b> dead</span>
        </Link>
        {count && !intro && <p className="count">{count}</p>}
        {!intro && mode === 'look' && !open && (mine
          ? <button className="btn" onClick={() => go(mine.id)}>{!mine.alive ? 'Visit my grave' : mine.watered ? 'My plant' : 'Water my plant'}</button>
          : <button className="btn" onClick={() => start()}>Plant mine</button>)}
      </div>
      {open && (
        <aside className="panel paper" ref={panel} tabIndex={-1} aria-label={p ? p.name : 'Details'}>
          <button className="close" onClick={close} aria-label="Close">×</button>
          {mode === 'form' ? (
            <PlantForm spot={spot!} inviter={dare} practice={s.mode === 'practice'}
              onBusy={(b) => { busy.current = b; if (b) stage.current!.work('dig', spot!); else stage.current!.rest(); }}
              onDone={(d) => { setKeys(myKeys()); setDetail(d); void refresh().then(() => go(d.id)); }} />
          ) : p ? (
            <>
              {blocked && <p role="status" className="error">{blocked}</p>}
              <PlantPanel key={p.id} p={p} detail={detail?.id === p.id ? detail : undefined} now={s.now} cluster={s.cluster} keys={keys}
                onChange={(d) => { setDetail(d); void refresh(); }} onOpen={go} onDare={() => start(p)}
                onWater={(on) => { busy.current = on; if (on) stage.current!.work('pour', p.spot); else stage.current!.rest(); }} />
            </>
          ) : grave !== undefined && (
            <div className="stack">
              <h2 className="sr">{old[grave].name}</h2>
              <Stone id={old[grave].name} name={old[grave].name} lines={old[grave].lines} epitaph={old[grave].epitaph} old />
              <p>One of {old.length} projects the gardener started and abandoned in 2026.</p>
              <p>{old[grave].commits} {old[grave].commits === 1 ? 'commit' : 'commits'}. Last words: <q>{old[grave].lastWords}</q></p>
              <div className="row"><a className="btn plain" href={old[grave].url}>See it on GitHub</a><Link className="btn plain" href="/">Walk through my 2026</Link></div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
