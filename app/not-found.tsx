import Link from 'next/link';
export default function NotFound() {
  return <section className="page"><div className="wrap prose"><h1>Nothing grows here</h1><p>If you planted this a moment ago, give Solana a minute and refresh.</p><p><Link className="btn" href="/garden">Back to the garden</Link></p></div></section>;
}
