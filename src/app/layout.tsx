import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import SportBackground from '@/components/SportBackground';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'MOPDATEC Cup — Live Scores, Tables & Fixtures',
  description:
    'Follow live scores, group standings, and fixtures for the MOPDATEC Cup football tournament.',
  openGraph: {
    title: 'MOPDATEC Cup — Live Scores & Group Tables',
    description:
      'Live scores, Group A/B/C standings, and fixtures for the MOPDATEC Cup.',
    type: 'website',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-slate-50 text-slate-900 antialiased`}>
        <SportBackground />
        {children}
      </body>
    </html>
  );
}
