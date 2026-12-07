'use client';

import { useCallback, useEffect, useState } from 'react';
import { Tv } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { StreamSettings, resolveStream } from '@/lib/stream';

export default function StreamManager() {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [isLive, setIsLive] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('stream_settings').select('*').eq('id', 1).maybeSingle();
    const s = data as StreamSettings | null;
    if (s) {
      setUrl(s.url ?? '');
      setTitle(s.title ?? '');
      setIsLive(s.is_live);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const view = resolveStream(url);

  const save = async (nextLive: boolean) => {
    if (nextLive && view.kind === 'none') {
      setMsg({ text: 'Paste a valid stream link first.', bad: true });
      return;
    }
    setSaving(true);
    setMsg(null);
    const { error } = await supabase.from('stream_settings').upsert({
      id: 1,
      url: url.trim() || null,
      title: title.trim() || null,
      is_live: nextLive,
      updated_at: new Date().toISOString(),
    });
    setSaving(false);
    if (error) {
      setMsg({ text: error.message, bad: true });
      return;
    }
    setIsLive(nextLive);
    setMsg({ text: nextLive ? 'Stream is LIVE on the public page.' : 'Saved. Stream is hidden.', bad: false });
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
        <Tv className="h-4 w-4 text-emerald-700" />
        Live Watch
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
            isLive ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {isLive ? 'Live' : 'Off'}
        </span>
      </h2>
      <p className="mb-3 text-xs text-slate-500">
        One stream for the whole tournament. Paste the link of your live video, then switch it on when the match starts.
        YouTube and Facebook play inside the page. Other links show a Watch button.
      </p>

      <div className="space-y-2.5">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Stream link (YouTube, Facebook...)"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Title (optional), e.g. Match 5: Team A vs Team B"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        {url.trim() && (
          <p className="text-xs text-slate-500">
            {view.kind === 'embed' && `Will play inside the page (${view.label}).`}
            {view.kind === 'link' && `Will show a Watch button that opens ${view.label}.`}
            {view.kind === 'none' && 'This does not look like a valid link.'}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => save(true)}
            className="rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          >
            {isLive ? 'Update and keep live' : 'Go live'}
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => save(false)}
            className="rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-60"
          >
            Turn off
          </button>
        </div>

        {msg && (
          <p
            className={`rounded-lg px-3 py-2 text-xs font-semibold ${
              msg.bad ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'
            }`}
          >
            {msg.text}
          </p>
        )}
      </div>
    </section>
  );
}
