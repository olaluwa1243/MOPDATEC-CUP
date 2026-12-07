'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { compareMatchOrder } from '@/lib/standings';
import AdsManager from '@/components/AdsManager';
import BoardmenManager from '@/components/BoardmenManager';
import MatchStatsEditor from '@/components/MatchStatsEditor';
import { Group, Match, MatchStage, MatchStatus, Team } from '@/lib/types';

function toLocalDateTimeInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function AdminPage() {
  const [authLoading, setAuthLoading] = useState(true);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Login form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);

  // Tournament data
  const [groups, setGroups] = useState<Group[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Knockout form state
  const [koStage, setKoStage] = useState<'semi' | 'final' | 'penalty'>('semi');
  const [koHomeTeam, setKoHomeTeam] = useState('');
  const [koAwayTeam, setKoAwayTeam] = useState('');
  const [koDate, setKoDate] = useState('');
  const [koSubmitting, setKoSubmitting] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const loadTournamentData = useCallback(async () => {
    const [gRes, tRes, mRes] = await Promise.all([
      supabase.from('groups').select('*').order('name'),
      supabase.from('teams').select('*').order('name'),
      supabase.from('matches').select('*').order('match_number', { ascending: true, nullsFirst: false }),
    ]);
    if (gRes.data) setGroups(gRes.data);
    if (tRes.data) setTeams(tRes.data);
    if (mRes.data) setMatches(mRes.data);
  }, []);

  const checkSessionAndAdmin = useCallback(async () => {
    setAuthLoading(true);
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      setUserEmail(null);
      setIsAdmin(false);
      setAuthLoading(false);
      return;
    }

    setUserEmail(session.user.email ?? null);

    const { data: adminRow } = await supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', session.user.id)
      .maybeSingle();

    const verified = Boolean(adminRow);
    setIsAdmin(verified);
    setAuthLoading(false);

    if (verified) {
      await loadTournamentData();
    }
  }, [loadTournamentData]);

  useEffect(() => {
    checkSessionAndAdmin();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      checkSessionAndAdmin();
    });
    return () => subscription.unsubscribe();
  }, [checkSessionAndAdmin]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginPending(true);

    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoginPending(false);
    if (error) {
      setLoginError(error.message);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setMatches([]);
  };

  const teamMap = useMemo(() => {
    const map = new Map<string, Team>();
    teams.forEach((t) => map.set(t.id, t));
    return map;
  }, [teams]);

  const groupMap = useMemo(() => {
    const map = new Map<string, Group>();
    groups.forEach((g) => map.set(g.id, g));
    return map;
  }, [groups]);

  const updateLocalMatch = (id: string, patch: Partial<Match>) => {
    setMatches((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const saveMatch = async (match: Match) => {
    setSavingId(match.id);
    const { error } = await supabase
      .from('matches')
      .update({
        home_score: match.home_score,
        away_score: match.away_score,
        status: match.status,
        match_date: match.match_date,
        home_yellow: match.home_yellow,
        away_yellow: match.away_yellow,
        home_red: match.home_red,
        away_red: match.away_red,
        home_corners: match.home_corners,
        away_corners: match.away_corners,
      })
      .eq('id', match.id);

    setSavingId(null);
    if (error) {
      showToast(`Error: ${error.message}`);
      return;
    }
    setSavedId(match.id);
    setTimeout(() => setSavedId(null), 1500);
    showToast('Match updated');
  };

  const handleStatusChange = async (match: Match, nextStatus: MatchStatus) => {
    const updated: Match = {
      ...match,
      status: nextStatus,
      home_score:
        nextStatus !== 'upcoming' && match.home_score === null ? 0 : match.home_score,
      away_score:
        nextStatus !== 'upcoming' && match.away_score === null ? 0 : match.away_score,
    };
    updateLocalMatch(match.id, updated);
    await saveMatch(updated);
  };

  const adjustScore = (
    match: Match,
    side: 'home_score' | 'away_score',
    delta: number
  ) => {
    const current = match[side] ?? 0;
    const next = Math.max(0, current + delta);
    updateLocalMatch(match.id, { [side]: next });
  };

  const handleAddKnockout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!koHomeTeam || !koAwayTeam) {
      showToast('Select both teams');
      return;
    }
    if (koHomeTeam === koAwayTeam) {
      showToast('Home and away teams must be different');
      return;
    }

    setKoSubmitting(true);
    const { data, error } = await supabase
      .from('matches')
      .insert({
        group_id: null,
        home_team: koHomeTeam,
        away_team: koAwayTeam,
        status: 'upcoming',
        stage: koStage as MatchStage,
        match_date: koDate ? new Date(koDate).toISOString() : null,
      })
      .select()
      .single();

    setKoSubmitting(false);
    if (error) {
      showToast(`Error: ${error.message}`);
      return;
    }

    if (data) {
      setMatches((prev) => [...prev, data as Match]);
      setKoHomeTeam('');
      setKoAwayTeam('');
      setKoDate('');
      showToast('Knockout match added');
    }
  };

  const handleDeleteMatch = async (id: string) => {
    const { error } = await supabase.from('matches').delete().eq('id', id);
    if (error) {
      showToast(`Error: ${error.message}`);
      return;
    }
    setMatches((prev) => prev.filter((m) => m.id !== id));
    showToast('Match deleted');
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Checking authentication...
      </div>
    );
  }

  // Not signed in -> Login Screen
  if (!userEmail) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-900 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">MOPDATEC Admin</h1>
              <p className="text-xs text-slate-500">Sign in to manage scores</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@mopdatec.com"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
              />
            </div>

            {loginError && (
              <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loginPending}
              className="w-full rounded-xl bg-emerald-900 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {loginPending ? 'Signing in...' : 'Sign In'}
            </button>
          </form>

          <Link
            href="/"
            className="mt-4 flex items-center justify-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to public tournament page
          </Link>
        </div>
      </div>
    );
  }

  // Signed in, but not in public.admins
  if (!isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-rose-700">Access Denied</h1>
          <p className="mt-2 text-xs text-slate-600">
            Signed in as <span className="font-semibold">{userEmail}</span>, which is not
            registered as a MOPDATEC Cup admin.
          </p>
          <div className="mt-5 flex gap-2">
            <Link
              href="/"
              className="flex-1 rounded-xl border border-slate-300 py-2 text-xs font-semibold text-slate-700"
            >
              Public View
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex-1 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
              title="Public view"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">
                MOPDATEC Cup Admin
              </h1>
              <p className="text-[11px] text-slate-500">{userEmail}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}

      <main className="mx-auto max-w-3xl space-y-6 px-3 pt-4 sm:px-4">
        <BoardmenManager />

        {/* Add Knockout Match Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
            <Plus className="h-4 w-4 text-emerald-700" />
            Add Knockout Match
          </h2>

          <form onSubmit={handleAddKnockout} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Stage
              </label>
              <select
                value={koStage}
                onChange={(e) => setKoStage(e.target.value as 'semi' | 'final' | 'penalty')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="semi">Semi-Final</option>
                <option value="final">Final</option>
                <option value="penalty">Penalty Shootout</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Match Date & Time (Optional)
              </label>
              <input
                type="datetime-local"
                value={koDate}
                onChange={(e) => setKoDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Home Team
              </label>
              <select
                required
                value={koHomeTeam}
                onChange={(e) => setKoHomeTeam(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Away Team
              </label>
              <select
                required
                value={koAwayTeam}
                onChange={(e) => setKoAwayTeam(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select team...</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id} disabled={t.id === koHomeTeam}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={koSubmitting}
                className="w-full rounded-xl bg-emerald-900 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
              >
                {koSubmitting ? 'Adding...' : 'Add Match'}
              </button>
            </div>
          </form>
        </section>

        {/* Ads & Sponsors */}
        <AdsManager onToast={showToast} />

        {/* All Matches Editor */}
        <section className="space-y-3">
          <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
            Manage Matches ({matches.length})
          </h2>

          {[...matches].sort(compareMatchOrder).map((match) => {
            const homeName = teamMap.get(match.home_team)?.name ?? 'TBD';
            const awayName = teamMap.get(match.away_team)?.name ?? 'TBD';
            const label =
              match.stage === 'group'
                ? groupMap.get(match.group_id ?? '')?.name ?? 'Group'
                : match.stage === 'semi'
                ? 'Semi-Final'
                : match.stage === 'penalty'
                ? 'Penalty Shootout'
                : 'Final';
            const fullLabel = match.match_number
              ? `Match ${match.match_number} · ${label}`
              : label;

            return (
              <div
                key={match.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">
                    {fullLabel}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {(['upcoming', 'live', 'finished'] as MatchStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => handleStatusChange(match, st)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition ${
                          match.status === st
                            ? st === 'live'
                              ? 'bg-rose-600 text-white'
                              : st === 'finished'
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {st === 'finished' ? 'FT' : st}
                      </button>
                    ))}

                    {match.stage !== 'group' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteMatch(match.id)}
                        title="Delete knockout match"
                        className="ml-1 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Score Controls */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Home */}
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {homeName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustScore(match, 'home_score', -1)}
                        className="h-8 w-8 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 active:scale-95"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={match.home_score ?? ''}
                        placeholder="-"
                        onChange={(e) =>
                          updateLocalMatch(match.id, {
                            home_score:
                              e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="h-8 w-12 rounded-lg border border-slate-300 bg-white text-center text-sm font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => adjustScore(match, 'home_score', 1)}
                        className="h-8 w-8 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 active:scale-95"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Away */}
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {awayName}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustScore(match, 'away_score', -1)}
                        className="h-8 w-8 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 active:scale-95"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={match.away_score ?? ''}
                        placeholder="-"
                        onChange={(e) =>
                          updateLocalMatch(match.id, {
                            away_score:
                              e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                          })
                        }
                        className="h-8 w-12 rounded-lg border border-slate-300 bg-white text-center text-sm font-bold tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => adjustScore(match, 'away_score', 1)}
                        className="h-8 w-8 rounded-lg border border-slate-300 bg-white text-sm font-bold text-slate-700 active:scale-95"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <MatchStatsEditor
                  match={match}
                  homeName={homeName}
                  awayName={awayName}
                  onChange={(patch) => updateLocalMatch(match.id, patch)}
                />

                {/* Date & Save Row */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInput(match.match_date)}
                    onChange={(e) =>
                      updateLocalMatch(match.id, {
                        match_date: e.target.value
                          ? new Date(e.target.value).toISOString()
                          : null,
                      })
                    }
                    className="rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700"
                  />

                  <button
                    type="button"
                    onClick={() => saveMatch(match)}
                    disabled={savingId === match.id}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                  >
                    {savedId === match.id ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Saved
                      </>
                    ) : savingId === match.id ? (
                      'Saving...'
                    ) : (
                      'Save Changes'
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      </main>
    </div>
  );
}
