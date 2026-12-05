import PublicTournamentView from '@/components/PublicTournamentView';
import { supabase } from '@/lib/supabase';
import { Group, Match, Team } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [groupsRes, teamsRes, matchesRes] = await Promise.all([
    supabase.from('groups').select('*').order('name'),
    supabase.from('teams').select('*').order('name'),
    supabase.from('matches').select('*').order('match_number', { ascending: true, nullsFirst: false }),
  ]);

  const groups: Group[] = groupsRes.data ?? [];
  const teams: Team[] = teamsRes.data ?? [];
  const matches: Match[] = matchesRes.data ?? [];

  return (
    <PublicTournamentView
      initialGroups={groups}
      initialTeams={teams}
      initialMatches={matches}
    />
  );
}
