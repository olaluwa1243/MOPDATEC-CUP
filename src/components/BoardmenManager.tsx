'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Trash2, Users, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Profile } from '@/lib/betting';

type Status = 'pending' | 'approved' | 'rejected';

export default function BoardmenManager() {
  const [rows, setRows] = useState<Profile[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'boardman')
      .order('created_at', { ascending: false });
    if (err) setError(err.message);
    else setRows((data ?? []) as Profile[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (userId: string, status: Status) => {
    setBusy(userId);
    setError(null);
    const { error: err } = await supabase.rpc('admin_set_boardman_status', {
      p_user_id: userId,
      p_status: status,
    });
    if (err) setError(err.message);
    await load();
    setBusy(null);
  };

  const remove = async (r: Profile) => {
    if (
      !window.confirm(
        `Delete boardman "${r.nickname}" permanently? Their login and bet history will be removed. This cannot be undone.`
      )
    )
      return;
    setBusy(r.user_id);
    setError(null);
    const { error: err } = await supabase.rpc('admin_delete_boardman', { p_user_id: r.user_id });
    if (err) setError(err.message);
    await load();
    setBusy(null);
  };

  const remove = async (r: Profile) => {
    if (!window.confirm(`Delete ${r.nickname} permanently? Their login and history will be removed.`)) return;
    setBusy(r.user_id);
    setError(null);
    const { error: err } = await supabase.rpc('admin_delete_boardman', { p_user_id: r.user_id });
    if (err) setError(err.message);
    await load();
    setBusy(null);
  };

  const pending = rows.filter((r) => r.boardman_status === 'pending');
  const others = rows.filter((r) => r.boardman_status !== 'pending');

  const renderRow = (r: Profile) => (
    <li key={r.user_id} className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900">
            {r.nickname}{' '}
            <span
              className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                r.boardman_status === 'approved'
                  ? 'bg-emerald-100 text-emerald-800'
                  : r.boardman_status === 'rejected'
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {r.boardman_status}
            </span>
          </p>
          <p className="mt-0.5 text-xs text-slate-600">{r.full_name}</p>
          <p className="text-xs text-slate-600">
            {r.phone1}
            {r.phone2 ? ` / ${r.phone2}` : ''}
          </p>
          <p className="text-xs text-slate-500">{r.account_details}</p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
          {r.boardman_status !== 'approved' && (
            <button
              type="button"
              disabled={busy === r.user_id}
              onClick={() => setStatus(r.user_id, 'approved')}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" /> Approve
            </button>
          )}
          {r.boardman_status !== 'rejected' && (
            <button
              type="button"
              disabled={busy === r.user_id}
              onClick={() => setStatus(r.user_id, 'rejected')}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-semibold text-rose-700 disabled:opacity-60"
            >
              <X className="h-3.5 w-3.5" /> {r.boardman_status === 'approved' ? 'Revoke' : 'Reject'}
            </button>
          )}
          <button
            type="button"
            disabled={busy === r.user_id}
            onClick={() => remove(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
          <button
            type="button"
            disabled={busy === r.user_id}
            onClick={() => remove(r)}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
          >
            <Trash2 className="h-3.5 w-3.5" /> Delete
          </button>
        </div>
      </div>
    </li>
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-900">
        <Users className="h-4 w-4 text-emerald-700" />
        Boardmen
        {pending.length > 0 && (
          <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
            {pending.length} waiting
          </span>
        )}
      </h2>
      <p className="mb-3 text-xs text-slate-500">
        Only approved boardmen show up on the public betting page, by nickname only.
      </p>
      {error && (
        <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>
      )}
      {rows.length === 0 ? (
        <p className="text-xs text-slate-500">No boardman has registered yet.</p>
      ) : (
        <ul className="space-y-2">
          {pending.map(renderRow)}
          {others.map(renderRow)}
        </ul>
      )}
    </section>
  );
}
