import { getState, reply } from '@/lib/server';
export const dynamic = 'force-dynamic';
/** The garden can be large, so a browser that is up to date gets a short answer. */
export const GET = (req: Request) => reply(async () => {
  const s = await getState();
  return new URL(req.url).searchParams.get('v') === s.version ? { same: true, now: s.now } : s;
});
