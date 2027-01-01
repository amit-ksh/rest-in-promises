'use client';
import { useEffect, useRef, useState } from 'react';
import { dateOf } from '@/lib/format';
import { toRGBA } from '@/lib/pixels';
import { SOIL, drawRoots } from '@/lib/roots';
import type { Mark, Project, Roots } from '@/lib/year';

const on = (iso: string) => dateOf(Date.parse(iso) / 1000);
const many = (n: number, one: string) => `${n.toLocaleString('en')} ${n === 1 ? one : `${one}s`}`;
const TITLE = { first: 'First', last: 'Latest', only: 'One day', busiest: 'Busiest' };

/** A project above the ground, and its history below. */
export function RootsView({ user, p, epitaph }: { user: string; p: Project; epitaph?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null), [roots, setRoots] = useState<Roots | null>(null), [failed, setFailed] = useState('');
  useEffect(() => {
    let live = true; setRoots(null); setFailed('');
    fetch(`/api/roots?user=${encodeURIComponent(user)}&repo=${encodeURIComponent(p.name)}`).then(async (r) => ({ ok: r.ok, d: await r.json() as { roots?: Roots | null; error?: string } }))
      .then(({ ok, d }) => { if (!live) return; if (ok && d.roots) setRoots(d.roots); else setFailed(d.error ?? 'GitHub has no history for this one.'); })
      .catch(() => live && setFailed('The roots did not load. Check your connection and open it again.'));
    return () => { live = false; };
  }, [user, p.name]);
  useEffect(() => {
    const s = drawRoots(p, roots), c = canvas.current!; c.width = s.w; c.height = s.h;
    c.style.width = `${s.w * 2}px`; c.style.height = `${s.h * 2}px`;
    c.getContext('2d')!.putImageData(new ImageData(toRGBA(s), s.w, s.h), 0, 0);
  }, [p, roots]);
  const title = (m: Mark) => (m.is === 'last' && p.quiet ? 'Last words' : m.is === 'last' && p.done ? 'Finish' : m.is && TITLE[m.is]);
  return (
    <div className="roots">
      <canvas ref={canvas} className="sprite" aria-hidden="true" />
      <div className="above" style={{ height: SOIL.sky * 2 - 12 }}>
        <h2 className={p.name.length > 14 ? 'long' : ''}>{p.name}</h2>
        <p>{on(p.first)} to {on(p.last)}</p>
        {epitaph ? <p><q>{epitaph}</q></p> : <p>{p.quiet ? 'Gone quiet' : p.done ? 'Finished' : 'Still growing'}, {many(p.commits, 'commit')}</p>}
      </div>
      <ol aria-label="History, oldest first" style={{ minHeight: SOIL.row * 2 }}>
        {roots?.marks.map((m) => (
          <li key={m.at} style={{ height: SOIL.row * 2 }}>
            <p className="when">{title(m) && <b>{title(m)}</b>} {on(m.at)}, {many(m.commits, 'commit')}</p>
            <p className={`said${m.gap ? ' one' : ''}`}>{m.words}</p>
            {m.gap && <p className="when">After {m.gap} quiet days</p>}
          </li>
        ))}
        {!roots && <li style={{ height: SOIL.row * 2 }}><p className="said" role="status">{failed || 'Digging up the roots…'}</p></li>}
      </ol>
      <p className="depth">{roots ? `${many(p.commits, 'commit')} over ${many(roots.days.length, 'active day')}${roots.partial ? ' or more' : ''}` : ''}</p>
    </div>
  );
}
