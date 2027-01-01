import { act, limit, reply } from '@/lib/server';
export const maxDuration = 60;
export const POST = (req: Request) => reply(async () => { limit(req, 'act', 20); return act(await req.json().catch(() => null)); });
