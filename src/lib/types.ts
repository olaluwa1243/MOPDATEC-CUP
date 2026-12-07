export type MatchStatus = 'upcoming' | 'live' | 'finished';
export type MatchStage = 'group' | 'semi' | 'final' | 'penalty';

export interface Group {
  id: string;
  name: string;
}

export interface Team {
  id: string;
  name: string;
  group_id: string;
}

export interface Match {
  id: string;
  group_id: string | null;
  home_team: string;
  away_team: string;
  home_score: number | null;
  away_score: number | null;
  status: MatchStatus;
  match_date: string | null;
  stage: MatchStage;
  created_at: string;
  match_number: number | null;
  home_yellow: number;
  away_yellow: number;
  home_red: number;
  away_red: number;
  home_corners: number;
  away_corners: number;
}

export interface StandingRow {
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
  isLive: boolean;
}

export type AdPosition = 'left' | 'right';

export interface Ad {
  id: string;
  title: string | null;
  image_url: string;
  storage_path: string | null;
  link_url: string | null;
  position: AdPosition;
  active: boolean;
  sort_order: number;
  created_at: string;
}
