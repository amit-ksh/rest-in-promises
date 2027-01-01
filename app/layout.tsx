import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import '@fontsource/jersey-20/400.css';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
  title: { default: "Dead by Quitter's Day", template: "%s | Dead by Quitter's Day" },
  description: 'One garden for everyone’s 2027 resolutions. Yours grows every day you keep it. Miss a day and it becomes a tombstone.',
  openGraph: { images: ['/card/home'] },
  twitter: { card: 'summary_large_image' },
};
export const viewport: Viewport = { themeColor: '#2a1d2b', colorScheme: 'light', viewportFit: 'cover' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="top">
          <Link href="/" className="mark">Dead by Quitter&rsquo;s Day</Link>
          <nav><Link href="/all">Everyone</Link><Link href="/2026">My 2026</Link><Link href="/how">How it works</Link></nav>
        </header>
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
