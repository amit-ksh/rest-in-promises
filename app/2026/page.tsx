import type { Metadata } from 'next';
import Link from 'next/link';
import { Stone } from '@/components/Sprite';
import { dateOf } from '@/lib/format';
import { commits, facts, oldGraves } from '@/lib/mine';

const title = `My 2026: ${oldGraves.length} projects that went quiet`;
export const metadata: Metadata = { title: 'My 2026', description: title, openGraph: { title, images: ['/card/2026'] }, twitter: { card: 'summary_large_image', title, images: ['/card/2026'] } };

export default function Page() {
  return (
    <section className="page green"><div className="wrap">
      <h1>What I buried in 2026</h1>
      <p className="lede">I started {facts.made} public projects in 2026. {oldGraves.length} have gone quiet, taking {commits.toLocaleString('en')} commits with them. They are the old graves by the garden gate.</p>
      <div className="stones">
        {oldGraves.map((r) => (
          <article key={r.name}>
            <Stone id={r.name} name={r.name} lines={r.lines} epitaph={r.epitaph} old />
            <p><a href={r.url}>{r.commits} {r.commits === 1 ? 'commit' : 'commits'}</a>. Last words: <q>{r.lastWords}</q></p>
          </article>
        ))}
      </div>
      <p className="note">Dates, commit counts and last words come from public GitHub history on {dateOf(facts.asOf)}. A project is here if it had no push for {facts.quietDays} days. Times are UTC.</p>
      <p className="more"><Link className="btn" href="/">Plant something for 2027</Link></p>
    </div></section>
  );
}
