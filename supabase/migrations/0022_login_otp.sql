-- Email one-time code (OTP) after the password. Enforced in the database, not only in the screen:
-- while otp_config.enforced is true, a session that has not entered its code is treated as nobody by every policy and RPC
-- (staff_role() returns null, the sponsor's own rows are invisible). Switch: update public.otp_config set enforced = true/false.

create table if not exists public.otp_config (id boolean primary key default true check (id), enforced boolean not null default false);
insert into public.otp_config (id, enforced) values (true, false) on conflict do nothing;

create table if not exists public.login_otps (
  id bigserial primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts int not null default 0,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists login_otps_user_idx on public.login_otps (user_id, created_at desc);

create table if not exists public.otp_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  verified_at timestamptz not null default now()
);

alter table public.otp_config enable row level security;
alter table public.login_otps enable row level security;
alter table public.otp_sessions enable row level security;
revoke all on public.otp_config, public.login_otps, public.otp_sessions from anon, authenticated;
revoke all on sequence public.login_otps_id_seq from anon, authenticated;

-- True when OTP is not enforced, or this session (JWT session_id) has been verified for this user.
create or replace function public.otp_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select not (select enforced from public.otp_config limit 1)
    or exists (select 1 from public.otp_sessions s where s.session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = auth.uid())
$$;

-- auth.uid(), but null until the session is verified.
create or replace function public.otp_uid() returns uuid
language sql stable security definer set search_path = '' as $$
  select case when public.otp_ok() then auth.uid() end
$$;

-- What the app needs to decide whether to show the code screen.
create or replace function public.otp_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('enforced', (select enforced from public.otp_config limit 1), 'verified', public.otp_ok())
$$;

revoke all on function public.otp_ok(), public.otp_uid(), public.otp_status() from public, anon;
grant execute on function public.otp_ok(), public.otp_uid(), public.otp_status() to authenticated;

-- Every place that identifies the caller by auth.uid() now uses otp_uid().
create or replace function public.staff_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.staff_profiles where user_id = (select public.otp_uid()) and active
$$;

do $$
declare r record; q text; w text; def text;
begin
  for r in select schemaname, tablename, policyname, qual, with_check from pg_policies
           where schemaname in ('public', 'storage') and (qual ~ 'auth\.uid\(\)' or with_check ~ 'auth\.uid\(\)') loop
    q := replace(r.qual, 'auth.uid()', 'public.otp_uid()');
    w := replace(r.with_check, 'auth.uid()', 'public.otp_uid()');
    execute format('alter policy %I on %I.%I%s%s', r.policyname, r.schemaname, r.tablename,
      case when q is not null then ' using (' || q || ')' else '' end,
      case when w is not null then ' with check (' || w || ')' else '' end);
  end loop;
  for def in select pg_get_functiondef(p.oid) from pg_proc p
             where p.pronamespace = 'public'::regnamespace and p.proname in ('is_my_orphan', 'pay_due_mine') loop
    execute replace(def, 'auth.uid()', 'public.otp_uid()');
  end loop;
end $$;
