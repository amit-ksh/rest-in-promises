import { getRoots } from '@/lib/gardens';
import { limit, reply } from '@/lib/server';
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => reply(async () => {
  const q = new URL(req.url).searchParams; limit(req, 'roots', 150);
  return { roots: await getRoots(q.get('user') ?? '', q.get('repo') ?? '') };
});
