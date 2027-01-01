import { limit, reply, suggest } from '@/lib/server';
export const maxDuration = 30;
export const POST = (req: Request) => reply(async () => { limit(req, 'epitaph', 12); return suggest(await req.json().catch(() => null)); });
