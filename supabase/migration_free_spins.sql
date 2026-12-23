-- Migration: Free Spins Balance & Secure One-Time Spin Claim Tokens
-- Optional relational migration (run in Supabase Dashboard -> SQL Editor).
-- Backend also supports automatic hybrid storage if not yet executed.

alter table public.profiles
  add column if not exists free_spins int not null default 0;

create table if not exists public.spin_redemptions (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null,
  code_masked text not null,
  sector_index int not null check (sector_index between 0 and 9),
  spins_won int not null check (spins_won between 5 and 100),
  status text not null check (status in ('pending_claim', 'claimed')),
  claim_token_hash text unique,
  claimed_by_user_id uuid references public.profiles(id) on delete set null,
  expires_at timestamptz not null,
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_spin_redemptions_token_hash
  on public.spin_redemptions(claim_token_hash)
  where status = 'pending_claim';

create index if not exists idx_spin_redemptions_user
  on public.spin_redemptions(claimed_by_user_id, created_at desc);

alter table public.spin_redemptions enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on all tables in schema public to anon, authenticated;

notify pgrst, 'reload schema';
