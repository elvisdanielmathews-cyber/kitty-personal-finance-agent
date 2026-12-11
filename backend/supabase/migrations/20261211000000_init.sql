-- Kitty: initial schema. Every table is per-user and locked down with row level security.

create extension if not exists supabase_vault;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;

-- Profiles ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  reminder_days int not null default 3 check (reminder_days between 0 and 30),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Bills ------------------------------------------------------------------
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  category text not null check (category in ('Insurance','Housing','Tax','Utilities','Credit cards','Auto','Installments','Subscriptions','Other')),
  amount numeric(12,2) not null check (amount >= 0),
  due_date date not null,
  autopay boolean not null default false,
  paid_at timestamptz,
  remind boolean not null default false,
  source text not null default 'manual' check (source in ('manual','email','plaid')),
  source_detail text,               -- e.g. sender address or institution name
  external_id text,                 -- 'gmail:<id>' or 'plaid:<account>:<due date>' for de-duplication
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, external_id)
);
create index bills_user_due on public.bills (user_id, due_date);
create trigger bills_touch before update on public.bills for each row execute function public.touch_updated_at();

-- Appointments -----------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  note text,
  expected_cost numeric(12,2),
  source text not null default 'manual' check (source in ('manual','email')),
  external_id text,
  created_at timestamptz not null default now(),
  unique (user_id, external_id)
);
create index appointments_user_start on public.appointments (user_id, starts_at);

-- Linked banks (Plaid) ---------------------------------------------------
-- The Plaid access token is stored encrypted in Supabase Vault; this table only keeps its id.
create table public.plaid_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  item_id text not null unique,
  institution_name text,
  access_token_secret_id uuid not null,
  transactions_cursor text,
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

-- Accounts: checking, savings, credit cards, mortgage, auto loan ---------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  plaid_item_id uuid references public.plaid_items on delete cascade,
  plaid_account_id text unique,
  name text not null,
  mask text,
  type text,                         -- depository, credit, loan, investment
  subtype text,                      -- checking, credit card, mortgage, auto ...
  current_balance numeric(14,2),
  available_balance numeric(14,2),
  credit_limit numeric(14,2),
  apr numeric(6,3),
  statement_balance numeric(14,2),
  minimum_payment numeric(14,2),
  next_payment_due date,
  iso_currency text default 'USD',
  updated_at timestamptz not null default now()
);
create trigger accounts_touch before update on public.accounts for each row execute function public.touch_updated_at();

-- Transactions -----------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  account_id uuid references public.accounts on delete cascade,
  plaid_transaction_id text unique,
  date date not null,
  name text not null,
  merchant text,
  amount numeric(14,2) not null,     -- positive = money out (Plaid convention)
  category text,                     -- Kitty spending category, e.g. 'Dining out'
  plaid_category text,               -- Plaid personal_finance_category.detailed
  pending boolean not null default false
);
create index transactions_user_date on public.transactions (user_id, date desc);

-- Budgets ----------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  category text not null,
  monthly_limit numeric(12,2) not null check (monthly_limit >= 0),
  unique (user_id, category)
);

-- Row level security: each person sees only their own rows ---------------
alter table public.profiles enable row level security;
alter table public.bills enable row level security;
alter table public.appointments enable row level security;
alter table public.plaid_items enable row level security;
alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;

create policy "own profile" on public.profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
create policy "own bills" on public.bills for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own appointments" on public.appointments for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own budgets" on public.budgets for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Bank data is written only by server functions; the app may read and unlink.
create policy "read own accounts" on public.accounts for select using (user_id = auth.uid());
create policy "read own transactions" on public.transactions for select using (user_id = auth.uid());
create policy "read own items" on public.plaid_items for select using (user_id = auth.uid());
create policy "unlink own items" on public.plaid_items for delete using (user_id = auth.uid());

-- The app can see which banks are linked, never the token reference.
revoke select on public.plaid_items from anon, authenticated;
grant select (id, user_id, item_id, institution_name, last_synced_at, created_at) on public.plaid_items to authenticated;

-- Server-only helpers for Plaid tokens (service role only) ----------------
create or replace function public.store_plaid_item(p_user uuid, p_item_id text, p_token text, p_institution text)
returns uuid language plpgsql security definer set search_path = public, vault as $$
declare v_secret uuid; v_id uuid;
begin
  v_secret := vault.create_secret(p_token, 'plaid_' || p_item_id);
  insert into public.plaid_items (user_id, item_id, institution_name, access_token_secret_id)
  values (p_user, p_item_id, p_institution, v_secret)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.get_plaid_token(p_item uuid)
returns text language sql security definer set search_path = public, vault as $$
  select s.decrypted_secret from public.plaid_items i
  join vault.decrypted_secrets s on s.id = i.access_token_secret_id
  where i.id = p_item
$$;

revoke execute on function public.store_plaid_item(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.get_plaid_token(uuid) from public, anon, authenticated;
grant execute on function public.store_plaid_item(uuid, text, text, text) to service_role;
grant execute on function public.get_plaid_token(uuid) to service_role;
