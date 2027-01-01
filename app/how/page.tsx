import type { Metadata } from 'next';
import Link from 'next/link';
import { getState } from '@/lib/server';

export const metadata: Metadata = { title: 'How it works' };
export const dynamic = 'force-dynamic';

export default async function Page() {
  const s = await getState();
  return (
    <section className="page"><div className="wrap prose">
      <h1>How it works</h1>
      <h2>The 2026 garden</h2>
      <p>It is a year on GitHub. Each project stands in the month it began. Busy months are green and quiet ones are bare. A bigger plant has more commits. A project is a grave if it was archived, or if nothing was pushed in the last three weeks of the year. A gold star marks the ones that were finished, and those never die.</p>
      <p>Finished something? Add the topic <b>delivered</b> to that repository on GitHub, and it gets a gold star instead of a grave. The garden can take 15 minutes to notice.</p>
      <p>Click one to see its roots. They go down through time: the first commit is near the surface and the latest is at the tip. Every day with work grows at least one side root.</p>
      <p>To grow yours, type your GitHub name. The site reads public projects only, needs no sign-in and stores nothing. Anyone can open the garden of any public GitHub name, and search engines are asked not to list them.</p>
      <h2>The 2027 garden</h2>
      <ul>
        <li>Pick a free patch and plant your resolution. That is day 1, and it starts as a twig.</li>
        <li>Water it once each day, before midnight where you were when you planted. You get ten extra minutes because Solana needs a moment. Add a short update if you like, and it appears above your plant.</li>
        <li>Or link your GitHub name, or one repository, and never come back. Any public push that day waters your plant. The site checks every five minutes and goes by GitHub’s own time of the push, so an old date on a commit does not help.</li>
        <li>It grows with every day you keep. On a day you have not watered it yet, it dries out hour by hour.</li>
        <li>Miss a day and it becomes a tombstone on the same spot. Nobody can bring it back, but you can plant a new twig.</li>
        <li>Give an excuse and Gemini writes your epitaph. You can edit it before it is carved.</li>
      </ul>
      <h2>Getting around</h2>
      <p>Tap to walk, drag to look around, and tap a plant to read about it. On a keyboard, use the arrow keys or WASD, and press Enter next to a plant. There is also a <Link href="/all">plain list of everyone</Link>.</p>
      <h2>Hidden resolutions</h2>
      <p>If you hide your resolution, your browser locks it with a key that only you have. Others see your plant, nickname and updates, but not the resolution. You can reveal it later, and the site checks that it is the same text you planted.</p>
      <h2>What Solana does</h2>
      <p>There is no other database. Each move is a short note on Solana, stamped with the time its network recorded it. The site reads those notes and works out who is alive, so nobody can add a missed day later. That includes me.</p>
      <p>It proves when you pressed the button, or that the site saw a push that day. It cannot prove you went to the gym. Nobody checks that a linked GitHub name belongs to the person who typed it, so the name is shown on the plant.</p>
      <p>You need no wallet. Your browser makes a key and signs with it, and the site pays the fee. If you clear your browser, the key is gone, so copy it from your plant’s panel.</p>
      {s.mode === 'solana' ? <p>Check it yourself: every note is on <a href={`https://explorer.solana.com/address/${s.sponsor}?cluster=${s.cluster}`}>this address on Solana {s.cluster}</a>.{s.cluster === 'devnet' && ' Devnet is a test network. Its operators can reset it.'}</p>
        : <p><b>This copy is in practice mode.</b> Its notes are in a local file, not on Solana.</p>}
      <h2>What is public</h2>
      <p>Your nickname, time zone, updates, check-in times, X handle, linked GitHub name, cause of death and epitaph are public, and so is your resolution unless you hide it. On Solana they cannot be deleted, even if you later remove a handle from the garden. Nobody checks that an X handle belongs to the person who typed it.</p>
      <p>Before anything is saved, Gemini screens the text. Your excuse is sent to Gemini too, and this site does not store it.</p>
      <p><Link className="btn" href="/garden">Plant something for 2027</Link></p>
    </div></section>
  );
}
