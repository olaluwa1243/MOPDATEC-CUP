'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Match, Team } from '@/lib/types';
import { formatNaira, payoutFor } from '@/lib/betting';

interface AdminBet {
  id: string;
  match_id: string;
  pick: 'home' | 'away';
  stake: number;
  fee_percent: number;
  status: 'open' | 'matched' | 'settled' | 'void' | 'cancelled';
  result: 'home' | 'away' | 'void' | null;
  creator_nickname: string;
  creator_phone1: string;
  boardman_nickname: string;
  challenger_nickname: string | null;
  challenger_phone1: string | null;
  created_at: string;
  settled_at: string | null;
}

const FILTERS = ['all', 'open', 'matched', 'settled', 'void', 'cancelled'] as const;

const badge: Record<string, string> = {
  open: 'bg-emerald-100 text-emerald-800',
  matched: 'bg-sky-100 text-sky-800',
  settled: 'bg-slate-200 text-slate-700',
  void: 'bg-amber-100 text-amber-800',
  cancelled: 'bg-rose-100 text-rose-700',
};

export default function BetsAdminList() {
  const [bets, setBets] = useState<AdminBet[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [b, t, m] = await Promise.all([
      supabase.rpc('admin_list_bets'),
      supabase.from('teams').select('*'),
      supabase.from('matches').select('*'),
    ]);
    if (b.error) setError(b.error.message);
    else {
      setError(null);
      setBets((b.data ?? []) as AdminBet[]);
    }
    if (t.data) setTeams(t.data as Team[]);
    if (m.data) setMatches(m.data as Match[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (b: AdminBet, kind: 'void' | 'delete') => {
    const question =
      kind === 'void'
        ? b.status === 'matched'
          ? 'Void this matched bet? Both stakes should then be refunded by the boardman.'
          : 'Cancel this open bet?'
        : 'Delete this bet permanently? The record will be gone for good.';
    if (!window.confirm(question)) return;
    setBusy(b.id);
    const { error: err } = await supabase.rpc(kind === 'void' ? 'admin_void_bet' : 'admin_delete_bet', {
      p_bet_id: b.id,
    });
    if (err) setError(err.message);
    await load();
    setBusy(null);
  };

  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name ?? 'TBD';
  const matchMap = useMemo(() => new Map(matches.map((m) => [m.id, m])), [matches]);

  const shown = filter === 'all' ? bets : bets.filter((b) => b.status === filter);
  const count = (f: string) => (f === 'all' ? bets.length : bets.filter((b) => b.status === f).length);

  const totalStaked = bets
    .filter((b) => b.status === 'matched' || b.status === 'settled')
    .reduce((s, b) => s + b.stake * 2, 0);
  const totalFees = bets
    .filter((b) => b.status === 'settled')
    .reduce((s, b) => s + payoutFor(b.stake, b.fee_percent).fee, 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-bold text-slate-900">All bets ({bets.length})</h2>
        <button onClick={load} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100" title="Refresh">
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-slate-50 p-2.5">
          <p className="text-slate-500">Money in matched and settled bets</p>
          <p className="text-base font-bold text-slate-900">{formatNaira(totalStaked)}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-2.5">
          <p className="text-slate-500">Boardman fees on settled bets</p>
          <p className="text-base font-bold text-slate-900">{formatNaira(totalFees)}</p>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${
              filter === f ? 'bg-emerald-900 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {f} ({count(f)})
          </button>
        ))}
      </div>

      {error && <p className="mb-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</p>}

      {shown.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">No bets here.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((b) => {
            const m = matchMap.get(b.match_id);
            const home = teamName(m?.home_team ?? null);
            const away = teamName(m?.away_team ?? null);
            const creatorSide = b.pick === 'home' ? home : away;
            const otherSide = b.pick === 'home' ? away : home;
            const { winnerGets } = payoutFor(b.stake, b.fee_percent);
            const winner =
              b.status === 'settled'
                ? b.result === b.pick
                  ? b.creator_nickname
                  : b.challenger_nickname
                : null;
            return (
              <li key={b.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-semibold text-emerald-700">
                    {m?.match_number ? `Match ${m.match_number}: ` : ''}
                    {home} vs {away}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${badge[b.status]}`}>{b.status}</span>
                </div>
                <p className="text-slate-800">
                  <b>{b.creator_nickname}</b> ({b.creator_phone1}) backs <b>{creatorSide}</b>
                </p>
                <p className="text-slate-800">
                  {b.challenger_nickname ? (
                    <>
                      <b>{b.challenger_nickname}</b> ({b.challenger_phone1}) backs <b>{otherSide}</b>
                    </>
                  ) : (
                    <span className="text-slate-400">No taker yet</span>
                  )}
                </p>
                <p className="mt-1 text-slate-500">
                  Stake {formatNaira(b.stake)} each · winner gets {formatNaira(winnerGets)} · boardman <b>{b.boardman_nickname}</b>
                </p>
                {winner && <p className="mt-1 font-semibold text-slate-800">Winner: {winner}</p>}
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[10px] text-slate-400">Posted {new Date(b.created_at).toLocaleString()}</p>
                  <div className="flex gap-1.5">
                    {(b.status === 'open' || b.status === 'matched') && (
                      <button
                        type="button"
                        disabled={busy === b.id}
                        onClick={() => act(b, 'void')}
                        className="rounded-lg border border-amber-400 px-2.5 py-1 text-[11px] font-semibold text-amber-800 disabled:opacity-60"
                      >
                        {b.status === 'open' ? 'Cancel' : 'Void'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy === b.id}
                      onClick={() => act(b, 'delete')}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-60"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
