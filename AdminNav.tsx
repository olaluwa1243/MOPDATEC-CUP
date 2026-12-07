'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const items = [
  { href: '/admin', label: 'Matches' },
  { href: '/admin/boardmen', label: 'Boardmen' },
  { href: '/admin/bets', label: 'Bets' },
  { href: '/admin/stream', label: 'Live Watch' },
];

export default function AdminNav() {
  const path = usePathname();
  return (
    <nav className="grid grid-cols-4 gap-1 rounded-xl bg-emerald-900 p-1">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={`rounded-lg py-2 text-center text-xs font-semibold sm:text-sm ${
            path === i.href ? 'bg-white text-emerald-950 shadow-sm' : 'text-emerald-100 hover:bg-emerald-800/60'
          }`}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
