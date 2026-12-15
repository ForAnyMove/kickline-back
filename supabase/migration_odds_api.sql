-- Migration: The Odds API v4 Multi-Sport, Markets (1X2 / Totals / Double Chance), Tier State & Bet Settlement
-- Run this script once in Supabase Dashboard -> SQL Editor

-- 1. Extend sport_leagues for The Odds API mapping
alter table public.sport_leagues
  add column if not exists odds_api_key text,
  add column if not exists has_draw boolean not null default true,
  add column if not exists active boolean not null default true;

-- 2. Allow 2-way sports (NBA, Tennis, UFC, Boxing, Baseball) where Draw (odds_x) is NULL,
--    and add live scores, commence_time, and Totals (Over/Under) market columns
alter table public.sport_matches
  alter column odds_x drop not null;

alter table public.sport_matches
  add column if not exists commence_time timestamptz,
  add column if not exists completed boolean not null default false,
  add column if not exists home_score int,
  add column if not exists away_score int,
  add column if not exists total_line numeric(6, 2),
  add column if not exists odds_over numeric(6, 2),
  add column if not exists odds_under numeric(6, 2),
  add column if not exists bookmaker text,
  add column if not exists updated_at timestamptz not null default now();

-- 3. Expand outcome check constraints on recommended_bet_legs and bet_picks
--    to support 1X2, Double Chance (1X, 12, X2), and Totals (Over, Under)
alter table public.recommended_bet_legs
  drop constraint if exists recommended_bet_legs_outcome_check;

alter table public.recommended_bet_legs
  add constraint recommended_bet_legs_outcome_check
  check (outcome in ('1', 'X', '2', '1X', '12', 'X2', 'Over', 'Under'));

alter table public.bet_picks
  drop constraint if exists bet_picks_outcome_check;

alter table public.bet_picks
  add constraint bet_picks_outcome_check
  check (outcome in ('1', 'X', '2', '1X', '12', 'X2', 'Over', 'Under'));

alter table public.bet_picks
  add column if not exists total_line numeric(6, 2);

-- 4. Add bet settlement status to bets
alter table public.bets
  add column if not exists status text not null default 'pending'
    check (status in ('pending', 'won', 'lost', 'void')),
  add column if not exists settled_at timestamptz;

-- 5. Singleton table for Odds API sync state, quota tracking, and 1-click plan tier
create table if not exists public.odds_sync_state (
  id text primary key default 'singleton',
  plan_tier text not null default 'free'
    check (plan_tier in ('free', '20k', '100k', '5m', '15m')),
  last_prematch_sync_at timestamptz,
  last_live_sync_at timestamptz,
  credits_remaining int,
  credits_used int,
  synced_leagues_count int not null default 0,
  synced_matches_count int not null default 0,
  last_error text,
  updated_at timestamptz not null default now()
);

alter table public.odds_sync_state enable row level security;

insert into public.odds_sync_state (id, plan_tier)
values ('singleton', 'free')
on conflict (id) do nothing;

-- 6. Ensure role permissions & reload PostgREST schema cache
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on all tables in schema public to anon, authenticated;

notify pgrst, 'reload schema';
