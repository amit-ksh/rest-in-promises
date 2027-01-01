import type { Metadata } from 'next';
import Link from 'next/link';
import { Sprite } from '@/components/Sprite';
import { artOf } from '@/lib/art';
import { days, wiltOf, type View } from '@/lib/game';
import { dateOf } from '@/lib/format';
import { getState } from '@/lib/server';

export const metadata: Metadata = { title: 'Everyone in the garden' };
export const dynamic = 'force-dynamic';

const Row = ({ p, now }: { p: View; now: number }) => (
  <li>
    <div className="pot"><Sprite art={artOf(p, p.alive ? wiltOf(p, now) : 0)} scale={p.alive && p.days < 8 ? 2 : 1} /></div>
    <div>
      <h3><Link href={`/p/${p.id}`}>{p.name}</Link></h3>
      <p>{p.resolution ?? 'A secret resolution'}</p>
      {p.alive ? p.note && <p><q>{p.note.text}</q></p> : p.epitaph && <p><q>{p.epitaph}</q></p>}
      <p className="note">{p.alive ? `Day ${p.days}${p.watered ? '' : ', not watered yet'}` : `${p.quit ? 'Quit' : 'Died'} ${dateOf(p.diedAt!, p.tz)} after ${days(p.days)}`}{p.handle && <>. <a href={`https://x.com/${p.handle}`} rel="noopener nofollow ugc">@{p.handle} on X</a></>}</p>
    </div>
  </li>
);

export default async function Page() {
  const s = await getState(), living = s.plants.filter((p) => p.alive), graves = s.plants.filter((p) => !p.alive);
  return (
    <section className="page"><div className="wrap">
      <h1>Everyone in the garden</h1>
      <h2>{s.alive} alive</h2>
      {living.length ? <ul className="everyone">{living.map((p) => <Row key={p.id} p={p} now={s.now} />)}</ul> : <p>Nobody has planted yet. The soil is good.</p>}
      <h2>{s.dead} dead</h2>
      {graves.length ? <ul className="everyone">{graves.map((p) => <Row key={p.id} p={p} now={s.now} />)}</ul> : <p>No tombstones yet. Give it until the second Friday of January.</p>}
      {s.total > s.plants.length && <p>Showing the first {s.plants.length} of {s.total}.</p>}
      <p className="more"><Link className="btn" href="/garden">Walk in the garden</Link></p>
    </div></section>
  );
}
