import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Garden } from '@/components/Garden';
import { days } from '@/lib/game';
import { oldGraves } from '@/lib/mine';
import { getPlayer, getState } from '@/lib/server';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { player: p } = await getPlayer((await params).id);
  if (!p) return { title: 'No such plant' };
  const title = p.alive ? `${p.name} is alive on day ${p.days}` : `Here lies ${p.name}, ${days(p.days)}`;
  const description = p.alive ? `${p.resolution ? `“${p.resolution}”` : 'A secret resolution'}. Think you can outlast them?` : p.epitaph ?? 'No excuse given yet.';
  // The number changes when the picture does, so X fetches a fresh one.
  const images = [`/card/${p.id}?v=${p.alive ? p.days : p.epitaph ? 'x' : 'd'}`];
  return { title, description, openGraph: { title, description, images }, twitter: { card: 'summary_large_image', title, description, images } };
}
export default async function Page({ params }: Props) {
  const [{ player }, state] = await Promise.all([getPlayer((await params).id), getState()]);
  if (!player) notFound();
  return <Garden first={state} focus={player} inviter={null} old={oldGraves} />;
}
