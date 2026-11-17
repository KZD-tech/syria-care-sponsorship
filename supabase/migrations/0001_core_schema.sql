-- Syria Care Sponsorship: core schema, RLS and private access rules.
-- Run once in the Supabase SQL Editor (or via the Supabase CLI) BEFORE importing data.
-- Contains no real records.

-- ───────── Staff / roles ─────────
create table if not exists public.staff_profiles (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null,
  role       text not null check (role in ('admin', 'staff', 'viewer')),
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

-- Role of the signed-in user; null when not active staff.
create or replace function public.staff_role()
returns text
language sql stable security definer
set search_path = ''
as $$
  select role from public.staff_profiles
  where user_id = (select auth.uid()) and active
$$;
revoke execute on function public.staff_role() from public, anon;
grant execute on function public.staff_role() to authenticated;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

-- ───────── Sponsors ─────────
create table if not exists public.sponsors (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid unique references auth.users(id) on delete set null,  -- linked Supabase Auth account
  name         text not null,
  name_key     text generated always as (upper(regexp_replace(btrim(name), '\s+', ' ', 'g'))) stored,
  phone        text,
  email        text,
  address      text,
  contact_note text,   -- non-email values found in the EMAIL column (e.g. "whatsapp ...")
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint sponsors_name_key_unique unique (name_key)
);
drop trigger if exists sponsors_updated on public.sponsors;
create trigger sponsors_updated before update on public.sponsors
  for each row execute function public.set_updated_at();

-- ───────── Orphans ─────────
create table if not exists public.orphans (
  id                 uuid primary key default gen_random_uuid(),
  code_no            text not null unique,           -- e.g. U001
  name               text not null,
  arabic_name        text,
  photo_ref          text,                            -- PHOTOS column (reference only)
  photo_path         text,                            -- private Storage object path (set after upload)
  status             text check (status in ('ACTIVE', 'TABUNG YATIM', 'AC/NO')),
  ngo                text,
  sc_code            text,                            -- not unique: shared across some records
  gender             text check (gender in ('MALE', 'FEMALE')),
  year_of_birth      smallint check (year_of_birth between 1990 and 2100),
  father_name        text,
  mother_name        text,
  location           text,
  sponsor_id         uuid references public.sponsors(id) on delete set null,
  payment_type       text,                            -- MANUAL / AUTOINFAQ / ONPAY
  payment_mode       text,                            -- MONTHLY / 6 MONTHS / 1 YEAR
  to_send            text,                            -- PROFIL / PROFIL+RESIT / NONE
  notes              text,
  contract_end_month smallint check (contract_end_month between 1 and 12),
  contract_end_year  smallint,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index if not exists orphans_sponsor_idx on public.orphans (sponsor_id);
create index if not exists orphans_status_idx  on public.orphans (status);
drop trigger if exists orphans_updated on public.orphans;
create trigger orphans_updated before update on public.orphans
  for each row execute function public.set_updated_at();

-- ───────── Monthly payments (one row per child per month) ─────────
create table if not exists public.monthly_payments (
  orphan_id uuid not null references public.orphans(id) on delete cascade,
  month     date not null check (extract(day from month) = 1),
  amount    numeric(10, 2) not null check (amount >= 0),
  source    text not null default 'masterlist',
  created_at timestamptz not null default now(),
  primary key (orphan_id, month)
);

-- ───────── Report figures (from the REPORT sheet) ─────────
create table if not exists public.yearly_orphan_totals (
  year          smallint primary key,
  total_orphans integer not null check (total_orphans >= 0)
);
create table if not exists public.monthly_sponsorship_counts (
  year  smallint not null,
  month smallint not null check (month between 1 and 12),
  total integer not null check (total >= 0),
  primary key (year, month)
);

-- ───────── Audit trail (append-only) ─────────
create table if not exists public.audit_events (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid default auth.uid(),
  action     text not null,
  table_name text,
  row_id     text,
  details    jsonb
);

-- ───────── Row Level Security ─────────
alter table public.staff_profiles             enable row level security;
alter table public.sponsors                   enable row level security;
alter table public.orphans                    enable row level security;
alter table public.monthly_payments           enable row level security;
alter table public.yearly_orphan_totals       enable row level security;
alter table public.monthly_sponsorship_counts enable row level security;
alter table public.audit_events               enable row level security;

-- No anonymous access to anything.
revoke all on public.staff_profiles, public.sponsors, public.orphans, public.monthly_payments,
              public.yearly_orphan_totals, public.monthly_sponsorship_counts, public.audit_events
  from anon;
grant select, insert, update, delete on public.staff_profiles, public.sponsors, public.orphans,
  public.monthly_payments, public.yearly_orphan_totals, public.monthly_sponsorship_counts to authenticated;
grant select, insert on public.audit_events to authenticated;

-- Re-runnable: remove any existing policies on these tables, then recreate them below.
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public'
             and tablename in ('staff_profiles', 'sponsors', 'orphans', 'monthly_payments',
                               'yearly_orphan_totals', 'monthly_sponsorship_counts', 'audit_events')
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

-- staff_profiles: own row readable; admins manage.
create policy staff_self_read on public.staff_profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select public.staff_role()) = 'admin');
create policy staff_admin_write on public.staff_profiles for all to authenticated
  using ((select public.staff_role()) = 'admin') with check ((select public.staff_role()) = 'admin');

-- sponsors: staff read all; admin/staff write; a sponsor reads/updates only their own row.
create policy sponsors_staff_read on public.sponsors for select to authenticated
  using ((select public.staff_role()) is not null or user_id = (select auth.uid()));
create policy sponsors_staff_write on public.sponsors for all to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));
create policy sponsors_self_update on public.sponsors for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- orphans: staff read all; admin/staff write; a sponsor reads only their own sponsored children.
create policy orphans_staff_read on public.orphans for select to authenticated
  using ((select public.staff_role()) is not null
         or sponsor_id in (select id from public.sponsors where user_id = (select auth.uid())));
create policy orphans_staff_write on public.orphans for all to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));

-- monthly_payments: same pattern as orphans.
create policy payments_staff_read on public.monthly_payments for select to authenticated
  using ((select public.staff_role()) is not null
         or orphan_id in (select o.id from public.orphans o join public.sponsors s on s.id = o.sponsor_id
                          where s.user_id = (select auth.uid())));
create policy payments_staff_write on public.monthly_payments for all to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));

-- report figures: staff only.
create policy yearly_staff_read on public.yearly_orphan_totals for select to authenticated
  using ((select public.staff_role()) is not null);
create policy yearly_admin_write on public.yearly_orphan_totals for all to authenticated
  using ((select public.staff_role()) = 'admin') with check ((select public.staff_role()) = 'admin');
create policy counts_staff_read on public.monthly_sponsorship_counts for select to authenticated
  using ((select public.staff_role()) is not null);
create policy counts_admin_write on public.monthly_sponsorship_counts for all to authenticated
  using ((select public.staff_role()) = 'admin') with check ((select public.staff_role()) = 'admin');

-- audit: staff can read and append, never edit or delete.
create policy audit_staff_read on public.audit_events for select to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'));
create policy audit_staff_insert on public.audit_events for insert to authenticated
  with check ((select public.staff_role()) in ('admin', 'staff'));
