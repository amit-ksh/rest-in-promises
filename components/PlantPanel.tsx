'use client';
import { useRef, useState, type FormEvent } from 'react';
import { GRACE, LIMITS, days, handle as isHandle, isLink, wiltOf, type Detail, type Payload, type View } from '@/lib/game';
import { askEpitaph, forgetKeys, keyText, postOnX, send, tend } from '@/lib/client';
import type { Keys } from '@/lib/codec';
import { artOf } from '@/lib/art';
import { dateOf, dayDate, left, timeOf } from '@/lib/format';
import type { Carving } from '@/lib/gemini';
import { sealKey, unseal } from '@/lib/seal';
import { tidy } from '@/lib/words';
import bs58 from 'bs58';
import { cleanHandle, cleanLink } from './PlantForm';
import { Sprite, Stone } from './Sprite';

type Props = {
  p: View; detail?: Detail; now: number; cluster: string; keys: Keys | null;
  onChange(d: Detail): void; onWater(on: boolean): void; onOpen(id: string): void; onDare(): void;
};
const MOOD = ['Watered today.', 'Thirsty', 'Starting to die', 'Nearly dead'];

export function PlantPanel({ p, detail, now, cluster, keys, onChange, onWater, onOpen, onDare }: Props) {
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [copied, setCopied] = useState('');
  const [quitting, setQuitting] = useState(false), [draft, setDraft] = useState<Carving | null>(null), [sure, setSure] = useState(false);
  const turn = useRef(0), mine = keys?.id === p.id, wilt = wiltOf(p, now);
  const secret = !p.resolution, own = mine && secret && p.seal ? unseal(p.seal, sealKey(keys!.secret)) : null;

  async function run(label: string, work: () => Promise<void>) {
    setBusy(label); setError('');
    try { await work(); } catch (e) { setError((e as Error).message); }
    setBusy('');
  }
  const move = (m: Payload) => send(m, keys!).then((d) => { setQuitting(false); setDraft(null); onChange(d); });
  const water = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const note = tidy(new FormData(e.currentTarget).get('note'));
    return run('water', async () => { onWater(true); try { await move({ t: 'c', p: p.id, d: p.lastDay + 1, ...(note ? { u: note } : {}) }); } finally { onWater(false); } });
  };
  const suggest = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const excuse = tidy((document.getElementById('excuse') as HTMLTextAreaElement).value);
    return run('suggest', async () => setDraft(await askEpitaph(excuse, turn.current++, keys!)));
  };
  const setHandle = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const x = cleanHandle(new FormData(e.currentTarget).get('x'));
    if (x && !isHandle(x)) return setError('That is not a handle on X. Use letters, numbers and _ only.');
    return run('handle', () => move({ t: 'h', p: p.id, i: detail!.receipts.length, x }));
  };
  const setLink = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const g = cleanLink(new FormData(e.currentTarget).get('github'));
    if (g && !isLink(g)) return setError('That is not a GitHub name or repository.');
    // If they already pushed today, it is watered right away.
    return run('github', async () => { const d = await send({ t: 'g', p: p.id, i: detail!.receipts.length, g }, keys!); onChange(d); if (g && (await tend(p.id).catch(() => null))?.watered.length) onChange(d); });
  };
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000); } catch { setError('Your browser blocked copying. Copy the address bar instead.'); }
  };

  const origin = typeof location === 'undefined' ? '' : location.origin, link = `${origin}/p/${p.id}`, invite = `${origin}/garden?from=${p.id}`;
  const what = secret ? 'my secret 2027 resolution' : `“${p.resolution}”`;
  const say = p.alive
    ? mine ? `Day ${p.days} of ${what}. My ${p.kind} is still alive.\n\nPlant yours next to it. Bet you die first.` : `${p.name}’s ${p.kind} is still alive on day ${p.days}. Who can outlast it?`
    : mine ? `My 2027 resolution is dead. It lasted ${days(p.days)}.\n\n“${p.epitaph ?? 'No excuse given.'}”\n\nThink you can do better?` : `Here lies ${p.name}’s resolution. It lasted ${days(p.days)}.\n\n“${p.epitaph ?? 'No excuse given.'}”`;
  const carving = mine && !p.epitaph && (!p.alive || quitting), thirsty = mine && p.alive && !p.watered;
  const diary = [...(detail?.receipts ?? [])].reverse();

  return (
    <div className="stack">
      {p.alive ? (
        <div className="who"><Sprite art={artOf(p, wilt)} scale={p.days > 9 ? 2 : 3} /><div><h2>{p.name}</h2><p className="big">Day {p.days}</p></div></div>
      ) : <><h2 className="sr">{p.name}, dead</h2><Stone id={p.id} name={p.name} lines={`${days(p.days)}. ${p.quit ? 'Quit' : 'Died'} ${dateOf(p.diedAt!, p.tz)}`} epitaph={p.epitaph ?? 'No excuse given yet.'} /></>}

      <p className="vow">{secret ? (own ? <>In 2027 I will {own}</> : 'Their resolution is a secret.') : <>In 2027 I will {p.resolution}</>}</p>
      {own && <p className="note">Only you can read this. Everyone else sees that it is a secret.</p>}
      {p.alive && <p className={`mood w${wilt}`}>{MOOD[wilt]}{mine && !wilt && (p.github ? ' Tomorrow, your next push waters it.' : ' Come back tomorrow.')}{wilt > 0 && `. ${left(p.deadline - GRACE - now)} left before it becomes a tombstone.`}</p>}
      {p.cause && <p>Cause of death: {p.cause}</p>}
      {p.handle && <p><a href={`https://x.com/${p.handle}`} target="_blank" rel="noopener nofollow ugc">@{p.handle} on X</a> <span className="note">(not verified)</span></p>}
      {p.github && <p>Watered by pushes to <a href={`https://github.com/${p.github}`} target="_blank" rel="noopener nofollow ugc">{p.github}</a> <span className="note">(not verified)</span></p>}
      {p.parent && <p>Dared by <button className="link" onClick={() => onOpen(p.parent!.id)}>{p.parent.name}</button></p>}

      {thirsty && !quitting && p.github && <p className="note">Push to GitHub today and it gets watered within a few minutes. You can also do it by hand.</p>}
      {thirsty && !quitting && (
        <form className="stack water" onSubmit={water}>
          <label htmlFor="note">How did it go today? Everyone can read this.</label>
          <input id="note" name="note" maxLength={LIMITS.note} autoComplete="off" placeholder="Ten pages, one of them twice" disabled={!!busy} />
          <button className="btn" disabled={!!busy}>{busy === 'water' ? 'Watering…' : 'I did it. Water it'}</button>
        </form>
      )}
      {carving && (
        <form className="stack carve" onSubmit={suggest}>
          <label htmlFor="excuse">{p.alive ? 'Quitting already? Say why.' : 'What is your excuse?'}</label>
          <textarea id="excuse" required maxLength={200} rows={2} placeholder="It was raining and the gym is outside my house" />
          {draft && (
            <div className="stack">
              <label htmlFor="cause">Cause of death</label>
              <input id="cause" value={draft.cause} maxLength={LIMITS.cause} onChange={(e) => setDraft({ ...draft, cause: e.target.value })} />
              <label htmlFor="epitaph">On the stone</label>
              <textarea id="epitaph" value={draft.epitaph} maxLength={LIMITS.epitaph} rows={3} onChange={(e) => setDraft({ ...draft, epitaph: e.target.value })} />
              <p className="note">{draft.serious ? 'No joke for this one. Look after yourself.' : draft.by === 'gemini' ? 'Written by Gemini. Edit it if you like.' : 'From a template, because Gemini is not connected right now. Edit it if you like.'}</p>
              <button type="button" className="btn" disabled={!!busy} onClick={() => run('carve', () => move({ t: 'x', p: p.id, c: tidy(draft.cause), e: tidy(draft.epitaph) }))}>{busy === 'carve' ? 'Carving…' : p.alive ? 'Quit and carve it forever' : 'Carve it forever'}</button>
            </div>
          )}
          <button className={draft ? 'btn plain' : 'btn'} disabled={!!busy}>{busy === 'suggest' ? 'Sharpening the chisel…' : draft ? 'Try another' : 'Write my epitaph'}</button>
          {p.alive && <button type="button" className="btn plain" onClick={() => { setQuitting(false); setDraft(null); }}>I will keep going</button>}
        </form>
      )}
      <p role="alert" className="error">{error}</p>

      {!carving && (
        <div className="row">
          {!mine && <button className="btn" onClick={onDare}>{p.alive ? `Outlast ${p.name}` : 'Do better'}</button>}
          <a className={mine && !thirsty ? 'btn' : 'btn plain'} target="_blank" rel="noopener" href={postOnX(say, mine && p.alive ? invite : link)}>Post on X</a>
          {mine && <button className="btn plain" onClick={() => copy('invite', invite)}>{copied === 'invite' ? 'Copied' : 'Copy dare link'}</button>}
          <a className="btn plain" href={`/card/${p.id}?v=${p.days}`} download={`${p.alive ? 'alive' : 'tombstone'}-${p.id.slice(0, 6)}.png`}>Save picture</a>
        </div>
      )}

      {mine && p.alive && !carving && detail && (
        <details className="github" open={!p.github}>
          <summary>{p.github ? 'Change GitHub' : 'Let GitHub water it'}</summary>
          <form className="stack" onSubmit={setLink}>
            <label htmlFor="github">{p.github ? 'GitHub name or repo. Leave it empty to stop.' : 'GitHub name, or one repo'}</label>
            <input id="github" name="github" key={p.github} defaultValue={p.github} required={!p.github} maxLength={180} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="octocat or octocat/my-app" />
            <p className="note">Any public push waters your plant that day, so you do not have to come back. The name you enter is public.</p>
            <button className="btn plain" disabled={!!busy}>{busy === 'github' ? 'Linking…' : p.github ? 'Save' : 'Link GitHub'}</button>
          </form>
        </details>
      )}
      {diary.length > 0 && (
        <section>
          <h3>Diary</h3>
          <ol className="diary">
            {diary.map((r) => {
              const title = { join: 'Planted', check: `Watered for ${dayDate(r.day)}`, epitaph: 'Stone carved', handle: 'Changed X handle', reveal: 'Revealed the resolution', link: 'Changed GitHub', push: `Watered for ${dayDate(r.day)} by a push to ${r.repo}` }[r.kind];
              return (
                <li key={r.sig}>
                  {r.note && <q>{r.note}</q>}
                  <span>{title}, {timeOf(r.at, p.tz)}{r.kind === 'check' || r.kind === 'push' ? '' : ` on ${dateOf(r.at, p.tz)}`}. {cluster === 'practice' ? 'Practice record' : <a href={`https://explorer.solana.com/tx/${r.sig}?cluster=${cluster}`} target="_blank" rel="noopener">See on Solana</a>}</span>
                </li>
              );
            })}
          </ol>
        </section>
      )}
      {detail && (p.branch > 0 || mine) && (
        <section>
          <h3>{p.branch ? `${p.branch} planted because of ${mine ? 'you' : p.name}` : 'No dares taken yet'}</h3>
          <p>{p.branch ? `${p.branchAlive} still alive.` : 'Send your dare link to three friends. They can plant right beside you.'}</p>
          <div className="row">{detail.recruits.slice(0, 12).map((r) => <button key={r.id} className="chip" onClick={() => onOpen(r.id)}>{r.name}, {r.alive ? `day ${r.days}` : 'R.I.P.'}</button>)}</div>
        </section>
      )}
      {mine && !carving && detail && (
        <section className="settings">
          {own && (sure ? (
            <div className="stack"><p>Everyone will be able to read “{own}”, forever.</p><div className="row">
              <button className="btn" disabled={!!busy} onClick={() => run('reveal', () => move({ t: 'r', p: p.id, k: bs58.encode(sealKey(keys!.secret)) }))}>{busy === 'reveal' ? 'Revealing…' : 'Reveal it'}</button>
              <button className="btn plain" onClick={() => setSure(false)}>Keep it secret</button></div></div>
          ) : <button className="link" onClick={() => setSure(true)}>Reveal my resolution</button>)}
          <details>
            <summary>{p.handle ? 'Change X handle' : 'Add your X handle'}</summary>
            <form className="stack" onSubmit={setHandle}>
              <label htmlFor="x">X handle. Leave it empty to remove it.</label>
              <input id="x" name="x" defaultValue={p.handle} maxLength={60} autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="@nightowl" />
              <button className="btn plain" disabled={!!busy}>{busy === 'handle' ? 'Saving…' : 'Save handle'}</button>
            </form>
          </details>
          <button className="link" onClick={() => copy('key', keyText(keys!))}>{copied === 'key' ? 'Copied. Keep it private.' : 'Copy my plant key'}</button>
          {p.alive && <button className="link" onClick={() => setQuitting(true)}>I quit</button>}
          {!p.alive && p.epitaph && <button className="link" onClick={() => { forgetKeys(); location.href = '/garden'; }}>Start again with a new twig</button>}
        </section>
      )}
    </div>
  );
}
