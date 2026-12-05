import PublicTournamentView from '@/components/PublicTournamentView';
import { supabase } from '@/lib/supabase';
import { Ad, Group, Match, Team } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [groupsRes, teamsRes, matchesRes, adsRes] = await Promise.all([
    supabase.from('groups').select('*').order('name'),
    supabase.from('teams').select('*').order('name'),
    supabase.from('matches').select('*').order('match_number', { ascending: true, nullsFirst: false }),
    supabase
      .from('partners')
      .select('*')
      .eq('active', true)
      .order('sort_order')
      .order('created_at'),
  ]);

  const groups: Group[] = groupsRes.data ?? [];
  const teams: Team[] = teamsRes.data ?? [];
  const matches: Match[] = matchesRes.data ?? [];
  const ads: Ad[] = adsRes.data ?? [];

  return (
    <PublicTournamentView
      initialGroups={groups}
      initialTeams={teams}
      initialMatches={matches}
      initialAds={ads}
    />
  );
}
