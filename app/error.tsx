'use client';
export default function Oops({ reset }: { reset: () => void }) {
  return <section className="page"><div className="wrap prose"><h1>The gates are stuck</h1><p>The site could not read its records from Solana. Nothing is lost. Try again in a moment.</p><p><button className="btn" onClick={reset}>Try again</button></p></div></section>;
}
