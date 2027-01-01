import { card, safe } from '@/lib/cardart';
import { days, quittersDay, type View } from '@/lib/game';
import { blight } from '@/lib/ground';
import { commits, quiet } from '@/lib/mine';
import * as P from '@/lib/pixels';
import { getPlayer, getState } from '@/lib/server';

type Star = { of: 'plant'; p: Pick<View, 'id' | 'kind' | 'days'> } | { of: 'grave'; id: string; old?: boolean };
type Card = { title: string; line: string; foot: string; star: Star };

async function cardFor(id: string): Promise<Card | null> {
  if (id === 'home') {
    const { alive, dead } = await getState();
    return { title: 'Rest in Promises', line: 'Keep your resolution and it grows. Miss a day and it dies.', foot: alive + dead > 9 ? `${alive} alive, ${dead} dead` : `Quitter’s Day is ${quittersDay(2027)} January`, star: { of: 'plant', p: { id: 'home', kind: 'cherry', days: 24 } } };
  }
  if (id === '2026') return { title: 'What I buried in 2026', line: `${quiet.length} projects and ${commits.toLocaleString('en')} commits, gone quiet.`, foot: 'Rest in Promises', star: { of: 'grave', id: 'daily-peak', old: true } };
  const { player: p } = await getPlayer(id);
  if (!p) return null;
  if (p.alive) return { title: `${safe(p.name, 'Somebody')}, day\u00a0${p.days}`, line: safe(p.resolution && `“${p.resolution}”`, p.resolution ? 'One resolution, watered every day.' : 'A secret resolution, still alive.'), foot: 'Can you outlast them?', star: { of: 'plant', p } };
  return { title: `Here lies ${safe(p.name, 'a resolution')}`, line: safe(p.epitaph && `“${p.epitaph}”`, p.epitaph ? 'Read the epitaph on the grave.' : 'No excuse given yet.'), foot: `${days(p.days)}. Can you do better?`, star: { of: 'grave', id: p.id } };
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await cardFor((await params).id);
  if (!c) return new Response('Not found', { status: 404 });
  const seed = P.hash(c.star.of === 'plant' ? c.star.p.id : c.star.id);
  const star = c.star.of === 'plant' ? { sheet: P.plant(c.star.p.kind, seed, Math.min(c.star.p.days, 70), 0), size: c.star.p.days > 12 ? 6 : 8 }
    : { sheet: P.grave(seed, { carved: true, old: c.star.old, fresh: !c.star.old }), size: 10, under: blight(seed) };
  return new Response(new Uint8Array(card(c.title, c.line, c.foot, star, seed)), { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=60, s-maxage=300' } });
}
