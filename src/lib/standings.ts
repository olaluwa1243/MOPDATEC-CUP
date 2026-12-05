import { Group, Match, StandingRow, Team } from './types';

export function computeGroupStandings(
  groups: Group[],
  teams: Team[],
  matches: Match[]
): Record<string, StandingRow[]> {
  const result: Record<string, StandingRow[]> = {};

  const sortedGroups = [...groups].sort((a, b) => a.name.localeCompare(b.name));

  for (const group of sortedGroups) {
    const groupTeams = teams.filter((t) => t.group_id === group.id);
    const map = new Map<string, StandingRow>();

    for (const team of groupTeams) {
      map.set(team.id, {
        teamId: team.id,
        teamName: team.name,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        pts: 0,
        isLive: false,
      });
    }

    const groupMatches = matches.filter(
      (m) =>
        m.stage === 'group' &&
        m.group_id === group.id &&
        (m.status === 'finished' || m.status === 'live')
    );

    for (const match of groupMatches) {
      const home = map.get(match.home_team);
      const away = map.get(match.away_team);
      if (!home || !away) continue;

      if (match.status === 'live') {
        home.isLive = true;
        away.isLive = true;
      }

      const hs = match.home_score ?? 0;
      const as = match.away_score ?? 0;

      home.played += 1;
      away.played += 1;

      home.gf += hs;
      home.ga += as;
      away.gf += as;
      away.ga += hs;

      if (hs > as) {
        home.won += 1;
        home.pts += 3;
        away.lost += 1;
      } else if (hs < as) {
        away.won += 1;
        away.pts += 3;
        home.lost += 1;
      } else {
        home.drawn += 1;
        away.drawn += 1;
        home.pts += 1;
        away.pts += 1;
      }
    }

    const rows = Array.from(map.values()).map((row) => ({
      ...row,
      gd: row.gf - row.ga,
    }));

    rows.sort((a, b) => {
      if (b.pts !== a.pts) return b.pts - a.pts;
      if (b.gd !== a.gd) return b.gd - a.gd;
      if (b.gf !== a.gf) return b.gf - a.gf;
      return a.teamName.localeCompare(b.teamName);
    });

    result[group.id] = rows;
  }

  return result;
}

export function formatMatchDate(isoDate: string | null): string {
  if (!isoDate) return 'Date TBD';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Date TBD';

  return new Intl.DateTimeFormat('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function compareMatchOrder(a: Match, b: Match): number {
  const an = a.match_number ?? Number.MAX_SAFE_INTEGER;
  const bn = b.match_number ?? Number.MAX_SAFE_INTEGER;
  if (an !== bn) return an - bn;
  if (a.match_date && b.match_date) {
    return new Date(a.match_date).getTime() - new Date(b.match_date).getTime();
  }
  return a.created_at.localeCompare(b.created_at);
}
