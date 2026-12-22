import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Matrix Tours & Travel', template: '%s | Matrix Tours & Travel' },
  description: 'Guided tours and destination videos.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link href="/">Matrix Tours &amp; Travel</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
