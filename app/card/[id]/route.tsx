import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import { days, quittersDay, type View } from '@/lib/game';
import { blight } from '@/lib/ground';
import { commits, quiet } from '@/lib/mine';
import * as P from '@/lib/pixels';
import { dataUrl } from '@/lib/png';
import { getPlayer, getState } from '@/lib/server';

let type: Promise<Buffer> | undefined;

type Star = { of: 'plant'; p: Pick<View, 'id' | 'kind' | 'days'> } | { of: 'grave'; id: string; old?: boolean };
type Card = { title: string; line: string; foot: string; star: Star };

/** The image renderer cannot join letters in these scripts, and a misspelt name is worse than none. */
const JOINED = /[\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Gurmukhi}\p{Script=Gujarati}\p{Script=Oriya}\p{Script=Tamil}\p{Script=Telugu}\p{Script=Kannada}\p{Script=Malayalam}\p{Script=Sinhala}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Thai}\p{Script=Lao}]/u;
const safe = (s: string | undefined, instead: string) => (!s || JOINED.test(s) ? instead : s);

async function cardFor(id: string): Promise<Card | null> {
  if (id === 'home') {
    const { alive, dead } = await getState();
    return { title: 'Dead by Quitter’s Day', line: 'One garden for everyone’s 2027 resolutions. Miss a day and yours becomes a tombstone.', foot: alive + dead > 9 ? `${alive} alive, ${dead} dead` : `Quitter’s Day is ${quittersDay(2027)} January`, star: { of: 'plant', p: { id: 'home', kind: 'cherry', days: 24 } } };
  }
  if (id === '2026') return { title: 'What I buried in 2026', line: `${quiet.length} projects and ${commits.toLocaleString('en')} commits, gone quiet.`, foot: 'Dead by Quitter’s Day', star: { of: 'grave', id: 'daily-peak', old: true } };
  const { player: p } = await getPlayer(id);
  if (!p) return null;
  if (p.alive) return { title: `${safe(p.name, 'Somebody')}, day ${p.days}`, line: safe(p.resolution && `“${p.resolution}”`, p.resolution ? 'One resolution, watered every day.' : 'A secret resolution, still alive.'), foot: 'Can you outlast them?', star: { of: 'plant', p } };
  return { title: `Here lies ${safe(p.name, 'a resolution')}`, line: safe(p.epitaph && `“${p.epitaph}”`, p.epitaph ? 'Read the epitaph on the grave.' : 'No excuse given yet.'), foot: `It lasted ${days(p.days)}. Can you do better?`, star: { of: 'grave', id: p.id } };
}

/** A corner of the garden, 300 by 158 pixels, with one plant or grave made large. */
function scene(star: Star): string {
  const s = new P.Px(300, 158), seed = P.hash(star.of === 'plant' ? star.p.id : star.id);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const n = P.blobs(x, y, 13, 1) * 0.7 + P.blobs(x, y, 5, 2) * 0.3; s.set(x, y, [0x4f9349, 0x5ba14c, 0x68ae52, 0x79bd5c][n > 0.66 ? 3 : n > 0.5 ? 2 : n > 0.3 ? 1 : 0]); }
  for (let i = 0; i < 9; i++) s.stamp(P.plant(P.KINDS[(seed + i) % 4], seed + i * 77, 30 + (i % 3) * 9, 0, false), i * 36 - 30, (i % 2) * 5 - 40);
  for (let x = 0; x < 300; x += 16) s.stamp(P.fence(), x, 28);
  for (const [i, x] of [22, 64, 108, 152, 282].entries()) { if (i % 3 === 1) s.stamp(P.grave(seed + i * 31, { old: true, carved: true }), x - 20, 122 - (i % 2) * 8); else s.stamp(P.plant(P.KINDS[(seed + i * 2) % 6], seed + i, 1 + ((seed + i * 3) % 6), 0), x - 36, 78 - (i % 2) * 6); }
  if (star.of === 'grave') s.stamp(blight(seed), 196, 124);
  return dataUrl(s, 4);
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const c = await cardFor((await params).id);
  if (!c) return new Response('Not found', { status: 404 });
  const jersey = await (type ??= readFile(join(process.cwd(), 'assets', 'jersey-20.ttf')));
  const ink = '#2a1d2b', long = [...c.title].length;
  const big = c.star.of === 'plant' ? { s: P.plant(c.star.p.kind, P.hash(c.star.p.id), Math.min(c.star.p.days, 70), 0), k: c.star.p.days > 12 ? 6 : 8 } : { s: P.grave(P.hash(c.star.id), { carved: true, old: c.star.old, fresh: !c.star.old }), k: 10 };
  const w = big.s.w * big.k, h = big.s.h * big.k;
  return new ImageResponse(
    <div style={{ width: 1200, height: 630, display: 'flex', position: 'relative', fontFamily: 'Jersey', color: ink }}>
      <img src={scene(c.star)} width={1200} height={632} style={{ position: 'absolute', left: 0, top: 0 }} />
      <img src={dataUrl(big.s, big.k)} width={w} height={h} style={{ position: 'absolute', left: 950 - w / 2, top: 590 - h }} />
      <div style={{ position: 'absolute', left: 48, top: 60, width: 630, minHeight: 400, display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#fff8ea', border: `8px solid ${ink}`, padding: '28px 36px' }}>
        <div style={{ fontSize: long > 26 ? 84 : long > 16 ? 108 : 132, lineHeight: 0.84 }}>{c.title}</div>
        <div style={{ fontSize: c.line.length > 90 ? 38 : 44, lineHeight: 1.1, marginTop: 24 }}>{c.line}</div>
      </div>
      <div style={{ position: 'absolute', left: 48, bottom: 52, display: 'flex', background: ink, color: '#fff8f0', fontSize: 38, padding: '12px 22px' }}>{c.foot}</div>
    </div>,
    {
      width: 1200, height: 630, headers: { 'cache-control': 'public, max-age=60, s-maxage=300' },
      fonts: [{ name: 'Jersey', data: jersey, weight: 400 }],
    },
  );
}
