/* eslint-disable @next/next/no-img-element */
import { Ad } from '@/lib/types';

interface Props {
  ad: Ad;
  variant?: 'rail' | 'strip';
}

export default function AdSlot({ ad, variant = 'rail' }: Props) {
  const image = (
    <img
      src={ad.image_url}
      alt={ad.title ?? 'Sponsor'}
      loading="lazy"
      className={
        variant === 'rail'
          ? 'w-full rounded-xl object-cover'
          : 'h-36 w-full rounded-xl object-contain bg-white'
      }
    />
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
      <p className="mb-1.5 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        Sponsored
      </p>
      {ad.link_url ? (
        <a
          href={ad.link_url}
          target="_blank"
          rel="noopener noreferrer sponsored"
          className="block transition hover:opacity-90"
        >
          {image}
        </a>
      ) : (
        image
      )}
      {ad.title && (
        <p className="mt-1.5 truncate px-1 text-xs font-semibold text-slate-700">{ad.title}</p>
      )}
    </div>
  );
}
