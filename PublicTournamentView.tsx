'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Trophy, Calendar, Radio } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Ad, Group, Match, Team } from '@/lib/types';
import AdSlot from '@/components/AdSlot';
import LiveWatch from '@/components/LiveWatch';
import { compareMatchOrder, computeGroupStandings, formatMatchDate } from '@/lib/standings';

interface Props {
  initialGroups: Group[];
  initialTeams: Team[];
  initialMatches: Match[];
  initialAds: Ad[];
}

type ActiveTab = 'standings' | 'fixtures' | 'knockout' | 'live';

export default function PublicTournamentView({
  initialGroups,
  initialTeams,
  initialMatches,
  initialAds,
}: Props) {
  const [groups] = useState<Group[]>(initialGroups);
  const [teams] = useState<Team[]>(initialTeams);
  const [matches, setMatches] = useState<Match[]>(initialMatches);
  const [activeTab, setActiveTab] = useState<ActiveTab>('standings');
  const [fixtureFilter, setFixtureFilter] = useState<string>('all');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [ads, setAds] = useState<Ad[]>(initialAds);

  // Keep ads fresh when an admin adds, hides or deletes one
  useEffect(() => {
    const refreshAds = async () => {
      const { data } = await supabase
        .from('partners')
        .select('*')
        .eq('active', true)
        .order('sort_order')
        .order('created_at');
      if (data) setAds(data as Ad[]);
    };
    const channel = supabase
      .channel('public-partners-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partners' }, () => {
        refreshAds();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const leftAds = useMemo(() => ads.filter((a) => a.position === 'left'), [ads]);
  const rightAds = useMemo(() => ads.filter((a) => a.position === 'right'), [ads]);

  // Realtime subscription to matches table
  useEffect(() => {
    const channel = supabase
      .channel('public-matches-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const created = payload.new as Match;
            setMatches((prev) =>
              prev.some((m) => m.id === created.id) ? prev : [...prev, created]
            );
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Match;
            setMatches((prev) =>
              prev.map((m) => (m.id === updated.id ? updated : m))
            );
          } else if (payload.eventType === 'DELETE') {
            const removed = payload.old as { id: string };
            setMatches((prev) => prev.filter((m) => m.id !== removed.id));
          }
        }
      )
      .subscribe((status) => {
        setRealtimeConnected(status === 'SUBSCRIBED');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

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

  const sortedGroups = useMemo(
    () => [...groups].sort((a, b) => a.name.localeCompare(b.name)),
    [groups]
  );

  const standings = useMemo(
    () => computeGroupStandings(groups, teams, matches),
    [groups, teams, matches]
  );

  const liveMatches = useMemo(
    () => matches.filter((m) => m.status === 'live'),
    [matches]
  );

  const sortedMatches = useMemo(
    () => [...matches].sort(compareMatchOrder),
    [matches]
  );

  const groupMatchesFiltered = useMemo(() => {
    const base = sortedMatches.filter((m) => m.stage === 'group');
    if (fixtureFilter === 'all') return base;
    return base.filter((m) => m.group_id === fixtureFilter);
  }, [sortedMatches, fixtureFilter]);

  const knockoutMatches = useMemo(
    () => sortedMatches.filter((m) => m.stage === 'semi' || m.stage === 'final' || m.stage === 'penalty'),
    [sortedMatches]
  );

  const renderStatusBadge = (status: Match['status']) => {
    if (status === 'live') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-rose-700">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-600" />
          Live
        </span>
      );
    }
    if (status === 'finished') {
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-emerald-800">
          FT
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
        Upcoming
      </span>
    );
  };

  const renderMatchCard = (match: Match) => {
    const home = teamMap.get(match.home_team)?.name ?? 'TBD';
    const away = teamMap.get(match.away_team)?.name ?? 'TBD';
    const stageLabel =
      match.stage === 'group'
        ? groupMap.get(match.group_id ?? '')?.name ?? 'Group Stage'
        : match.stage === 'semi'
        ? 'Semi-Final'
        : match.stage === 'penalty'
        ? 'Penalty Shootout'
        : 'Final';
    const fullLabel = match.match_number
      ? `Match ${match.match_number} · ${stageLabel}`
      : stageLabel;

    const showScore = match.status === 'live' || match.status === 'finished';

    return (
      <div
        key={match.id}
        className={`rounded-2xl border bg-white p-3.5 shadow-sm transition ${
          match.status === 'live'
            ? 'border-rose-300 ring-1 ring-rose-200'
            : 'border-slate-200'
        }`}
      >
        <div className="mb-2.5 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="font-semibold text-emerald-700">{fullLabel}</span>
          <div className="flex items-center gap-2">
            <span>{formatMatchDate(match.match_date)}</span>
            {renderStatusBadge(match.status)}
          </div>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5">
          <div className="text-right text-sm font-semibold leading-tight text-slate-900 sm:text-base">
            {home}
          </div>

          <div
            className={`min-w-[64px] rounded-xl px-2.5 py-1.5 text-center font-bold tabular-nums ${
              match.status === 'live'
                ? 'bg-rose-600 text-white'
                : match.status === 'finished'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {showScore ? (
              <span className="text-base tracking-wider">
                {match.home_score ?? 0} - {match.away_score ?? 0}
              </span>
            ) : (
              <span className="text-xs font-semibold uppercase">vs</span>
            )}
          </div>

          <div className="text-left text-sm font-semibold leading-tight text-slate-900 sm:text-base">
            {away}
          </div>
        </div>

        {showScore && (
          <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
            {[
              { label: 'Yellow cards', h: match.home_yellow, a: match.away_yellow, chip: 'bg-yellow-400' },
              { label: 'Red cards', h: match.home_red, a: match.away_red, chip: 'bg-red-600' },
              { label: 'Corners', h: match.home_corners, a: match.away_corners, chip: 'bg-emerald-600' },
            ].map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-[1fr_auto_1fr] items-center gap-2.5 text-xs"
              >
                <span className="text-right font-bold tabular-nums text-slate-800">{row.h ?? 0}</span>
                <span className="flex w-28 items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
                  <span className={`inline-block h-3 w-2.5 rounded-[2px] ${row.chip}`} />
                  {row.label}
                </span>
                <span className="text-left font-bold tabular-nums text-slate-800">{row.a ?? 0}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen pb-12">
      {/* Sticky Mobile Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-800/20 bg-emerald-900 text-white shadow-sm">
        <div className="mx-auto max-w-3xl px-4 py-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 ring-1 ring-emerald-400/40">
                <Trophy className="h-5 w-5 text-amber-300" />
              </div>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight leading-none">
                  MOPDATEC Cup
                </h1>
                <p className="mt-0.5 text-[11px] text-emerald-200">
                  Official Tournament Hub
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/bets"
                className="rounded-full bg-amber-400 px-3 py-1 text-[11px] font-bold text-slate-900 hover:bg-amber-300"
              >
                Outside Betting
              </Link>
              <div className="flex items-center gap-1.5 rounded-full bg-emerald-950/60 px-2.5 py-1 text-[11px] font-medium text-emerald-100">
                <Radio
                  className={`h-3 w-3 ${
                    realtimeConnected ? 'text-emerald-400 animate-pulse' : 'text-slate-400'
                  }`}
                />
                <span>{realtimeConnected ? 'Live Sync' : 'Connecting'}</span>
              </div>
            </div>
          </div>

          {/* Primary Tabs */}
          <nav className="mt-3 grid grid-cols-4 gap-1 rounded-xl bg-emerald-950/50 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('standings')}
              className={`rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'standings'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-emerald-100 hover:bg-emerald-800/40'
              }`}
            >
              Standings
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('fixtures')}
              className={`rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'fixtures'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-emerald-100 hover:bg-emerald-800/40'
              }`}
            >
              Fixtures
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('knockout')}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'knockout'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-emerald-100 hover:bg-emerald-800/40'
              }`}
            >
              <span>Knockout</span>
              {knockoutMatches.length > 0 && (
                <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
                  {knockoutMatches.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('live')}
              className={`flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold transition sm:text-sm ${
                activeTab === 'live'
                  ? 'bg-white text-emerald-950 shadow-sm'
                  : 'text-emerald-100 hover:bg-emerald-800/40'
              }`}
            >
              <span>Live Watch</span>
            </button>
          </nav>
        </div>
      </header>

      <div className="mx-auto flex max-w-[1240px] justify-center gap-6 px-0 lg:px-4">
        {leftAds.length > 0 && (
          <aside className="hidden w-[200px] shrink-0 pt-4 lg:block">
            <div className="sticky top-36 space-y-3">
              {leftAds.map((ad) => (
                <AdSlot key={ad.id} ad={ad} />
              ))}
            </div>
          </aside>
        )}

      <main className="w-full max-w-3xl min-w-0 space-y-5 px-3 pt-4 sm:px-4 lg:px-0">
        {/* Mobile sponsor strip (side rails are desktop only) */}
        {ads.length > 0 && (
          <section className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-1 lg:hidden">
            {ads.map((ad) => (
              <div key={ad.id} className="w-44 shrink-0 snap-start">
                <AdSlot ad={ad} variant="strip" />
              </div>
            ))}
          </section>
        )}

        {/* Live Matches Spotlight */}
        {liveMatches.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wider text-rose-600">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
              <span>Playing Now</span>
            </div>
            <div className="space-y-2.5">{liveMatches.map(renderMatchCard)}</div>
          </section>
        )}

        {activeTab === 'live' && <LiveWatch />}

        {/* TAB 1: GROUP STANDINGS */}
        {activeTab === 'standings' && (
          <section className="space-y-4">
            {sortedGroups.map((group) => {
              const rows = standings[group.id] ?? [];
              return (
                <div
                  key={group.id}
                  className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
                    <h2 className="text-sm font-bold text-slate-900">{group.name}</h2>
                    <span className="text-[11px] font-medium text-slate-500">
                      W=3 · D=1 · L=0
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-semibold uppercase text-slate-500">
                          <th className="py-2.5 pl-3 pr-1.5 w-6">#</th>
                          <th className="py-2.5 pr-2">Team</th>
                          <th className="py-2.5 px-1.5 text-center">P</th>
                          <th className="py-2.5 px-1.5 text-center">W</th>
                          <th className="py-2.5 px-1.5 text-center">D</th>
                          <th className="py-2.5 px-1.5 text-center">L</th>
                          <th className="py-2.5 px-1.5 text-center">GF</th>
                          <th className="py-2.5 px-1.5 text-center">GA</th>
                          <th className="py-2.5 px-1.5 text-center">GD</th>
                          <th className="py-2.5 pl-1.5 pr-3 text-center font-bold text-slate-900">
                            Pts
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {rows.map((row, idx) => (
                          <tr
                            key={row.teamId}
                            className={idx === 0 ? 'bg-emerald-50/40' : ''}
                          >
                            <td className="py-2.5 pl-3 pr-1.5 font-semibold text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 pr-2 font-semibold text-slate-900 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span>{row.teamName}</span>
                                {row.isLive && (
                                  <span
                                    title="Playing live"
                                    className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500"
                                  />
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-1.5 text-center text-slate-700">
                              {row.played}
                            </td>
                            <td className="py-2.5 px-1.5 text-center text-slate-700">
                              {row.won}
                            </td>
                            <td className="py-2.5 px-1.5 text-center text-slate-700">
                              {row.drawn}
                            </td>
                            <td className="py-2.5 px-1.5 text-center text-slate-700">
                              {row.lost}
                            </td>
                            <td className="py-2.5 px-1.5 text-center text-slate-700">
                              {row.gf}
                            </td>
                            <td className="py-2.5 px-1.5 text-center text-slate-700">
                              {row.ga}
                            </td>
                            <td className="py-2.5 px-1.5 text-center text-slate-700">
                              {row.gd > 0 ? `+${row.gd}` : row.gd}
                            </td>
                            <td className="py-2.5 pl-1.5 pr-3 text-center font-extrabold text-emerald-900">
                              {row.pts}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* TAB 2: GROUP FIXTURES & RESULTS */}
        {activeTab === 'fixtures' && (
          <section className="space-y-3">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setFixtureFilter('all')}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  fixtureFilter === 'all'
                    ? 'bg-emerald-900 text-white'
                    : 'bg-white text-slate-700 border border-slate-200'
                }`}
              >
                All Groups
              </button>
              {sortedGroups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setFixtureFilter(g.id)}
                  className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                    fixtureFilter === g.id
                      ? 'bg-emerald-900 text-white'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>

            {groupMatchesFiltered.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No fixtures found.
              </div>
            ) : (
              <div className="space-y-2.5">
                {groupMatchesFiltered.map(renderMatchCard)}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: KNOCKOUT STAGE */}
        {activeTab === 'knockout' && (
          <section className="space-y-3">
            {knockoutMatches.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
                <Calendar className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                <p className="text-sm font-semibold text-slate-700">
                  Knockout fixtures not scheduled yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Semi-finals, the Final and penalty shootouts will appear here once group stage qualifiers are set.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {['final', 'semi', 'penalty'].map((stageKey) => {
                  const stageList = knockoutMatches.filter((m) => m.stage === stageKey);
                  if (stageList.length === 0) return null;
                  return (
                    <div key={stageKey} className="space-y-2">
                      <h2 className="px-1 text-xs font-bold uppercase tracking-wider text-slate-500">
                        {stageKey === 'final'
                          ? 'Final'
                          : stageKey === 'semi'
                          ? 'Semi-Finals'
                          : 'Penalty Shootouts'}
                      </h2>
                      <div className="space-y-2.5">
                        {stageList.map(renderMatchCard)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

        {rightAds.length > 0 && (
          <aside className="hidden w-[200px] shrink-0 pt-4 lg:block">
            <div className="sticky top-36 space-y-3">
              {rightAds.map((ad) => (
                <AdSlot key={ad.id} ad={ad} />
              ))}
            </div>
          </aside>
        )}
      </div>

    </div>
  );
}
