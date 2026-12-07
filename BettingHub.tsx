'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, LogOut, Phone, RefreshCw } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { Match, Team } from '@/lib/types';
import { compareMatchOrder } from '@/lib/standings';
import AuthPanel from '@/components/AuthPanel';
import {
  Bet,
  BetContacts,
  BetOffer,
  Boardman,
  FEE_PERCENT,
  MIN_STAKE,
  Profile,
  formatNaira,
  payoutFor,
} from '@/lib/betting';

type View = 'open' | 'mine' | 'desk' | 'done';

const statusStyle: Record<string, string> = {
  open: 'bg-emerald-100 text-emerald-800',
  matched: 'bg-sky-100 text-sky-800',
  settled: 'bg-slate-200 text-slate-700',
  void: 'bg-amber-100 text-amber-800',
};

export default function BettingHub() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [bets, setBets] = useState<Bet[]>([]);
  const [offers, setOffers] = useState<BetOffer[]>([]);
  const [boardmen, setBoardmen] = useState<Boardman[]>([]);
  const [contacts, setContacts] = useState<Record<string, BetContacts>>({});

  const [view, setView] = useState<View>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);

  // new bet form
  const [matchId, setMatchId] = useState('');
  const [pick, setPick] = useState<'home' | 'away'>('home');
  const [stake, setStake] = useState('1000');
  const [boardmanId, setBoardmanId] = useState('');

  const flash = useCallback((text: string, bad = false) => {
    setMsg({ text, bad });
    setTimeout(() => setMsg(null), 4000);
  }, []);

  const loadProfile = useCallback(async (u: User | null) => {
    if (!u) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from('profiles').select('*').eq('user_id', u.id).maybeSingle();
    setProfile((data as Profile) ?? null);
  }, []);

  const loadAll = useCallback(async () => {
    const [t, m, b, o, bm] = await Promise.all([
      supabase.from('teams').select('*'),
      supabase.from('matches').select('*'),
      supabase.rpc('list_bets'),
      supabase.rpc('list_offers'),
      supabase.rpc('list_boardmen'),
    ]);
    if (t.data) setTeams(t.data as Team[]);
    if (m.data) setMatches(m.data as Match[]);
    if (b.data) setBets(b.data as Bet[]);
    if (o.data) setOffers(o.data as BetOffer[]);
    if (bm.data) setBoardmen(bm.data as Boardman[]);
  }, []);

  useEffect(() => {
    // Never await supabase calls inside onAuthStateChange (it deadlocks the auth lock).
    // Set state there, and fetch the profile in a separate effect below.
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });
    const safety = setTimeout(() => setAuthReady(true), 3000);
    return () => {
      clearTimeout(safety);
      sub.subscription.unsubscribe();
    };
  }, [loadProfile]);

  useEffect(() => {
    loadProfile(user);
  }, [user, loadProfile]);

  useEffect(() => {
    loadAll();
    const id = setInterval(loadAll, 15000);
    return () => clearInterval(id);
  }, [loadAll]);

  const teamName = useCallback(
    (id: string | null) => teams.find((t) => t.id === id)?.name ?? 'TBD',
    [teams]
  );
  const matchMap = useMemo(() => new Map(matches.map((m) => [m.id, m])), [matches]);

  const bettableMatches = useMemo(
    () =>
      matches
        .filter((m) => m.status === 'upcoming' && m.home_team && m.away_team)
        .sort(compareMatchOrder),
    [matches]
  );

  const isBoardman = profile?.role === 'boardman';
  const approvedBoardman = isBoardman && profile?.boardman_status === 'approved';
  const uid = user?.id ?? null;

  const myOfferFor = (betId: string) =>
    offers.find((o) => o.bet_id === betId && o.user_id === uid && o.status !== 'withdrawn');

  const run = async (key: string, fn: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(key);
    const { error } = await fn();
    if (error) flash(error.message, true);
    else flash(ok);
    await loadAll();
    setBusy(null);
  };

  const postBet = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseInt(stake, 10);
    if (!matchId || !boardmanId) return flash('Pick a match and a boardman', true);
    if (!amount || amount < MIN_STAKE) return flash(`Minimum stake is ${formatNaira(MIN_STAKE)}`, true);
    await run(
      'new',
      () => supabase.rpc('create_bet', { p_match_id: matchId, p_pick: pick, p_stake: amount, p_boardman_id: boardmanId }),
      'Bet posted. It is now open for takers.'
    );
  };

  const showContacts = async (betId: string) => {
    const { data, error } = await supabase.rpc('get_bet_contacts', { p_bet_id: betId });
    if (error) return flash(error.message, true);
    setContacts((c) => ({ ...c, [betId]: data as BetContacts }));
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setContacts({});
  };

  const visibleBets = useMemo(() => {
    if (view === 'open') return bets.filter((b) => b.status === 'open');
    if (view === 'done') return bets.filter((b) => b.status === 'settled' || b.status === 'void');
    if (view === 'desk') return bets.filter((b) => b.boardman_id === uid && b.status !== 'settled' && b.status !== 'void');
    return bets.filter(
      (b) =>
        b.creator_id === uid ||
        b.challenger_id === uid ||
        offers.some((o) => o.bet_id === b.id && o.user_id === uid && o.status !== 'withdrawn')
    );
  }, [bets, offers, view, uid]);

  const renderBet = (b: Bet) => {
    const match = matchMap.get(b.match_id);
    const home = teamName(match?.home_team ?? null);
    const away = teamName(match?.away_team ?? null);
    const creatorSide = b.pick === 'home' ? home : away;
    const otherSide = b.pick === 'home' ? away : home;
    const { winnerGets, fee } = payoutFor(b.stake, b.fee_percent);
    const mine = myOfferFor(b.id);
    const isCreator = b.creator_id === uid;
    const isMyDesk = b.boardman_id === uid;
    const pendingOffers = offers.filter((o) => o.bet_id === b.id && o.status === 'pending');
    const c = contacts[b.id];

    const winnerNick =
      b.status === 'settled'
        ? b.result === b.pick
          ? b.creator_nickname
          : b.challenger_nickname
        : null;

    return (
      <li key={b.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-emerald-700">
            {match?.match_number ? `Match ${match.match_number}: ` : ''}
            {home} vs {away}
          </span>
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${statusStyle[b.status] ?? ''}`}>
            {b.status}
          </span>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <div className="rounded-xl bg-emerald-50 p-2">
            <p className="text-[10px] uppercase text-slate-500">{b.creator_nickname}</p>
            <p className="text-sm font-bold text-slate-900">{creatorSide} to win</p>
          </div>
          <span className="text-xs font-bold text-slate-400">VS</span>
          <div className={`rounded-xl p-2 ${b.challenger_nickname ? 'bg-sky-50' : 'border border-dashed border-slate-300'}`}>
            <p className="text-[10px] uppercase text-slate-500">{b.challenger_nickname ?? 'Open slot'}</p>
            <p className="text-sm font-bold text-slate-900">{otherSide} to win</p>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-xs text-slate-600">
          <span>
            Stake <b>{formatNaira(b.stake)}</b> each
          </span>
          <span>
            Winner gets <b>{formatNaira(winnerGets)}</b>{' '}
            <span className="text-slate-400">
              ({b.fee_percent}% fee {formatNaira(fee)})
            </span>
          </span>
          <span>
            Boardman: <b>{b.boardman_nickname}</b>
          </span>
        </div>

        {b.status === 'settled' && winnerNick && (
          <p className="mt-2 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-800">
            Result: {b.result === 'home' ? home : away} won. Winner: {winnerNick}
          </p>
        )}
        {b.status === 'void' && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
            Void. Stakes should be refunded by the boardman.
          </p>
        )}

        {/* Bettor actions */}
        {profile?.role === 'bettor' && b.status === 'open' && !isCreator && (
          <div className="mt-2.5">
            {!mine ? (
              <button
                disabled={busy === b.id}
                onClick={() => run(b.id, () => supabase.rpc('take_bet', { p_bet_id: b.id }), 'Request sent to the boardman.')}
                className="w-full rounded-xl bg-emerald-800 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                Take this bet ({otherSide} to win)
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-sky-700">You asked to take this. Waiting for the boardman.</span>
                <button
                  onClick={() => run(b.id, () => supabase.rpc('withdraw_offer', { p_bet_id: b.id }), 'Request withdrawn.')}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-700"
                >
                  Withdraw
                </button>
              </div>
            )}
          </div>
        )}

        {isCreator && b.status === 'open' && (
          <div className="mt-2.5 flex items-center justify-between text-xs">
            <span className="text-slate-500">{b.offers_count} waiting for approval</span>
            <button
              onClick={() => run(b.id, () => supabase.rpc('cancel_bet', { p_bet_id: b.id }), 'Bet cancelled.')}
              className="rounded-lg border border-rose-300 px-2.5 py-1 font-semibold text-rose-700"
            >
              Cancel bet
            </button>
          </div>
        )}

        {/* Boardman actions */}
        {isMyDesk && b.status === 'open' && (
          <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5">
            <p className="text-xs font-bold text-slate-700">Approve one person ({pendingOffers.length} asking)</p>
            {pendingOffers.length === 0 && <p className="text-xs text-slate-400">Nobody has taken this yet.</p>}
            {pendingOffers.map((o) => (
              <div key={o.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs">
                <span className="font-semibold">{o.nickname}</span>
                <span className="flex gap-1.5">
                  <button
                    onClick={() => run(o.id, () => supabase.rpc('approve_offer', { p_offer_id: o.id }), `${o.nickname} approved.`)}
                    className="rounded-lg bg-emerald-700 px-2.5 py-1 font-semibold text-white"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => run(o.id, () => supabase.rpc('reject_offer', { p_offer_id: o.id }), 'Rejected.')}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-700"
                  >
                    Reject
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}

        {isMyDesk && b.status === 'matched' && (
          <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5">
            <p className="text-xs font-bold text-slate-700">
              {match?.status === 'finished' ? 'Match finished. Mark who won:' : 'Waiting for the match to finish.'}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                disabled={match?.status !== 'finished' || busy === b.id}
                onClick={() => run(b.id, () => supabase.rpc('settle_bet', { p_bet_id: b.id, p_result: 'home' }), 'Result recorded.')}
                className="rounded-lg bg-slate-900 px-1 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                {home} won
              </button>
              <button
                disabled={match?.status !== 'finished' || busy === b.id}
                onClick={() => run(b.id, () => supabase.rpc('settle_bet', { p_bet_id: b.id, p_result: 'away' }), 'Result recorded.')}
                className="rounded-lg bg-slate-900 px-1 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
              >
                {away} won
              </button>
              <button
                disabled={busy === b.id}
                onClick={() => run(b.id, () => supabase.rpc('settle_bet', { p_bet_id: b.id, p_result: 'void' }), 'Marked void.')}
                className="rounded-lg border border-amber-400 px-1 py-1.5 text-xs font-semibold text-amber-800"
              >
                Draw / void
              </button>
            </div>
          </div>
        )}

        {/* Contacts */}
        {uid && (isMyDesk || isCreator || b.challenger_id === uid || mine) && b.status !== 'void' && (
          <div className="mt-2.5">
            {!c ? (
              <button
                onClick={() => showContacts(b.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {isMyDesk ? 'Show bettor details' : 'Show boardman number to send stake'}
              </button>
            ) : (
              <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
                {c.boardman_phone1 && !isMyDesk && (
                  <p>
                    Send stake to <b>{c.boardman_nickname}</b>: <b>{c.boardman_phone1}</b>
                    {c.boardman_phone2 ? ` / ${c.boardman_phone2}` : ''}
                  </p>
                )}
                {isMyDesk && c.creator_phone1 && (
                  <div className="space-y-1.5">
                    {(['creator', 'challenger'] as const).map((side) => {
                      const r = c as Record<string, string | null | undefined>;
                      if (!r[`${side}_phone1`]) return null;
                      return (
                        <p key={side}>
                          <b>{r[`${side}_nickname`]}</b> ({r[`${side}_name`]}): {r[`${side}_phone1`]}
                          {r[`${side}_phone2`] ? ` / ${r[`${side}_phone2`]}` : ''}
                          <br />
                          <span className="text-slate-500">{r[`${side}_account`]}</span>
                        </p>
                      );
                    })}
                  </div>
                )}
                {isMyDesk && !c.creator_phone1 && (
                  <p className="text-slate-500">Bettor details appear after you approve someone.</p>
                )}
              </div>
            )}
          </div>
        )}
      </li>
    );
  };

  const tabBtn = (v: View, label: string, show = true) =>
    show && (
      <button
        key={v}
        type="button"
        onClick={() => setView(v)}
        className={`flex-1 rounded-lg py-2 text-xs font-semibold ${
          view === v ? 'bg-white text-emerald-950 shadow-sm' : 'text-emerald-100 hover:bg-emerald-800/40'
        }`}
      >
        {label}
      </button>
    );

  return (
    <div className="min-h-screen pb-16">
      <header className="sticky top-0 z-20 bg-emerald-900 text-white shadow">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="rounded-lg border border-emerald-700 p-1.5 hover:bg-emerald-800" title="Back to tournament">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base font-extrabold leading-none">Outside Betting</h1>
              <p className="mt-0.5 text-[11px] text-emerald-200">
                {profile ? `${profile.nickname} (${profile.role})` : 'MOPDATEC Cup'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={loadAll} className="rounded-lg border border-emerald-700 p-1.5 hover:bg-emerald-800" title="Refresh">
              <RefreshCw className="h-4 w-4" />
            </button>
            {user && (
              <button
                onClick={signOut}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-emerald-800"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-3 pt-4 sm:px-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          This page only <b>records</b> bets. No money moves here. Stakes are sent to the boardman by phone and the
          boardman pays the winner. Boardman fee is <b>{FEE_PERCENT}%</b> of the pot. 18+ only. Bet responsibly.
        </div>

        {msg && (
          <p className={`rounded-lg px-3 py-2 text-xs font-semibold ${msg.bad ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-800'}`}>
            {msg.text}
          </p>
        )}

        {!authReady ? (
          <p className="text-center text-xs text-slate-500">Loading...</p>
        ) : !user ? (
          <AuthPanel onDone={loadAll} />
        ) : !profile ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
            You are signed in as {user.email}, but this account has no betting profile. Sign out and register as a bettor
            or boardman with a different email.
          </div>
        ) : isBoardman && profile.boardman_status !== 'approved' ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs text-slate-700">
            {profile.boardman_status === 'rejected'
              ? 'Your boardman registration was not approved. Contact the admin.'
              : 'Your boardman account is waiting for admin approval. You will appear on the page once approved.'}
          </div>
        ) : null}

        {profile?.role === 'bettor' && (
          <form onSubmit={postBet} className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">Post a bet</h2>
            <select
              value={matchId}
              onChange={(e) => setMatchId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Choose an upcoming match</option>
              {bettableMatches.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.match_number ? `#${m.match_number} ` : ''}
                  {teamName(m.home_team)} vs {teamName(m.away_team)}
                </option>
              ))}
            </select>
            {matchId && (
              <div className="grid grid-cols-2 gap-2">
                {(['home', 'away'] as const).map((side) => {
                  const m = matchMap.get(matchId);
                  const name = teamName(side === 'home' ? m?.home_team ?? null : m?.away_team ?? null);
                  return (
                    <button
                      type="button"
                      key={side}
                      onClick={() => setPick(side)}
                      className={`rounded-xl border px-2 py-2 text-xs font-semibold ${
                        pick === side ? 'border-emerald-700 bg-emerald-50 text-emerald-900' : 'border-slate-300 text-slate-700'
                      }`}
                    >
                      {name} to win
                    </button>
                  );
                })}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={MIN_STAKE}
                value={stake}
                onChange={(e) => setStake(e.target.value)}
                placeholder="Stake (₦)"
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={boardmanId}
                onChange={(e) => setBoardmanId(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Choose boardman</option>
                {boardmen.map((bm) => (
                  <option key={bm.user_id} value={bm.user_id}>
                    {bm.nickname}
                  </option>
                ))}
              </select>
            </div>
            {parseInt(stake, 10) >= MIN_STAKE && (
              <p className="text-xs text-slate-500">
                If you win you get {formatNaira(payoutFor(parseInt(stake, 10), FEE_PERCENT).winnerGets)} (both stakes minus the{' '}
                {FEE_PERCENT}% fee).
              </p>
            )}
            <button
              type="submit"
              disabled={busy === 'new'}
              className="w-full rounded-xl bg-emerald-900 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              Post bet
            </button>
          </form>
        )}

        <div className="flex gap-1 rounded-xl bg-emerald-900 p-1">
          {tabBtn('open', 'Open bets')}
          {tabBtn('mine', 'My bets', !!profile)}
          {tabBtn('desk', 'My desk', !!approvedBoardman)}
          {tabBtn('done', 'Results')}
        </div>

        <ul className="space-y-3">
          {visibleBets.length === 0 ? (
            <li className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-6 text-center text-xs text-slate-500">
              Nothing here yet.
            </li>
          ) : (
            visibleBets.map(renderBet)
          )}
        </ul>

        {boardmen.length > 0 && (
          <p className="text-center text-[11px] text-slate-500">
            Approved boardmen: {boardmen.map((b) => b.nickname).join(', ')}
          </p>
        )}
      </main>
    </div>
  );
}
