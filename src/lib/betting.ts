export const FEE_PERCENT = 10;
export const MIN_STAKE = 100;

export type BetStatus = 'open' | 'matched' | 'settled' | 'void' | 'cancelled';
export type BetSide = 'home' | 'away';

export interface Profile {
  user_id: string;
  role: 'bettor' | 'boardman';
  full_name: string;
  nickname: string;
  phone1: string;
  phone2: string | null;
  account_details: string;
  boardman_status: 'pending' | 'approved' | 'rejected' | null;
  created_at: string;
}

export interface Boardman {
  user_id: string;
  nickname: string;
}

export interface Bet {
  id: string;
  match_id: string;
  pick: BetSide;
  stake: number;
  fee_percent: number;
  status: BetStatus;
  result: 'home' | 'away' | 'void' | null;
  creator_id: string;
  creator_nickname: string;
  boardman_id: string;
  boardman_nickname: string;
  challenger_id: string | null;
  challenger_nickname: string | null;
  offers_count: number;
  created_at: string;
}

export interface BetOffer {
  id: string;
  bet_id: string;
  user_id: string;
  nickname: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn';
  created_at: string;
}

export interface BetContacts {
  boardman_nickname?: string;
  boardman_phone1?: string;
  boardman_phone2?: string | null;
  creator_nickname?: string;
  creator_name?: string;
  creator_phone1?: string;
  creator_phone2?: string | null;
  creator_account?: string;
  challenger_nickname?: string;
  challenger_name?: string;
  challenger_phone1?: string;
  challenger_phone2?: string | null;
  challenger_account?: string;
}

export function formatNaira(n: number): string {
  return '₦' + Math.round(n).toLocaleString('en-NG');
}

/** Pot is both stakes. Boardman keeps fee_percent of the pot, winner gets the rest. */
export function payoutFor(stake: number, feePercent: number) {
  const pot = stake * 2;
  const fee = Math.round((pot * feePercent) / 100);
  return { pot, fee, winnerGets: pot - fee };
}
