'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Told } from '@/lib/mine';
import { MONTHS } from '@/lib/yard';
import { tally } from '@/lib/year';
import { Connect } from './Connect';
import { RootsView } from './Roots';
import { Sprite } from './Sprite';
import { YearStage } from './yearstage';

const many = (n: number, one: string) => `${n.toLocaleString('en')} ${n === 1 ? one : `${one}s`}`;

export function YearGarden({ year, home }: { year: Told; home?: boolean }) {
  const router = useRouter(), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<YearStage>(null), panel = useRef<HTMLElement>(null);
  const [intro, setIntro] = useState(true), [open, setOpen] = useState<number>(), [month, setMonth] = useState(-1), [grow, setGrow] = useState(false), [copied, setCopied] = useState(false);
  const { projects } = year, { dead, done, alive } = tally(projects), p = open === undefined ? undefined : projects[open], list = home ? '/2026' : `/u/${year.user}/list`;

  const show = useCallback((i?: number) => {
    setOpen(i); setGrow(false); if (i !== undefined) setIntro(false);
    history.replaceState(null, '', i === undefined ? location.pathname + location.search : `#${encodeURIComponent(projects[i].name)}`);
  }, [projects]);
  useEffect(() => {
    const g = new YearStage(canvas.current!, year, { project: show, gate: () => router.push('/garden'), ground: () => show(), touched: () => setIntro(false), month: setMonth }, year.moments);
    const hour = new URLSearchParams(location.search).get('hour'); if (hour) g.hour = Number(hour);
    stage.current = g; (window as unknown as { garden: YearStage }).garden = g;
    const name = decodeURIComponent(location.hash.slice(1)), i = name ? projects.findIndex((q) => q.name === name) : -1; if (i >= 0) show(i);
    return () => g.destroy();
  }, [year, projects, router, show]);
  useEffect(() => { stage.current!.select(open); }, [open]);
  const side = !!p || grow;
  useEffect(() => {
    const fit = () => { const r = side ? panel.current?.getBoundingClientRect() : undefined; stage.current!.inset = r ? (innerWidth > 760 ? { right: r.width + 24, bottom: 0 } : { right: 0, bottom: innerHeight - r.top }) : { right: 0, bottom: 0 }; };
    fit(); const o = new ResizeObserver(fit); if (panel.current) o.observe(panel.current);
    if (side) panel.current?.focus({ preventScroll: true });
    return () => o.disconnect();
  }, [side, open]);
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') show(); }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc); }, [show]);

  const walk = () => { show(); setIntro(false); canvas.current!.focus(); stage.current!.stroll(); };
  const link = () => `${location.origin}${home ? '' : `/u/${year.user}`}`;
  const says = `${many(projects.length, 'project')} started in 2026. ${dead} dead, ${done ? `${done} finished, ` : ''}${alive} still growing. Walk through ${home ? 'my year' : `the year of ${year.user}`} as a garden:`;
  const post = () => window.open(`https://x.com/intent/post?text=${encodeURIComponent(says)}&url=${encodeURIComponent(link())}`, '_blank', 'noopener');
  const copy = () => navigator.clipboard.writeText(link()).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); }).catch(() => {});
  const share = <><button className="btn plain" onClick={post}>Share on X</button><button className="btn plain" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button></>;
  const said = year.moments?.[month], begun = month >= 0 && month < 12 ? projects.filter((q) => new Date(Math.max(Date.parse(q.first), Date.UTC(2026, 0, 1))).getUTCMonth() === month).length : 0;

  return (
    <div className="garden">
      <canvas ref={canvas} tabIndex={0} role="img" aria-label={`A garden of 2026. ${alive} projects still growing, ${done} finished, ${dead} dead. Use the arrow keys to walk and Enter to dig, or open the list.`} />
      {intro && (
        <section className="intro">
          <h1 className={!home && year.user.length > 11 ? 'small' : ''}>{home ? 'Rest in Promises' : year.user}</h1>
          <div className="paper stack">
            {home ? <p className="lede">My 2026, as a garden. I started {many(projects.length, 'project')}. {dead} are buried here, {done} are finished, and {alive} are still growing. Click any of them to see its roots.</p>
              : <p className="lede">{projects.length ? <>{many(projects.length, 'public project')} started in 2026. {dead} {dead === 1 ? 'is' : 'are'} dead{done ? `, ${done} ${done === 1 ? 'is' : 'are'} finished,` : ''} and {alive} {alive === 1 ? 'is' : 'are'} still growing. Click any of them to see its roots.</> : <>No public projects started on GitHub in 2026. Maybe it was all private, or maybe it was a good year to rest.</>}</p>}
            <div className="row"><button className="btn" onClick={walk}>Walk the year</button>{home ? <button className="btn plain" onClick={() => { setIntro(false); show(); setGrow(true); }}>Grow yours from GitHub</button> : share}</div>
          </div>
        </section>
      )}
      {!intro && !side && month >= 0 && (month < 12 || said) && (
        <div className={`month paper${said ? ' told' : ''}`} aria-live="polite">
          <h2>{MONTHS[month] ?? 'Next year'}</h2>
          {month < 12 && <p>{many(year.months[month], 'public contribution')}{begun ? `, ${many(begun, 'project')} started` : ''}</p>}
          {said && <p className="lede">{said}</p>}
        </div>
      )}
      <div className="hud">
        <Link href={list} className="tally" aria-label={`${alive} growing, ${done} finished, ${dead} dead. See the list`}>
          <span><Sprite art={{ of: 'plant', kind: 'oak', id: 'hud', days: 1 }} scale={2} /><b>{alive}</b> growing</span>
          {done > 0 && <span className="done"><b>{done}</b> finished</span>}
          <span><Sprite art={{ of: 'grave', id: 'hud', carved: true }} scale={1} /><b>{dead}</b> dead</span>
        </Link>
        {!intro && !side && <><button className="btn" onClick={() => { show(); setGrow(true); }}>{home ? 'Grow yours' : 'Share, or grow yours'}</button><button className="btn plain again" onClick={walk}>Walk the year</button></>}
      </div>
      {side && (
        <aside className={`panel paper${p ? ' dig' : ''}`} ref={panel} tabIndex={-1} aria-label={p ? `${p.name}, and its roots` : 'Grow your own'}>
          <button className="close" onClick={() => show()} aria-label="Close">×</button>
          {p ? (
            <>
              <RootsView key={p.name} user={year.user} p={p} epitaph={year.epitaphs?.[p.name]} />
              <div className="stack after">
                {year.memories?.[p.name] && <p className="vow">{year.memories[p.name]}</p>}
                {p.about && <p>{p.about}</p>}
                <div className="row"><a className="btn plain" href={p.url} rel="noopener">See it on GitHub</a><button className="btn plain" onClick={() => show((open! + 1) % projects.length)}>Next one</button></div>
              </div>
            </>
          ) : (
            <div className="stack">
              {!home && <><h2>Share this garden</h2><div className="row">{share}</div></>}
              <h2>Grow your own 2026</h2>
              <p>Every project you started becomes a plant, and the ones you dropped become graves. You get a link to share.</p>
              <Connect />
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
