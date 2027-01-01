import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { View } from '@/lib/game';
import { carve, moderate } from '@/lib/gemini';

const p = { name: 'Ana', resolution: 'run daily', days: 6 } as View;
const says = (o: object) => Response.json({ steps: [{ type: 'thought', signature: 'x' }, { type: 'model_output', content: [{ type: 'text', text: JSON.stringify(o) }] }] });
let asked: string[], answer: (model: string) => Response;
beforeEach(() => {
  asked = [];
  vi.stubEnv('GEMINI_API_KEY', 'k'); vi.stubEnv('GEMINI_MODEL', 'best'); vi.stubEnv('GEMINI_FAST_MODEL', 'fast');
  vi.spyOn(console, 'warn').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (_: string, init: { body: string }) => { const { model } = JSON.parse(init.body); asked.push(model); return answer(model); });
});
const busy = () => new Response('too many', { status: 429 });
const joke = { serious: false, cause: 'Rain', epitaph: 'Ana ran out of dry days.' };

describe('epitaphs', () => {
  it('uses the best model, then the fast one when it is busy', async () => {
    answer = (m) => (m === 'best' ? busy() : says(joke));
    expect(await carve(p, 'it rained', 0)).toMatchObject({ epitaph: joke.epitaph, by: 'gemini' });
    expect(asked).toEqual(['best', 'fast']);
  });
  it('uses a template when both are busy, but never on a sad excuse', async () => {
    answer = busy;
    expect(await carve(p, 'it rained', 0)).toMatchObject({ serious: false, by: 'template' });
    for (const s of ['my grandmother got very ill', 'I lost my job', 'papa bimar the', 'माँ बीमार थीं']) expect(await carve(p, s, 0)).toMatchObject({ serious: true, cause: 'Life came first' });
  });
  it('throws away links and respects a serious verdict', async () => {
    answer = () => says({ ...joke, epitaph: 'Win big at casino.com' });
    expect((await carve(p, 'x', 0)).by).toBe('template');
    answer = () => says({ ...joke, serious: true });
    expect((await carve(p, 'x', 0)).serious).toBe(true);
  });
});
describe('screening', () => {
  it('asks only the fast model when a text is fine', async () => {
    answer = () => says({ problem: 'none', ok: true });
    expect(await moderate(['Ana', 'run daily'])).toBeNull();
    expect(asked).toEqual(['fast']);
  });
  it('refuses when both models agree', async () => {
    answer = () => says({ problem: 'hate', ok: false });
    expect(await moderate(['Ana', 'something nasty'])).toMatch(/different words/);
    expect(asked).toEqual(['fast', 'best']);
  });
  it('lets the best model overrule a wrong refusal', async () => {
    answer = (m) => says({ problem: 'x', ok: m === 'best' });
    expect(await moderate(['A huge sale on keyboards'])).toBeNull();
  });
});
