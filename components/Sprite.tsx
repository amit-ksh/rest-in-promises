'use client';
import { useEffect, useRef } from 'react';
import type { Art } from '@/lib/art';
import * as P from '@/lib/pixels';

function draw(a: Art): P.Sheet {
  const k = P.hash(a.id);
  if (a.of === 'plant') return P.plant(a.kind, k, Math.min(a.days, 70), a.wilt ?? 0);
  return a.of === 'grave' ? P.grave(k, { carved: a.carved, old: a.old, fresh: !a.old }) : P.stone(k, 60, 74, { plain: true, old: a.old });
}
/** Cuts away the empty edges, so small twigs are not lost in a big empty square. */
export function trim(s: P.Sheet): P.Sheet {
  let x0 = s.w, y0 = s.h, x1 = 0, y1 = 0;
  s.px.forEach((c, i) => { if (c) { const x = i % s.w, y = Math.floor(i / s.w); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
  return new P.Px(x1 - x0 + 1, y1 - y0 + 1).stamp(s, -x0, -y0);
}
/** One sprite on the page. With `scale` it is drawn in whole pixels, otherwise it fills its box. */
export function Sprite({ art, scale }: { art: Art; scale?: number }) {
  const ref = useRef<HTMLCanvasElement>(null), key = JSON.stringify(art);
  useEffect(() => {
    const c = ref.current!, s = trim(draw(JSON.parse(key) as Art));
    c.width = s.w; c.height = s.h;
    if (scale) { c.style.width = `${s.w * scale}px`; c.style.height = `${s.h * scale}px`; }
    c.getContext('2d')!.putImageData(new ImageData(P.toRGBA(s), s.w, s.h), 0, 0);
  }, [key, scale]);
  return <canvas ref={ref} width={60} height={74} className="sprite" aria-hidden="true" />;
}

/** A tombstone large enough to read. */
export function Stone({ id, name, lines, epitaph, old }: { id: string; name: string; lines: string; epitaph?: string; old?: boolean }) {
  return (
    <div className="stone">
      <Sprite art={{ of: 'stone', id, old }} />
      <div className="carving">
        <b className={[...name].length > 12 ? 'small' : ''}>{name}</b>
        <span>{lines}</span>
        {epitaph && <q className={epitaph.length > 90 ? 'long' : ''}>{epitaph}</q>}
      </div>
    </div>
  );
}
