-- Migration: Multi-genre support for lobby_games (one game can belong to multiple categories)
-- Run this script once in Supabase Dashboard -> SQL Editor

alter table public.lobby_games
  add column if not exists category_ids text[] not null default '{}';

update public.lobby_games
set category_ids = array[category_id]
where coalesce(array_length(category_ids, 1), 0) = 0;

create index if not exists idx_lobby_games_category_ids
  on public.lobby_games using gin (category_ids);

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on all tables in schema public to anon, authenticated;

notify pgrst, 'reload schema';
