-- Anonymous play counters for Disc Golf Arcade (spec: arcade-retention-streak.md
-- Part A). Paste this whole file into Supabase > SQL Editor > New query > Run.
-- Safe to run twice. No account, email, IP, user agent or player name is stored:
-- only the Central day index, a random per-browser id and an event name.
-- RLS on with no policies: writes go through the server action (service role).
create table if not exists public.arcade_events (
  id bigint generated always as identity primary key,
  day int not null,
  anon text not null check (char_length(anon) = 36),
  name text not null check (char_length(name) <= 32),
  props jsonb not null default '{}'::jsonb check (pg_column_size(props) <= 400),
  created_at timestamptz not null default now()
);
alter table public.arcade_events enable row level security;
revoke all on public.arcade_events from anon, authenticated;
create index if not exists arcade_events_day_anon_idx on public.arcade_events (day, anon);
create index if not exists arcade_events_anon_day_idx on public.arcade_events (anon, day);

-- Aggregates only, for GET /api/stats (last 30 days from p_from).
create or replace function public.arcade_event_stats(p_from int)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with firsts as (
    select anon, min(day) as d0 from arcade_events group by anon
  ), active as (
    select distinct day, anon from arcade_events where day >= p_from
  ), daily as (
    select distinct day, anon from arcade_events where name = 'daily_finish' and day >= p_from
  )
  select jsonb_build_object(
    'from', p_from,
    'dau', coalesce((select jsonb_object_agg(day, n order by day) from (
      select day, count(*) n from active group by day) t), '{}'::jsonb),
    'new_anons', coalesce((select jsonb_object_agg(d0, n order by d0) from (
      select d0, count(*) n from firsts where d0 >= p_from group by d0) t), '{}'::jsonb),
    'events', coalesce((select jsonb_object_agg(name, jsonb_build_object('n', n, 'anons', a)) from (
      select name, count(*) n, count(distinct anon) a from arcade_events where day >= p_from group by name) t), '{}'::jsonb),
    'cohorts', coalesce((select jsonb_agg(jsonb_build_object('day', d0, 'n', n, 'd1', d1, 'd7', d7) order by d0) from (
      select f.d0, count(*) n,
        count(*) filter (where exists (select 1 from active x where x.anon = f.anon and x.day = f.d0 + 1)) d1,
        count(*) filter (where exists (select 1 from active x where x.anon = f.anon and x.day = f.d0 + 7)) d7
      from firsts f where f.d0 >= p_from group by f.d0) t), '[]'::jsonb),
    'daily_return', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'finishers', n, 'back_next_day', b) order by day) from (
      select d.day, count(*) n,
        count(*) filter (where exists (select 1 from active x where x.anon = d.anon and x.day = d.day + 1)) b
      from daily d group by d.day) t), '[]'::jsonb)
  );
$$;
revoke all on function public.arcade_event_stats(int) from public, anon, authenticated;
grant execute on function public.arcade_event_stats(int) to service_role;
