import Link from 'next/link';
import { Sprite } from './Sprite';
import { dateOf } from '@/lib/format';
import { kindOf } from '@/lib/roots';
import type { Told } from '@/lib/mine';
import { MONTHS } from '@/lib/yard';
import { monthOf, sizeOf } from '@/lib/year';

const on = (iso: string) => dateOf(Date.parse(iso) / 1000);
const many = (n: number, one: string) => `${n.toLocaleString('en')} ${n === 1 ? one : `${one}s`}`;

/** The same year as the garden, as a page to read. */
export function YearList({ year, garden }: { year: Told; garden: string }) {
  const most = Math.max(1, ...year.months);
  return (
    <ol className="months">
      {MONTHS.map((name, m) => {
        const here = year.projects.filter((p) => monthOf(p) === m);
        return (
          <li key={name}>
            <h2>{name}</h2>
            <p className="bar"><i style={{ width: `${(year.months[m] / most) * 100}%` }} /><span>{many(year.months[m], 'public contribution')}</span></p>
            {year.moments?.[m] && <p className="lede">{year.moments[m]}</p>}
            {here.length > 0 && <ul className="everyone">{here.map((p) => (
              <li key={p.name}>
                <div className="pot"><Sprite art={p.quiet ? { of: 'grave', id: p.name, carved: true, old: true } : { of: 'plant', kind: kindOf(p.name), id: p.name, days: sizeOf(p.commits) }} scale={p.quiet || p.commits < 20 ? 2 : 1} /></div>
                <div>
                  <h3><Link href={`${garden}#${encodeURIComponent(p.name)}`}>{p.name}</Link></h3>
                  {p.about && <p>{p.about}</p>}
                  {year.memories?.[p.name] && <p>{year.memories[p.name]}</p>}
                  {year.epitaphs?.[p.name] && <p><q>{year.epitaphs[p.name]}</q></p>}
                  <p className="note">{on(p.first)} to {on(p.last)}, {many(p.commits, 'commit')}. {p.quiet ? 'Gone quiet' : p.done ? 'Finished' : 'Still growing'}</p>
                </div>
              </li>
            ))}</ul>}
          </li>
        );
      })}
    </ol>
  );
}
