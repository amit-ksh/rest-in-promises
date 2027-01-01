/** Which sprite to draw, as plain data that the server can pass to the browser. */
import type { View } from './game';
import type { Kind, Wilt } from './pixels';

export type Art = { of: 'plant'; kind: Kind; id: string; days: number; wilt?: Wilt } | { of: 'grave'; id: string; carved?: boolean; old?: boolean } | { of: 'stone'; id: string; old?: boolean };
export const artOf = (p: View, wilt: Wilt = 0): Art => (p.alive ? { of: 'plant', kind: p.kind, id: p.id, days: p.days, wilt } : { of: 'grave', id: p.id, carved: !!p.epitaph });
