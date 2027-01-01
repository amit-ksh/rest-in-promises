import type { Metadata } from 'next';
import { Garden } from '@/components/Garden';
import { oldGraves } from '@/lib/mine';
import { getPlayer, getState } from '@/lib/server';

type Props = { searchParams: Promise<{ from?: string }> };
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { from } = await searchParams, p = typeof from === 'string' ? (await getPlayer(from)).player : null;
  if (!p) return { title: '2027 garden', description: 'One garden for everyone’s 2027 resolutions. Yours grows every day you keep it. Miss a day and it becomes a tombstone.', openGraph: { images: ['/card/home'] } };
  // A dare shared on X shows the plant of whoever sent it.
  const title = `${p.name} dares you to outlast them`, description = 'Plant a 2027 resolution next to theirs. Miss a day and it becomes a tombstone.', images = [`/card/${p.id}?v=${p.alive ? p.days : 'd'}`];
  return { title, description, openGraph: { title, description, images }, twitter: { card: 'summary_large_image', title, description, images } };
}
export default async function Page({ searchParams }: Props) {
  const { from } = await searchParams;
  const [state, inviter] = await Promise.all([getState(), typeof from === 'string' ? getPlayer(from) : null]);
  return <Garden first={state} focus={null} inviter={inviter?.player ?? null} old={oldGraves} />;
}
