import type { Metadata } from 'next';
import Link from 'next/link';
import { YearList } from '@/components/YearList';
import { dateOf } from '@/lib/format';
import { asOf, mine, notes, quiet } from '@/lib/mine';
import { QUIET_DAYS, tally } from '@/lib/year';

const { dead, done, alive } = tally(mine.projects);

const title = `My 2026: ${mine.projects.length} projects, ${quiet.length} graves`, images = ['/card/2026'];
export const metadata: Metadata = { title: 'My 2026', description: title, openGraph: { title, images }, twitter: { card: 'summary_large_image', title, images } };

export default function Page() {
  return (
    <section className="page"><div className="wrap">
      <h1>My 2026</h1>
      <p className="lede">I started {mine.projects.length} public projects. {dead} are dead, {done} are finished, and {alive} are still growing.</p>
      <dl className="notes">{notes.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <YearList year={mine} garden="/" />
      <p className="note">Dates, commits and contributions come from public GitHub history on {dateOf(asOf)}. Private work is not counted. A project is dead if it was archived, or if nothing was pushed in the last {QUIET_DAYS} days of the year, unless I finished it. Times are UTC.</p>
      <p className="more row"><Link className="btn" href="/">Walk in this garden</Link><Link className="btn plain" href="/garden">Plant something for 2027</Link></p>
    </div></section>
  );
}
