import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import '@fontsource/jersey-20/400.css';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
  title: { default: "Rest in Promises", template: "%s | Rest in Promises" },
  description: 'A year of projects as a garden. The quiet ones are graves, the rest still grow. Dig to see their roots.',
  openGraph: { images: ['/card/2026'] },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#2a1d2b', colorScheme: 'light', viewportFit: 'cover' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="top">
          <Link href="/" className="mark">Rest in Promises</Link>
          <nav><Link href="/">2026 garden</Link><Link href="/2026">My year</Link><Link href="/garden">2027 garden</Link><Link href="/how">How it works</Link></nav>
        </header>
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
