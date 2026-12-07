-- =====================================================================
-- MOPDATEC Cup: admin can void or delete any bet
-- Run once in Supabase SQL Editor, after admin-extras.sql.
-- =====================================================================

-- Void: open bets are cancelled (no money involved yet),
-- matched bets are marked void (stakes should be refunded by the boardman).
create or replace function public.admin_void_bet(p_bet_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare b public.bets;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into b from public.bets where id = p_bet_id for update;
  if not found then raise exception 'Bet not found'; end if;

  if b.status = 'open' then
    update public.bets set status = 'cancelled' where id = b.id;
    update public.bet_offers set status = 'rejected' where bet_id = b.id and status = 'pending';
  elsif b.status = 'matched' then
    update public.bets
      set status = 'void', result = 'void', settled_at = now()
      where id = b.id;
  else
    raise exception 'Only open or matched bets can be voided';
  end if;
end;
$$;

-- Delete a bet completely (its requests go with it). Works on any status.
create or replace function public.admin_delete_bet(p_bet_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  delete from public.bets where id = p_bet_id;
  if not found then raise exception 'Bet not found'; end if;
end;
$$;

revoke execute on function public.admin_void_bet(uuid), public.admin_delete_bet(uuid) from public, anon;
grant execute on function public.admin_void_bet(uuid), public.admin_delete_bet(uuid) to authenticated;
