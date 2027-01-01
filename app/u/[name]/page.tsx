import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { Connect } from '@/components/Connect';
import { YearGarden } from '@/components/YearGarden';
import { getYear } from '@/lib/gardens';
import { Trouble } from '@/lib/ledger';
import { tally, type Year } from '@/lib/year';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ name: string }> };
// The tags and the page both need it, so each visit asks GitHub once.
const find = cache(async (name: string): Promise<{ year?: Year | null; error?: string }> => { try { return { year: await getYear(name) }; } catch (e) { if (e instanceof Trouble) return { error: e.message }; throw e; } });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { year } = await find((await params).name);
  if (!year) return { title: 'No such garden', robots: { index: false } };
  const { dead, done, alive } = tally(year.projects), title = `The 2026 garden of ${year.user}`, description = `${year.projects.length} projects started. ${dead} went quiet, ${done ? `${done} finished, ` : ''}${alive} still growing.`, images = [`/card/gh-${year.user.toLowerCase()}`];
  // Made by typing a name, so search engines are asked to leave it out.
  return { title, description, robots: { index: false }, openGraph: { title, description, images }, twitter: { card: 'summary_large_image', title, description, images } };
}
export default async function Page({ params }: Props) {
  const { year, error } = await find((await params).name);
  if (error) return <section className="page"><div className="wrap prose stack"><h1>The soil is frozen</h1><p>{error}</p><Connect label="Try again" /><p><Link className="btn plain" href="/">See my garden instead</Link></p></div></section>;
  if (!year) notFound();
  return <YearGarden key={year.user} year={year} />;
}
