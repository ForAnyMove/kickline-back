-- Kickline Casino & Sportsbook Supabase Schema
-- Run this script once in Supabase Dashboard -> SQL Editor

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  balance numeric(14, 2) not null default 50000,
  created_at timestamptz not null default now()
);

create table if not exists public.hero_offers (
  id text primary key,
  tag text not null,
  title_highlight text not null,
  title text not null,
  subtitle text not null,
  cta_label text not null,
  cta_path text not null,
  image_key text not null,
  sort_order int not null default 0
);

create table if not exists public.sport_categories (
  id text primary key,
  label text not null,
  icon text not null,
  live_count int,
  sort_order int not null default 0
);

create table if not exists public.sport_leagues (
  id text primary key,
  name text not null,
  country text not null,
  sport_id text not null default 'soccer',
  odds_api_key text,
  has_draw boolean not null default true,
  active boolean not null default true,
  is_top boolean not null default true,
  sort_order int not null default 0
);

create table if not exists public.sport_matches (
  id text primary key,
  league_id text not null references public.sport_leagues(id) on delete cascade,
  home_team text not null,
  away_team text not null,
  kickoff_label text not null,
  commence_time timestamptz,
  is_live boolean not null default false,
  completed boolean not null default false,
  home_score int,
  away_score int,
  live_minute text,
  score_or_time text not null,
  odds_1 numeric(6, 2) not null,
  odds_x numeric(6, 2),
  odds_2 numeric(6, 2) not null,
  total_line numeric(6, 2),
  odds_over numeric(6, 2),
  odds_under numeric(6, 2),
  bookmaker text,
  more_markets_count int not null default 18,
  status text not null default 'highlights',
  is_featured_home boolean not null default false,
  sort_order int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.recommended_bets (
  id text primary key,
  total_odds numeric(8, 2) not null,
  boost_label text not null,
  code text not null,
  sort_order int not null default 0
);

create table if not exists public.recommended_bet_legs (
  id text primary key,
  bet_id text not null references public.recommended_bets(id) on delete cascade,
  match_id text not null,
  pick_label text not null,
  match_label text not null,
  outcome text not null check (outcome in ('1', 'X', '2', '1X', '12', 'X2', 'Over', 'Under')),
  odds numeric(6, 2) not null,
  sort_order int not null default 0
);

create table if not exists public.lobby_categories (
  id text primary key,
  scope text not null check (scope in ('home_game', 'casino', 'virtuals')),
  slug text not null,
  title text not null,
  header_title text not null,
  count_label text not null,
  path text,
  image_key text not null,
  icon text,
  is_new boolean not null default false,
  sort_order int not null default 0
);

create table if not exists public.lobby_games (
  id text primary key,
  category_id text not null references public.lobby_categories(id) on delete cascade,
  category_ids text[] not null default '{}',
  title text not null,
  provider text not null,
  gradient text not null,
  image_key text not null,
  is_new boolean not null default false,
  sort_order int not null default 0
);

create table if not exists public.promotions (
  id text primary key,
  scope text not null check (scope in ('home', 'sport_carousel', 'sport', 'casino')),
  tags text[] not null default '{}',
  badge text,
  title_highlight text not null,
  title_rest text,
  description text not null,
  cta_label text not null,
  cta_path text not null,
  image_key text not null,
  sort_order int not null default 0
);

create table if not exists public.recent_winners (
  id text primary key,
  scope text not null check (scope in ('sport', 'lobby')),
  amount text not null,
  user_mask text not null,
  bet_type text,
  accent_color text,
  sort_order int not null default 0
);

create table if not exists public.bets (
  id uuid primary key default gen_random_uuid(),
  ticket_id text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  total_odds numeric(10, 2) not null,
  stake numeric(14, 2) not null,
  possible_win numeric(14, 2) not null,
  status text not null default 'pending' check (status in ('pending', 'won', 'lost', 'void')),
  settled_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bet_picks (
  id uuid primary key default gen_random_uuid(),
  bet_id uuid not null references public.bets(id) on delete cascade,
  match_id text not null,
  match_label text not null,
  outcome text not null check (outcome in ('1', 'X', '2', '1X', '12', 'X2', 'Over', 'Under')),
  total_line numeric(6, 2),
  odds numeric(6, 2) not null
);

create table if not exists public.odds_sync_state (
  id text primary key default 'singleton',
  plan_tier text not null default 'free' check (plan_tier in ('free', '20k', '100k', '5m', '15m')),
  last_prematch_sync_at timestamptz,
  last_live_sync_at timestamptz,
  credits_remaining int,
  credits_used int,
  synced_leagues_count int not null default 0,
  synced_matches_count int not null default 0,
  last_error text,
  updated_at timestamptz not null default now()
);

-- Enable RLS on all tables (Node.js server uses secret key which bypasses RLS)
alter table public.profiles enable row level security;
alter table public.hero_offers enable row level security;
alter table public.sport_categories enable row level security;
alter table public.sport_leagues enable row level security;
alter table public.sport_matches enable row level security;
alter table public.recommended_bets enable row level security;
alter table public.recommended_bet_legs enable row level security;
alter table public.lobby_categories enable row level security;
alter table public.lobby_games enable row level security;
alter table public.promotions enable row level security;
alter table public.recent_winners enable row level security;
alter table public.bets enable row level security;
alter table public.bet_picks enable row level security;
alter table public.odds_sync_state enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on all tables in schema public to anon, authenticated;

notify pgrst, 'reload schema';
