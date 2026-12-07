-- =====================================================================
-- MOPDATEC Cup: Outside Betting setup
-- Run this whole script once in Supabase SQL Editor.
-- The app only RECORDS bets. No money moves through the app.
-- =====================================================================

-- ---------- 1. PROFILES (bettors and boardmen) ----------
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('bettor', 'boardman')),
  full_name text not null check (length(trim(full_name)) >= 2),
  nickname text not null check (length(trim(nickname)) between 2 and 20),
  phone1 text not null check (length(trim(phone1)) >= 7),
  phone2 text,
  account_details text not null check (length(trim(account_details)) >= 5),
  boardman_status text check (boardman_status in ('pending', 'approved', 'rejected')),
  age_confirmed boolean not null check (age_confirmed),
  created_at timestamptz not null default now(),
  constraint boardman_has_status check ((role = 'boardman') = (boardman_status is not null))
);

create unique index if not exists profiles_nickname_key
  on public.profiles (lower(nickname));

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;

drop policy if exists "Own or admin read profiles" on public.profiles;
create policy "Own or admin read profiles"
  on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  r text;
begin
  if m ? 'nickname' then
    r := case when m->>'role' = 'boardman' then 'boardman' else 'bettor' end;
    insert into public.profiles
      (user_id, role, full_name, nickname, phone1, phone2, account_details, boardman_status, age_confirmed)
    values (
      new.id,
      r,
      trim(m->>'full_name'),
      trim(m->>'nickname'),
      trim(m->>'phone1'),
      nullif(trim(coalesce(m->>'phone2', '')), ''),
      trim(m->>'account_details'),
      case when r = 'boardman' then 'pending' else null end,
      coalesce((m->>'age_confirmed')::boolean, false)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 2. BETS and OFFERS ----------
create table if not exists public.bets (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete restrict,
  creator_id uuid not null references public.profiles(user_id) on delete restrict,
  pick text not null check (pick in ('home', 'away')),
  stake integer not null check (stake >= 100 and stake <= 10000000),
  fee_percent integer not null default 10 check (fee_percent between 0 and 50),
  boardman_id uuid not null references public.profiles(user_id) on delete restrict,
  challenger_id uuid references public.profiles(user_id) on delete restrict,
  status text not null default 'open'
    check (status in ('open', 'matched', 'settled', 'void', 'cancelled')),
  result text check (result in ('home', 'away', 'void')),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create table if not exists public.bet_offers (
  id uuid primary key default gen_random_uuid(),
  bet_id uuid not null references public.bets(id) on delete cascade,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  created_at timestamptz not null default now(),
  unique (bet_id, user_id)
);

alter table public.bets enable row level security;
alter table public.bet_offers enable row level security;
revoke all on public.bets from anon, authenticated;
revoke all on public.bet_offers from anon, authenticated;

-- ---------- 3. PUBLIC READ FUNCTIONS (safe columns only) ----------
create or replace function public.nickname_available(p_nickname text)
returns boolean
language sql security definer stable set search_path = public
as $$
  select not exists (
    select 1 from public.profiles where lower(nickname) = lower(trim(p_nickname))
  );
$$;

create or replace function public.list_boardmen()
returns table (user_id uuid, nickname text)
language sql security definer stable set search_path = public
as $$
  select p.user_id, p.nickname
  from public.profiles p
  where p.role = 'boardman' and p.boardman_status = 'approved'
  order by p.nickname;
$$;

create or replace function public.list_bets()
returns table (
  id uuid, match_id uuid, pick text, stake integer, fee_percent integer,
  status text, result text,
  creator_id uuid, creator_nickname text,
  boardman_id uuid, boardman_nickname text,
  challenger_id uuid, challenger_nickname text,
  offers_count integer, created_at timestamptz
)
language sql security definer stable set search_path = public
as $$
  select b.id, b.match_id, b.pick, b.stake, b.fee_percent, b.status, b.result,
         b.creator_id, c.nickname,
         b.boardman_id, bm.nickname,
         b.challenger_id, ch.nickname,
         (select count(*)::integer from public.bet_offers o
            where o.bet_id = b.id and o.status = 'pending'),
         b.created_at
  from public.bets b
  join public.profiles c on c.user_id = b.creator_id
  join public.profiles bm on bm.user_id = b.boardman_id
  left join public.profiles ch on ch.user_id = b.challenger_id
  where b.status <> 'cancelled'
  order by b.created_at desc;
$$;

create or replace function public.list_offers()
returns table (id uuid, bet_id uuid, user_id uuid, nickname text, status text, created_at timestamptz)
language sql security definer stable set search_path = public
as $$
  select o.id, o.bet_id, o.user_id, p.nickname, o.status, o.created_at
  from public.bet_offers o
  join public.profiles p on p.user_id = o.user_id
  join public.bets b on b.id = o.bet_id
  where o.status in ('pending', 'approved') and b.status <> 'cancelled'
  order by o.created_at;
$$;

-- ---------- 4. PRIVATE CONTACTS ----------
-- Participants see ONLY the boardman's phone (to send the stake).
-- The boardman (and admin) see the matched pair's phones + account details (to pay the winner).
create or replace function public.get_bet_contacts(p_bet_id uuid)
returns jsonb
language plpgsql security definer stable set search_path = public
as $$
declare
  uid uuid := auth.uid();
  b public.bets;
  adm boolean := public.is_admin();
  is_party boolean;
  res jsonb := '{}'::jsonb;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select * into b from public.bets where id = p_bet_id;
  if not found then raise exception 'Bet not found'; end if;

  is_party := uid = b.creator_id
    or uid = b.challenger_id
    or exists (
      select 1 from public.bet_offers o
      where o.bet_id = b.id and o.user_id = uid and o.status in ('pending', 'approved')
    );

  if is_party or uid = b.boardman_id or adm then
    select jsonb_build_object(
      'boardman_nickname', p.nickname,
      'boardman_phone1', p.phone1,
      'boardman_phone2', p.phone2
    ) into res
    from public.profiles p where p.user_id = b.boardman_id;
  end if;

  if (uid = b.boardman_id or adm)
     and b.status in ('matched', 'settled', 'void')
     and b.challenger_id is not null then
    res := coalesce(res, '{}'::jsonb)
      || coalesce((select jsonb_build_object(
            'creator_nickname', c.nickname, 'creator_name', c.full_name,
            'creator_phone1', c.phone1, 'creator_phone2', c.phone2,
            'creator_account', c.account_details)
          from public.profiles c where c.user_id = b.creator_id), '{}'::jsonb)
      || coalesce((select jsonb_build_object(
            'challenger_nickname', c.nickname, 'challenger_name', c.full_name,
            'challenger_phone1', c.phone1, 'challenger_phone2', c.phone2,
            'challenger_account', c.account_details)
          from public.profiles c where c.user_id = b.challenger_id), '{}'::jsonb);
  end if;

  return coalesce(res, '{}'::jsonb);
end;
$$;

-- ---------- 5. ACTIONS ----------
create or replace function public.create_bet(
  p_match_id uuid, p_pick text, p_stake integer, p_boardman_id uuid
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  me public.profiles;
  m public.matches;
  new_id uuid;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select * into me from public.profiles where user_id = uid;
  if not found or me.role <> 'bettor' then
    raise exception 'Only registered bettors can post bets';
  end if;
  select * into m from public.matches where id = p_match_id;
  if not found then raise exception 'Match not found'; end if;
  if m.status <> 'upcoming' then raise exception 'Betting is closed for this match'; end if;
  if p_pick not in ('home', 'away') then raise exception 'Pick a team'; end if;
  if p_stake is null or p_stake < 100 then raise exception 'Minimum stake is 100'; end if;
  if not exists (
    select 1 from public.profiles
    where user_id = p_boardman_id and role = 'boardman' and boardman_status = 'approved'
  ) then
    raise exception 'Choose an approved boardman';
  end if;

  insert into public.bets (match_id, creator_id, pick, stake, boardman_id)
  values (p_match_id, uid, p_pick, p_stake, p_boardman_id)
  returning id into new_id;
  return new_id;
end;
$$;

create or replace function public.take_bet(p_bet_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  me public.profiles;
  b public.bets;
  m public.matches;
  o public.bet_offers;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  select * into me from public.profiles where user_id = uid;
  if not found or me.role <> 'bettor' then
    raise exception 'Only registered bettors can take bets';
  end if;
  select * into b from public.bets where id = p_bet_id;
  if not found then raise exception 'Bet not found'; end if;
  if b.status <> 'open' then raise exception 'This bet is no longer open'; end if;
  if b.creator_id = uid then raise exception 'You cannot take your own bet'; end if;
  select * into m from public.matches where id = b.match_id;
  if m.status <> 'upcoming' then raise exception 'Betting is closed for this match'; end if;

  select * into o from public.bet_offers where bet_id = p_bet_id and user_id = uid;
  if found then
    if o.status <> 'withdrawn' then raise exception 'You already took this bet'; end if;
    update public.bet_offers set status = 'pending', created_at = now() where id = o.id;
  else
    insert into public.bet_offers (bet_id, user_id) values (p_bet_id, uid);
  end if;
end;
$$;

create or replace function public.withdraw_offer(p_bet_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.bet_offers set status = 'withdrawn'
  where bet_id = p_bet_id and user_id = auth.uid() and status = 'pending';
  if not found then raise exception 'No pending request to withdraw'; end if;
end;
$$;

create or replace function public.cancel_bet(p_bet_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare b public.bets;
begin
  select * into b from public.bets where id = p_bet_id for update;
  if not found then raise exception 'Bet not found'; end if;
  if b.creator_id <> auth.uid() then raise exception 'Only the creator can cancel'; end if;
  if b.status <> 'open' then raise exception 'Only open bets can be cancelled'; end if;
  update public.bets set status = 'cancelled' where id = b.id;
  update public.bet_offers set status = 'rejected' where bet_id = b.id and status = 'pending';
end;
$$;

create or replace function public.approve_offer(p_offer_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  adm boolean := public.is_admin();
  o public.bet_offers;
  b public.bets;
  m public.matches;
begin
  select * into o from public.bet_offers where id = p_offer_id;
  if not found then raise exception 'Request not found'; end if;
  select * into b from public.bets where id = o.bet_id for update;
  if not adm then
    if uid is null or uid <> b.boardman_id then
      raise exception 'Only the selected boardman can approve';
    end if;
    if not exists (select 1 from public.profiles
                   where user_id = uid and boardman_status = 'approved') then
      raise exception 'Your boardman account is not approved';
    end if;
  end if;
  if b.status <> 'open' then raise exception 'Bet is no longer open'; end if;
  if o.status <> 'pending' then raise exception 'Request is no longer pending'; end if;
  select * into m from public.matches where id = b.match_id;
  if m.status <> 'upcoming' then raise exception 'Match already started'; end if;

  update public.bet_offers set status = 'approved' where id = o.id;
  update public.bet_offers set status = 'rejected'
    where bet_id = b.id and id <> o.id and status = 'pending';
  update public.bets set status = 'matched', challenger_id = o.user_id where id = b.id;
end;
$$;

create or replace function public.reject_offer(p_offer_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  o public.bet_offers;
  b public.bets;
begin
  select * into o from public.bet_offers where id = p_offer_id;
  if not found then raise exception 'Request not found'; end if;
  select * into b from public.bets where id = o.bet_id;
  if not public.is_admin() and (uid is null or uid <> b.boardman_id) then
    raise exception 'Only the selected boardman can reject';
  end if;
  if o.status <> 'pending' then raise exception 'Request is no longer pending'; end if;
  update public.bet_offers set status = 'rejected' where id = o.id;
end;
$$;

create or replace function public.settle_bet(p_bet_id uuid, p_result text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  b public.bets;
  m public.matches;
begin
  select * into b from public.bets where id = p_bet_id for update;
  if not found then raise exception 'Bet not found'; end if;
  if not public.is_admin() and (uid is null or uid <> b.boardman_id) then
    raise exception 'Only the selected boardman can mark the result';
  end if;
  if b.status <> 'matched' then raise exception 'Only matched bets can be settled'; end if;
  if p_result not in ('home', 'away', 'void') then raise exception 'Invalid result'; end if;
  select * into m from public.matches where id = b.match_id;
  if p_result <> 'void' and m.status <> 'finished' then
    raise exception 'The match is not finished yet';
  end if;
  update public.bets
    set status = case when p_result = 'void' then 'void' else 'settled' end,
        result = p_result,
        settled_at = now()
    where id = b.id;
end;
$$;

create or replace function public.update_my_profile(
  p_full_name text, p_phone1 text, p_phone2 text, p_account_details text
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  update public.profiles
    set full_name = trim(p_full_name),
        phone1 = trim(p_phone1),
        phone2 = nullif(trim(coalesce(p_phone2, '')), ''),
        account_details = trim(p_account_details)
    where user_id = auth.uid();
  if not found then raise exception 'No betting profile found'; end if;
end;
$$;

create or replace function public.admin_set_boardman_status(p_user_id uuid, p_status text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_status not in ('pending', 'approved', 'rejected') then
    raise exception 'Invalid status';
  end if;
  update public.profiles set boardman_status = p_status
    where user_id = p_user_id and role = 'boardman';
  if not found then raise exception 'Boardman not found'; end if;
end;
$$;

-- ---------- 6. PERMISSIONS ----------
revoke execute on function
  public.get_bet_contacts(uuid),
  public.create_bet(uuid, text, integer, uuid),
  public.take_bet(uuid),
  public.withdraw_offer(uuid),
  public.cancel_bet(uuid),
  public.approve_offer(uuid),
  public.reject_offer(uuid),
  public.settle_bet(uuid, text),
  public.update_my_profile(text, text, text, text),
  public.admin_set_boardman_status(uuid, text)
from public, anon;

grant execute on function
  public.get_bet_contacts(uuid),
  public.create_bet(uuid, text, integer, uuid),
  public.take_bet(uuid),
  public.withdraw_offer(uuid),
  public.cancel_bet(uuid),
  public.approve_offer(uuid),
  public.reject_offer(uuid),
  public.settle_bet(uuid, text),
  public.update_my_profile(text, text, text, text),
  public.admin_set_boardman_status(uuid, text)
to authenticated;

grant execute on function
  public.nickname_available(text),
  public.list_boardmen(),
  public.list_bets(),
  public.list_offers()
to anon, authenticated;

-- handle_new_user only runs from the auth trigger, never from the API
revoke execute on function public.handle_new_user() from public, anon, authenticated;
