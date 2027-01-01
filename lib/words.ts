/** Everything here ends up public and permanent, so check it before it is signed. */
import { LIMITS } from './game';

export const tidy = (s: unknown) =>
  (typeof s === 'string' ? s : '').normalize('NFC').replace(/[\p{Cc}\p{Zl}\p{Zp}\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/gu, ' ').replace(/\s+/g, ' ').trim();
export const clip = (s: string, max: number) => [...s].slice(0, max).join('').trim();

const RUDE = /\b(n[i1]gg(?:er|a)s?|f[a4]gg?[o0]ts?|k[i1]kes?|ch[i1]nks?|sp[i1]cs?|tr[a4]nn(?:y|ies)|r[e3]tards?|rap(?:e|ist)s?|c[u*]nts?)\b/i;
export const rude = (s: string) => RUDE.test(s);
const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|xyz|app|dev|gg|me|co|in|ru|fun|link|site|online|shop)\b/i;

export function objection(s: string): string | null {
  if (/@/.test(s)) return 'Leave out handles and email addresses. This is public forever.';
  if (LINK.test(s)) return 'Leave out links.';
  if ((s.match(/\d/g) ?? []).length >= 8) return 'Leave out phone numbers and other long numbers.';
  if (RUDE.test(s)) return 'Pick kinder words.';
  return null;
}

/** Some excuses are not funny. Those get no joke. */
export const SERIOUS = /suicid|kill(?:ing)? my ?self|self.?harm|end my life|want to die|cancer|funeral|passed away|miscarr|\b(?:died|death|hospital|surgery|depress(?:ed|ion)|abus(?:e|ed|ive))\b/i;
/** Wider, for when Gemini cannot judge the tone. */
export const MAYBE_SERIOUS = /\b(?:ill|illness|sick|dying|dead|dies|grief|griev\w*|injur\w*|accident|broke my|emergency|diagnos\w*|anxi\w*|panic|divorce\w*|laid off|lost my|miss(?:ing)? (?:him|her|them)|bimaa?r|beemar|maut|guzar)\b|बीमार|मौत|अस्पताल|निधन|गुज़र|दुर्घटना/iu;

const TEMPLATES = [
  (n: string, d: string) => `Here lies ${n}. ${d} of glory, then a comfortable chair.`,
  (n: string, d: string) => `${n} lasted ${d}. The resolution is survived by its excuses.`,
  (n: string, d: string) => `${d} strong. ${n} has gone to a better sofa.`,
  (n: string, d: string) => `In loving memory of ${n}'s good intentions, aged ${d}.`,
];
export function templateEpitaph(name: string, daysKept: string, turn = 0) {
  return clip(TEMPLATES[turn % TEMPLATES.length](name, daysKept), LIMITS.epitaph);
}
