-- FORMULA TYPING - Initial PostgreSQL / Supabase Migration
-- Includes tables, indexes, public leaderboard view, and Row Level Security (RLS)

create extension if not exists "pgcrypto";

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  firebase_uid text unique not null,
  display_name text not null check (char_length(display_name) between 2 and 24),
  avatar_color text not null default '#E10600',
  xp integer not null default 0 check (xp >= 0),
  level integer not null default 1 check (level >= 1),
  coins integer not null default 150 check (coins >= 0),
  wins integer not null default 0 check (wins >= 0),
  losses integer not null default 0 check (losses >= 0),
  total_races integer not null default 0 check (total_races >= 0),
  best_wpm integer not null default 0 check (best_wpm >= 0),
  avg_accuracy integer not null default 100 check (avg_accuracy between 0 and 100),
  current_city text not null default 'miami',
  city_progress jsonb not null default '{
    "miami": {"wins": 0, "races": 0, "bestWpm": 0, "unlocked": true},
    "monaco": {"wins": 0, "races": 0, "bestWpm": 0, "unlocked": false},
    "singapore": {"wins": 0, "races": 0, "bestWpm": 0, "unlocked": false},
    "tokyo": {"wins": 0, "races": 0, "bestWpm": 0, "unlocked": false},
    "london": {"wins": 0, "races": 0, "bestWpm": 0, "unlocked": false},
    "saopaulo": {"wins": 0, "races": 0, "bestWpm": 0, "unlocked": false},
    "india": {"wins": 0, "races": 0, "bestWpm": 0, "unlocked": false}
  }'::jsonb,
  car_customization jsonb not null default '{
    "bodyId": "veloce-mk1",
    "primaryColor": "#E10600",
    "secondaryColor": "#151922",
    "accentColor": "#F5F7FA",
    "wheelColor": "#9CA3AF",
    "paintScheme": "two-tone",
    "decal": "number",
    "raceNumber": 7
  }'::jsonb,
  car_upgrades jsonb not null default '{
    "engine": 1,
    "turbo": 1,
    "tyres": 1,
    "gearbox": 1
  }'::jsonb,
  unlocked_bodies jsonb not null default '["veloce-mk1"]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.race_history (
  id uuid primary key default gen_random_uuid(),
  room_id text not null,
  city_id text not null,
  player_id uuid not null references public.players(id) on delete cascade,
  position integer not null check (position >= 1),
  wpm integer not null check (wpm >= 0),
  accuracy integer not null check (accuracy between 0 and 100),
  distance numeric(10, 2) not null default 0,
  finish_time_ms integer,
  coins_earned integer not null default 0,
  xp_earned integer not null default 0,
  created_at timestamptz not null default now()
);

-- Indexes for fast profile lookups, matchmaking telemetry, and leaderboard sorting
create index if not exists idx_players_firebase_uid on public.players(firebase_uid);
create index if not exists idx_players_leaderboard on public.players(wins desc, best_wpm desc, xp desc);
create index if not exists idx_race_history_player_created on public.race_history(player_id, created_at desc);
create index if not exists idx_race_history_city_created on public.race_history(city_id, created_at desc);

-- Automatically update updated_at timestamp
create or replace function public.set_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_players_updated_at on public.players;
create trigger trg_players_updated_at
  before update on public.players
  for each row execute function public.set_updated_at();

-- Public anonymized leaderboard view (never exposes firebase_uid or PII)
create or replace view public.public_leaderboard as
select
  row_number() over (order by wins desc, best_wpm desc, xp desc) as rank,
  id as player_id,
  display_name,
  wins,
  best_wpm,
  avg_accuracy,
  xp,
  level,
  car_customization->>'bodyId' as car_body,
  car_customization->>'primaryColor' as primary_color
from public.players
order by wins desc, best_wpm desc, xp desc
limit 100;

-- Row Level Security (RLS)
alter table public.players enable row level security;
alter table public.race_history enable row level security;

-- Deny direct public/anon table reads & writes; authoritative Node.js server uses service_role key
drop policy if exists "Service role full access players" on public.players;
create policy "Service role full access players"
  on public.players
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

drop policy if exists "Service role full access race_history" on public.race_history;
create policy "Service role full access race_history"
  on public.race_history
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');
