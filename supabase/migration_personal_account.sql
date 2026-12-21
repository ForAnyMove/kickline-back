-- Migration: Kickline Personal Account (P0 + P1 Modules)
-- Run this script in Supabase Dashboard -> SQL Editor to enable dedicated relational tables.
-- Note: The Node.js backend also includes an automatic hybrid fallback to auth.users.user_metadata
-- if this migration has not yet been executed.

-- 1. Extend public.profiles with Personal Account fields
alter table public.profiles
  add column if not exists account_number text unique,
  add column if not exists first_name text,
  add column if not exists last_name text,
  add column if not exists date_of_birth date,
  add column if not exists phone text,
  add column if not exists address_line text,
  add column if not exists city text,
  add column if not exists state text,
  add column if not exists country text not null default 'Nigeria',
  add column if not exists kyc_status text not null default 'not_verified'
    check (kyc_status in ('not_verified', 'pending', 'verified', 'rejected', 'additional_info_required')),
  add column if not exists email_verified boolean not null default true,
  add column if not exists phone_verified boolean not null default false,
  add column if not exists two_factor_enabled boolean not null default false,
  add column if not exists notification_prefs jsonb not null default '{"system": true, "transactions": true, "bonuses": true, "email": true, "sms": false}'::jsonb,
  add column if not exists daily_deposit_limit numeric(14, 2),
  add column if not exists weekly_deposit_limit numeric(14, 2),
  add column if not exists daily_stake_limit numeric(14, 2),
  add column if not exists self_excluded_until timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- Backfill deterministic account_number for existing users
update public.profiles
set account_number = 'KL-' || upper(substr(replace(id::text, '-', ''), 1, 8))
where account_number is null;

-- 2. Saved Bank Accounts & Nigerian Payment Methods
create table if not exists public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  method_type text not null check (method_type in ('bank_account', 'opay', 'palmpay', 'paystack')),
  provider_name text not null,
  account_holder_name text not null,
  account_number_masked text not null,
  account_number_last4 text not null,
  is_primary boolean not null default false,
  is_verified boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_payment_methods_user_id
  on public.payment_methods(user_id, created_at desc);

-- 3. Financial Wallet Transactions Ledger
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null check (type in ('deposit', 'withdrawal', 'bet_stake', 'bet_payout', 'bet_refund', 'bonus_credit')),
  direction text not null check (direction in ('credit', 'debit')),
  amount numeric(14, 2) not null check (amount > 0),
  balance_after numeric(14, 2) not null,
  status text not null default 'completed' check (status in ('pending', 'completed', 'failed', 'cancelled')),
  provider text not null default 'Kickline Wallet',
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_wallet_transactions_user_created
  on public.wallet_transactions(user_id, created_at desc);

-- 4. User Bonuses & Rewards
create table if not exists public.user_bonuses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  template_id text not null,
  title text not null,
  badge text not null,
  category text not null check (category in ('sport', 'casino', 'welcome', 'cashback')),
  amount_label text not null,
  bonus_amount numeric(14, 2) not null default 0,
  wagering_target numeric(14, 2) not null default 0,
  wagering_progress numeric(14, 2) not null default 0,
  status text not null check (status in ('available', 'active', 'completed', 'expired', 'cancelled')),
  terms text not null,
  activated_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_bonuses_user_id
  on public.user_bonuses(user_id, created_at desc);

-- 5. KYC Verification History
create table if not exists public.kyc_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  document_type text not null,
  document_number_masked text not null,
  status text not null check (status in ('pending', 'verified', 'rejected', 'additional_info_required')),
  rejection_reason text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz
);

create index if not exists idx_kyc_submissions_user_id
  on public.kyc_submissions(user_id, submitted_at desc);

-- 6. Internal Messages & Notifications
create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  category text not null check (category in ('system', 'admin', 'transaction', 'bonus')),
  title text not null,
  body text not null,
  action_path text,
  action_label text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_notifications_user_created
  on public.user_notifications(user_id, created_at desc);

-- 7. Active Security Sessions
create table if not exists public.account_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  fingerprint text not null,
  device_label text not null,
  ip_address text not null,
  location_label text not null default 'Nigeria',
  last_active_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_account_sessions_user_id
  on public.account_sessions(user_id, last_active_at desc);

-- Enable RLS (Node.js backend accesses via service_role secret key)
alter table public.payment_methods enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.user_bonuses enable row level security;
alter table public.kyc_submissions enable row level security;
alter table public.user_notifications enable row level security;
alter table public.account_sessions enable row level security;

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant select on all tables in schema public to anon, authenticated;

notify pgrst, 'reload schema';
