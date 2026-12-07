-- =====================================================================
-- MOPDATEC Cup: admin extras (bet list + delete boardman)
-- Run once in Supabase SQL Editor, after betting-setup.sql.
-- =====================================================================

-- Full bet list for the admin (includes cancelled bets)
create or replace function public.admin_list_bets()
returns table (
  id uuid, match_id uuid, pick text, stake integer, fee_percent integer,
  status text, result text,
  creator_nickname text, creator_phone1 text,
  boardman_nickname text,
  challenger_nickname text, challenger_phone1 text,
  created_at timestamptz, settled_at timestamptz
)
language plpgsql security definer stable set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return query
  select b.id, b.match_id, b.pick, b.stake, b.fee_percent, b.status, b.result,
         c.nickname, c.phone1,
         bm.nickname,
         ch.nickname, ch.phone1,
         b.created_at, b.settled_at
  from public.bets b
  join public.profiles c on c.user_id = b.creator_id
  join public.profiles bm on bm.user_id = b.boardman_id
  left join public.profiles ch on ch.user_id = b.challenger_id
  order by b.created_at desc;
end;
$$;

-- Delete a boardman account completely.
-- Blocked while the boardman still has open or matched bets (money may be involved).
-- Their finished history (settled, void, cancelled) is removed with them.
create or replace function public.admin_delete_boardman(p_user_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if not exists (select 1 from public.profiles where user_id = p_user_id and role = 'boardman') then
    raise exception 'Boardman not found';
  end if;
  if exists (
    select 1 from public.bets
    where boardman_id = p_user_id and status in ('open', 'matched')
  ) then
    raise exception 'This boardman still has open or matched bets. Settle or void them first.';
  end if;

  delete from public.bets where boardman_id = p_user_id;
  delete from auth.users where id = p_user_id;  -- profile is removed by cascade
end;
$$;

revoke execute on function public.admin_list_bets(), public.admin_delete_boardman(uuid) from public, anon;
grant execute on function public.admin_list_bets(), public.admin_delete_boardman(uuid) to authenticated;
