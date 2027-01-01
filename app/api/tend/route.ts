import { sha256 } from '@noble/hashes/sha2.js';
import { limit, reply, tend } from '@/lib/server';
export const maxDuration = 60;
/** The site's own timer sends a key made from the sponsor's, so there is no extra secret to set. See worker.js. */
const isTimer = (req: Request) => { const s = process.env.SPONSOR_SECRET_KEY; return !!s && req.headers.get('x-tend') === Buffer.from(sha256(new TextEncoder().encode(`tend ${s}`))).toString('hex'); };
export const POST = (req: Request) => reply(async () => {
  if (isTimer(req)) return tend();
  limit(req, 'tend', 20);
  const { id } = ((await req.json().catch(() => null)) ?? {}) as { id?: unknown };
  return typeof id === 'string' && id ? tend(id) : { thirsty: 0, watered: [] };
});
