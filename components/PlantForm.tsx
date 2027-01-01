'use client';
import { useState, type FormEvent } from 'react';
import { LIMITS, handle as isHandle, isLink, type Detail, type View } from '@/lib/game';
import { forgetKeys, freshKeys, saveKeys, send, useKeyText as restoreKey } from '@/lib/client';
import { KINDS, type Kind } from '@/lib/pixels';
import { seal } from '@/lib/seal';
import { tidy } from '@/lib/words';
import { Sprite } from './Sprite';

const NAMES: Record<Kind, string> = { oak: 'Oak', cherry: 'Cherry', maple: 'Maple', pine: 'Pine', sunflower: 'Sunflower', cactus: 'Cactus' };
/** Takes "@name", "name" or a link to a profile. */
export const cleanHandle = (s: unknown) => tidy(s).replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');

/** Takes "name", "name/repo" or a link to either. */
export const cleanLink = (s: unknown) => tidy(s).replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^@/, '').split(/[?#]/)[0].split('/').filter(Boolean).slice(0, 2).join('/').replace(/\.git$/, '');

export function PlantForm({ spot, inviter, practice, onBusy, onDone }: { spot: number; inviter: View | null; practice: boolean; onBusy(busy: boolean): void; onDone(d: Detail): void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hide, setHide] = useState(false);
  const [kind, setKind] = useState<Kind>('oak');

  async function join(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), r = tidy(f.get('resolution')), x = cleanHandle(f.get('handle')), g = cleanLink(f.get('github')), k = freshKeys();
    if (x && !isHandle(x)) return setError('That is not a handle on X. Use letters, numbers and _ only.');
    if (g && !isLink(g)) return setError('That is not a GitHub name or repository.');
    setBusy(true); setError(''); onBusy(true);
    try {
      // Saved first, so a slow confirmation can never strand a plant without its key.
      saveKeys(k);
      const d = await send({
        t: 'j', p: k.id, n: tidy(f.get('name')), ...(hide ? {} : { r }), z: -new Date().getTimezoneOffset(),
        ...(inviter ? { b: inviter.id } : {}), s: spot, k: KINDS.indexOf(kind), ...(x ? { x } : {}), ...(hide ? { q: seal(r, k.secret) } : {}), ...(g ? { g } : {}),
      }, k);
      onBusy(false); onDone(d);
    } catch (err) {
      const text = (err as Error).message;
      if (!/Solana|connection/.test(text)) forgetKeys();
      setError(text); setBusy(false); onBusy(false);
    }
  }
  return (
    <form onSubmit={join} className="stack">
      <h2>{inviter ? `Outlast ${inviter.name}` : 'Plant your resolution'}</h2>
      {inviter && <p>{inviter.alive ? `${inviter.name} is on day ${inviter.days} and thinks you will die first.` : `${inviter.name} is already dead. You can hardly do worse.`}</p>}
      <label htmlFor="resolution">In 2027 I will</label>
      <input id="resolution" name="resolution" required maxLength={LIMITS.resolution} autoComplete="off" placeholder="read ten pages a day" />
      <label className="check"><input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} /> <span>Hide my resolution from others</span></label>
      {hide && <p className="note">It is locked in your browser before it is sent, so nobody else can read it, including us. You can reveal it later.</p>}
      <fieldset className="kinds">
        <legend>Grow it as</legend>
        {KINDS.map((k) => (
          <label key={k} className={k === kind ? 'on' : ''}>
            <input type="radio" name="kind" value={k} checked={k === kind} onChange={() => setKind(k)} />
            <Sprite art={{ of: 'plant', kind: k, id: 'sample', days: 12 }} scale={1} /><span>{NAMES[k]}</span>
          </label>
        ))}
      </fieldset>
      <label htmlFor="name">Nickname</label>
      <input id="name" name="name" required maxLength={LIMITS.name} autoComplete="off" placeholder="Night Owl" />
      <label htmlFor="handle">Your X handle, if you want it shown</label>
      <input id="handle" name="handle" maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="@nightowl" />
      <label htmlFor="github">GitHub name or repo, to water it for you</label>
      <input id="github" name="github" maxLength={180} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="octocat or octocat/my-app" />
      <p className="note">Optional. Any public push that day waters your plant, so you do not have to come back.</p>
      <p role="alert" className="error">{error}</p>
      <button className="btn" disabled={busy}>{busy ? 'Planting…' : 'Plant it here'}</button>
      <p className="note">{practice ? 'Practice mode: this stays on this computer.' : `${hide ? 'Your nickname goes' : 'Your nickname and resolution go'} on Solana, where ${hide ? 'it is' : 'they are'} public and cannot be deleted.`}</p>
    </form>
  );
}

export function Restore({ onDone }: { onDone(id: string): void }) {
  const [error, setError] = useState('');
  return (
    <details>
      <summary>Already planted on another device?</summary>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); try { onDone(restoreKey(String(new FormData(e.currentTarget).get('key'))).id); } catch { setError('That key does not work. Copy the whole thing.'); } }}>
        <label htmlFor="key">Your plant key</label>
        <input id="key" name="key" required autoComplete="off" spellCheck={false} />
        <p role="alert" className="error">{error}</p>
        <button className="btn plain">Find my plant</button>
      </form>
    </details>
  );
}
