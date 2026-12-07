-- =====================================================================
-- MOPDATEC Cup: Live Watch (one stream for the whole tournament)
-- Run once in Supabase SQL Editor.
-- =====================================================================

create table if not exists public.stream_settings (
  id integer primary key default 1 check (id = 1),   -- only ever one row
  url text,
  title text,
  is_live boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.stream_settings (id) values (1) on conflict (id) do nothing;

alter table public.stream_settings enable row level security;

grant select on public.stream_settings to anon, authenticated;
grant insert, update on public.stream_settings to authenticated;

drop policy if exists "Anyone can read stream" on public.stream_settings;
create policy "Anyone can read stream"
  on public.stream_settings for select to anon, authenticated using (true);

drop policy if exists "Admins write stream" on public.stream_settings;
create policy "Admins write stream"
  on public.stream_settings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Live updates: the public tab changes the moment you flip the switch
do $$
begin
  alter publication supabase_realtime add table public.stream_settings;
exception when duplicate_object then null;
end $$;
