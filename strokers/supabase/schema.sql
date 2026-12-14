-- Global leaderboard for What The Strokes?
-- Run this once in your Supabase project: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run.

create table if not exists public.scores (
  id bigint generated always as identity primary key,
  name text not null,
  score integer not null,
  created_at timestamptz not null default now(),

  -- Three letters A–Z, as entered in the game.
  constraint scores_name_format check (name ~ '^[A-Z]{3}$'),
  -- Ranked rules (10 songs, 5s, 3 lives) cap a run at 25,500:
  -- 1000 × (1 + 1.25 + 1.5 + 1.75 + 2 × 6) for answers, + 2000 clear + 3000 lives + 3000 perfect.
  -- Keep this in step with src/utils/scoring.ts.
  constraint scores_score_range check (score > 0 and score <= 25500)
);

create index if not exists scores_score_idx on public.scores (score desc, created_at asc);

-- Initials the board won't show.
create or replace function public.scores_name_allowed(n text) returns boolean
language sql immutable as $$
  select n not in (
    'ASS', 'CUM', 'FAG', 'FUC', 'FUK', 'FUQ', 'KKK', 'KYS',
    'NIG', 'NGR', 'SHT', 'TIT', 'VAG', 'NAZ'
  )
$$;

alter table public.scores drop constraint if exists scores_name_clean;
alter table public.scores add constraint scores_name_clean check (public.scores_name_allowed(name));

-- Rate limiting: a hash of each submitter's IP, kept in its own table that players
-- can't read (RLS on, no policies), so it never shows up in queries or live updates.
create table if not exists public.score_submissions (
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists score_submissions_idx on public.score_submissions (ip_hash, created_at);
alter table public.score_submissions enable row level security;
revoke all on public.score_submissions from anon, authenticated;

-- The timestamp is set here, never by the client, and each IP may submit at most
-- 5 scores a minute.
create or replace function public.scores_before_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  headers json := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::json;
  ip text := trim(split_part(coalesce(headers ->> 'x-forwarded-for', headers ->> 'x-real-ip', ''), ',', 1));
  h text;
begin
  new.created_at := now();

  if ip <> '' then
    h := md5('wts-leaderboard:' || ip);
    if (
      select count(*) from public.score_submissions
      where ip_hash = h and created_at > now() - interval '1 minute'
    ) >= 5 then
      raise exception 'Too many scores submitted, try again in a minute' using errcode = 'P0001';
    end if;
    insert into public.score_submissions (ip_hash) values (h);
    -- Old entries are no use once they're out of the window.
    delete from public.score_submissions where created_at < now() - interval '1 hour';
  end if;

  return new;
end
$$;

drop trigger if exists scores_before_insert on public.scores;
create trigger scores_before_insert before insert on public.scores
for each row execute function public.scores_before_insert();

-- Row-level security: anyone may read and add scores; nobody may change or delete them
-- (you still can, from the dashboard).
alter table public.scores enable row level security;

drop policy if exists "Scores are public" on public.scores;
create policy "Scores are public" on public.scores for select to anon, authenticated using (true);

drop policy if exists "Anyone can add a score" on public.scores;
create policy "Anyone can add a score" on public.scores for insert to anon, authenticated with check (true);

-- Column grants: players can read every column but only fill in name and score.
revoke all on public.scores from anon, authenticated;
grant select (id, name, score, created_at) on public.scores to anon, authenticated;
grant insert (name, score) on public.scores to anon, authenticated;

-- Live updates: broadcast new scores to everyone with the leaderboard open.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'scores'
  ) then
    alter publication supabase_realtime add table public.scores;
  end if;
end
$$;
