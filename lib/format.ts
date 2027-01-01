const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Formats on the player's own clock, so the server and the browser always agree. */
export function dateOf(at: number, tz = 0) {
  const d = new Date((at + tz * 60) * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
export function timeOf(at: number, tz = 0) { return new Date((at + tz * 60) * 1000).toISOString().slice(11, 16); }
export const dayDate = (day: number) => dateOf(day * 86400);
export function left(seconds: number) {
  const m = Math.max(0, Math.floor(seconds / 60)), h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m}m`;
}
/** A stable number from an id, for picking shapes and colours. */
export const seed = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
