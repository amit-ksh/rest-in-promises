import { getPlayer, reply } from '@/lib/server';
export const dynamic = 'force-dynamic';
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => reply(async () => getPlayer((await params).id));
