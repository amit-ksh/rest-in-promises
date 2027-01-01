import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { YearList } from '@/components/YearList';
import { getYear } from '@/lib/gardens';
import { Trouble } from '@/lib/ledger';

export const metadata: Metadata = { title: 'A 2026 garden, as a list', robots: { index: false } };
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ name: string }> }) {
  const year = await getYear((await params).name).catch((e) => { if (e instanceof Trouble) return null; throw e; });
  if (!year) notFound();
  return (
    <section className="page"><div className="wrap">
      <h1>{year.user}</h1>
      <p className="lede">{year.projects.length} public projects started in 2026.{year.more ? ` These are the busiest. ${year.more} more did not fit.` : ''}</p>
      <YearList year={year} garden={`/u/${year.user}`} />
      <p className="note">From public GitHub history. Private work is not counted.</p>
      <p className="more"><Link className="btn" href={`/u/${year.user}`}>Walk in this garden</Link></p>
    </div></section>
  );
}
