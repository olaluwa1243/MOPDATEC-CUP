'use client';

import { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Tv } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { StreamSettings, resolveStream } from '@/lib/stream';

export default function LiveWatch() {
  const [s, setS] = useState<StreamSettings | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from('stream_settings').select('*').eq('id', 1).maybeSingle();
      setS((data as StreamSettings) ?? null);
      setLoaded(true);
    };
    load();
    const channel = supabase
      .channel('stream-settings-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stream_settings' }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const view = useMemo(() => resolveStream(s?.url), [s?.url]);
  const showing = Boolean(s?.is_live) && view.kind !== 'none';

  if (!loaded) {
    return <p className="py-10 text-center text-xs text-slate-500">Loading...</p>;
  }

  if (!showing) {
    return (
      <section className="rounded-2xl border border-dashed border-slate-300 bg-white/90 p-8 text-center">
        <Tv className="mx-auto mb-2 h-8 w-8 text-slate-400" />
        <p className="text-sm font-bold text-slate-800">No live stream right now</p>
        <p className="mt-1 text-xs text-slate-500">
          When a match kicks off, the stream shows up here automatically. Keep this page open.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-rose-600">
        <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
        <span>{s?.title || 'Live from the pitch'}</span>
      </div>

      {view.kind === 'embed' ? (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-sm">
          <div className="relative aspect-video w-full">
            <iframe
              src={view.src}
              title={s?.title || 'MOPDATEC Cup live stream'}
              className="absolute inset-0 h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        </div>
      ) : view.kind === 'link' ? (
        <a
          href={view.href}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-2xl bg-rose-600 px-4 py-5 text-sm font-bold text-white shadow-sm hover:bg-rose-500"
        >
          <ExternalLink className="h-4 w-4" />
          Watch live on {view.label}
        </a>
      ) : null}

      {view.kind === 'embed' && (
        <p className="px-1 text-[11px] text-slate-500">
          Stream not loading?{' '}
          <a href={s?.url ?? '#'} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-800 underline">
            Open it on {view.label}
          </a>
        </p>
      )}
    </section>
  );
}
