import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { YearGarden } from '@/components/YearGarden';
import { mine, quiet } from '@/lib/mine';

const title = 'Rest in Promises: my 2026, as a garden', description = `I started ${mine.projects.length} projects in 2026. ${quiet.length} are buried here, and the rest are finished or still growing. Walk through my year, or grow your own from GitHub.`, images = ['/card/2026'];
export const metadata: Metadata = { title: { absolute: title }, description, openGraph: { title, description, images }, twitter: { card: 'summary_large_image', title, description, images } };

type Props = { searchParams: Promise<{ from?: string }> };
export default async function Page({ searchParams }: Props) {
  const { from } = await searchParams;
  // Dares shared before the shared garden moved still work.
  if (typeof from === 'string') redirect(`/garden?from=${encodeURIComponent(from)}`);
  return <YearGarden year={mine} home />;
}
