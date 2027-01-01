'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

/** Takes a GitHub name, however it was copied, and opens that garden. */
export function Connect({ label = 'Grow mine' }: { label?: string }) {
  const router = useRouter(), [name, setName] = useState(''), [error, setError] = useState(''), [busy, start] = useTransition();
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').replace(/^@/, '').split(/[/?#]/)[0];
    if (!/^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i.test(clean)) { setError('That does not look like a GitHub name.'); return; }
    setError(''); start(() => router.push(`/u/${clean}`));
  };
  return (
    <form className="stack connect" onSubmit={go}>
      <label htmlFor="gh">Your GitHub name</label>
      <div className="join"><input id="gh" value={name} onChange={(e) => setName(e.target.value)} placeholder="octocat" autoComplete="off" autoCapitalize="none" spellCheck={false} /><button className="btn" disabled={busy}>{busy ? 'Growing…' : label}</button></div>
      <p className="error" role="alert">{error}</p>
      <p className="note">It reads your public projects from 2026. No sign-in, and nothing is stored.</p>
      <p className="note">Finished a project? Add the topic <b>delivered</b> to it on GitHub, or it may get a grave.</p>
    </form>
  );
}
