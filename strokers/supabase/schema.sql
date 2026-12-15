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

-- Ranked runs, dealt by the start-run Edge Function. Each keeps the right answers
-- for its rounds, so submit-score can replay the run and work out the score itself.
-- Players can't read or write this table (RLS on, no policies, no grants): only the
-- functions, with the service role, can.
create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  ip_hash text,
  rounds jsonb not null,
  created_at timestamptz not null default now(),
  submitted_at timestamptz
);
create index if not exists runs_ip_idx on public.runs (ip_hash, created_at);
alter table public.runs enable row level security;
revoke all on public.runs from anon, authenticated;
grant all on public.runs to service_role;

-- Rate limiting now happens when a run is dealt (see start-run), so the old
-- per-IP submissions table is gone.
drop table if exists public.score_submissions;

-- The timestamp is set here, never by whoever inserts.
create or replace function public.scores_before_insert() returns trigger
language plpgsql as $$
begin
  new.created_at := now();
  return new;
end
$$;

drop trigger if exists scores_before_insert on public.scores;
create trigger scores_before_insert before insert on public.scores
for each row execute function public.scores_before_insert();

-- Row-level security: anyone may read scores. Nobody may add, change or delete them
-- directly: new scores come only from the submit-score Edge Function, which verifies
-- the run first. (You can still edit them from the dashboard.)
alter table public.scores enable row level security;

drop policy if exists "Scores are public" on public.scores;
create policy "Scores are public" on public.scores for select to anon, authenticated using (true);

drop policy if exists "Anyone can add a score" on public.scores;

revoke all on public.scores from anon, authenticated;
grant select (id, name, score, created_at) on public.scores to anon, authenticated;
grant all on public.scores to service_role;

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
