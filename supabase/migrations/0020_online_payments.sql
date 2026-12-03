-- Online payments through Bayarcash (FPX, DuitNow, cards). A sponsor pays the months still owed for their children, either from the
-- portal (logged in) or through a private pay link sent in the reminder (no login, same safety pattern as the renewal and signing links).
--
-- Safety rules this migration enforces:
--  * the amount is never taken from the browser: `pay_prepare` rebuilds it from `pay_due()` (children assigned to the sponsor, months
--    not yet paid, the child's monthly amount);
--  * auto-debit children (AutoInfaq, SI) and Tabung Yatim children are never offered;
--  * a payment is recorded only by `online_payment_settle`, callable by the server function alone (service_role), once, and only when
--    the amount Bayarcash reports equals the amount we asked for;
--  * if the money arrives but a month was meanwhile recorded by staff, nothing is overwritten: the order goes to status 'review'.

create table if not exists public.pay_links (
  id          uuid primary key default gen_random_uuid(),
  sponsor_id  uuid not null references public.sponsors(id) on delete cascade,
  token_hash  text not null unique,
  expires_at  timestamptz not null,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid() references auth.users(id) on delete set null
);
create index if not exists pay_links_sponsor_idx on public.pay_links (sponsor_id, created_at desc);
alter table public.pay_links enable row level security;
revoke all on public.pay_links from anon, authenticated;

create table if not exists public.online_payments (
  id               uuid primary key default gen_random_uuid(),
  sponsor_id       uuid not null references public.sponsors(id) on delete cascade,
  order_number     text not null unique,
  amount           numeric(10, 2) not null check (amount > 0),
  items            jsonb not null,                 -- [{ orphan_id, code, name, ym, amount }]
  channel          integer not null,
  via              text not null check (via in ('portal', 'link')),
  status           text not null default 'created' check (status in ('created', 'pending', 'paid', 'failed', 'cancelled', 'review')),
  intent_id        text,
  checkout_url     text,
  transaction_id   text,
  exchange_ref     text,
  payer_bank       text,
  last_error       text,
  created_by       uuid default auth.uid() references auth.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  paid_at          timestamptz
);
create index if not exists online_payments_sponsor_idx on public.online_payments (sponsor_id, created_at desc);
alter table public.online_payments enable row level security;
revoke all on public.online_payments from anon, authenticated;
grant select (id, sponsor_id, order_number, amount, items, channel, via, status, transaction_id, payer_bank, last_error, created_at, paid_at) on public.online_payments to authenticated;

drop policy if exists online_payments_staff_read on public.online_payments;
create policy online_payments_staff_read on public.online_payments for select to authenticated
  using ((select public.staff_role()) is not null);
drop policy if exists online_payments_own_read on public.online_payments;
create policy online_payments_own_read on public.online_payments for select to authenticated
  using (sponsor_id in (select s.id from public.sponsors s where s.user_id = (select auth.uid())));

-- Months a sponsor can still pay online. Internal (not callable by clients).
create or replace function public.pay_due(p_sponsor uuid)
returns table (orphan_id uuid, code text, name text, ym text, amount numeric, overdue boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Asia/Kuala_Lumpur')::date as d),
  o as (
    -- Most imported children have no sponsorship_start. The app derives it from the end date and the payment mode (6 months, otherwise 12),
    -- landing on the first of that month, with the same day overflow as JavaScript's Date. Mirror it here so both agree.
    select c.id, c.sc_code, c.name, c.sponsorship_end as e,
           date_trunc('month', coalesce(c.sponsorship_start::timestamp,
             ((make_date(extract(year from c.sponsorship_end)::int, extract(month from c.sponsorship_end)::int, 1)
               - make_interval(months => case when upper(btrim(coalesce(c.payment_mode, ''))) in ('6 MONTHS', '6 BULAN', '6 MONTH') then 6 else 12 end))::date
              + (extract(day from c.sponsorship_end)::int - 1))::timestamp))::date as s,
           coalesce(nullif(c.monthly_amount, 0), (select min(p.amount) from public.payments p where p.orphan_id = c.id and p.amount > 0), 300) as amt
      from public.orphans c
     where c.sponsor_id = p_sponsor
       and c.status is distinct from 'tabung_yatim'
       and upper(coalesce(c.source_status, '')) not like '%TABUNG%'   -- the app treats these as Tabung Yatim (paid from the fund)
       and c.sponsorship_end is not null
       and upper(btrim(coalesce(c.payment_type, ''))) not in ('AUTOINFAQ', 'SI')
  ), m as (
    select o.*, gs::date as mstart
      from o cross join today
      cross join lateral generate_series(date_trunc('month', o.s::timestamp), date_trunc('month', least(today.d, o.e)::timestamp), interval '1 month') gs
  )
  select m.id, m.sc_code, m.name, to_char(m.mstart, 'YYYY-MM'), m.amt,
         ((m.mstart + (extract(day from m.s)::int - 1))::date + 7) < today.d
    from m cross join today
   where (m.mstart + (extract(day from m.s)::int - 1))::date < m.e
     and m.mstart >= (date_trunc('month', today.d::timestamp) - interval '24 months')::date
     and not exists (
       select 1 from public.payments p
        where p.orphan_id = m.id and p.year = extract(year from m.mstart)::int and p.month = extract(month from m.mstart)::int
          and p.amount > 0 and p.status is distinct from 'cancelled')
   order by m.name, m.mstart
$$;
revoke all on function public.pay_due(uuid) from public, anon, authenticated;

create or replace function public.pay_payload(p_sponsor uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sponsor', (select jsonb_build_object('name', s.name) from public.sponsors s where s.id = p_sponsor),
    'due', coalesce((select jsonb_agg(jsonb_build_object('orphan_id', d.orphan_id, 'code', d.code, 'name', d.name, 'ym', d.ym, 'amount', d.amount, 'overdue', d.overdue)) from public.pay_due(p_sponsor) d), '[]'::jsonb))
$$;
revoke all on function public.pay_payload(uuid) from public, anon, authenticated;

-- Staff create (or renew) a pay link. Returns the plain token once. Older links of the sponsor are withdrawn.
create or replace function public.pay_link_create(p_sponsor uuid, p_days int default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_expires timestamptz;
begin
  if coalesce((select public.staff_role()), '') not in ('admin', 'staff') then raise exception 'Tiada kebenaran' using errcode = '42501'; end if;
  if p_days is null or p_days < 1 or p_days > 90 then raise exception 'Tempoh pautan tidak sah' using errcode = '22023'; end if;
  if not exists (select 1 from public.sponsors where id = p_sponsor and coalesce(status, 'active') = 'active') then raise exception 'Penaja tidak dijumpai atau tidak aktif' using errcode = 'P0002'; end if;
  update public.pay_links set revoked_at = now() where sponsor_id = p_sponsor and revoked_at is null;
  v_expires := now() + make_interval(days => p_days);
  insert into public.pay_links (sponsor_id, token_hash, expires_at) values (p_sponsor, encode(sha256(convert_to(v_token, 'utf8')), 'hex'), v_expires);
  insert into public.audit_events (action, table_name, row_id, details) values ('pay.link', 'sponsors', p_sponsor::text, jsonb_build_object('days', p_days));
  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end $$;
revoke all on function public.pay_link_create(uuid, int) from public, anon;
grant execute on function public.pay_link_create(uuid, int) to authenticated;

-- Which sponsor a link belongs to. Server function only.
create or replace function public.pay_link_resolve(p_token text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select l.sponsor_id from public.pay_links l join public.sponsors s on s.id = l.sponsor_id
   where char_length(coalesce(p_token, '')) = 64 and l.token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex')
     and l.revoked_at is null and l.expires_at > now() and coalesce(s.status, 'active') = 'active'
$$;
revoke all on function public.pay_link_resolve(text) from public, anon, authenticated;
grant execute on function public.pay_link_resolve(text) to service_role;

-- What the public pay page shows. Nothing for an unknown token.
create or replace function public.pay_view(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  l public.pay_links;
  v_active boolean;
begin
  if p_token is null or char_length(p_token) <> 64 then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.pay_links where token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex');
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if l.revoked_at is not null then return jsonb_build_object('status', 'revoked'); end if;
  if l.expires_at <= now() then return jsonb_build_object('status', 'expired'); end if;
  select coalesce(status, 'active') = 'active' into v_active from public.sponsors where id = l.sponsor_id;
  if not coalesce(v_active, false) then return jsonb_build_object('status', 'invalid'); end if;
  return jsonb_build_object('status', 'ok') || public.pay_payload(l.sponsor_id);
end $$;
revoke all on function public.pay_view(text) from public;
grant execute on function public.pay_view(text) to anon, authenticated;

-- The same for a signed-in sponsor (portal).
create or replace function public.pay_due_mine()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_sponsor uuid;
begin
  select id into v_sponsor from public.sponsors where user_id = (select auth.uid()) and coalesce(status, 'active') = 'active';
  if v_sponsor is null then return jsonb_build_object('status', 'invalid'); end if;
  return jsonb_build_object('status', 'ok', 'sponsor_id', v_sponsor) || public.pay_payload(v_sponsor);
end $$;
revoke all on function public.pay_due_mine() from public, anon;
grant execute on function public.pay_due_mine() to authenticated;

-- Server function only: validate the chosen months against pay_due and create the order.
create or replace function public.pay_prepare(p_sponsor uuid, p_items jsonb, p_channel int, p_via text, p_user uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_items jsonb;
  v_total numeric;
  v_order text;
  v_id uuid;
  v_wanted int;
  v_found int;
begin
  if p_via not in ('portal', 'link') then raise exception 'Kaedah tidak sah' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 40 then raise exception 'Pilih sekurang-kurangnya satu bulan' using errcode = '22023'; end if;
  if (select count(*) from public.online_payments where sponsor_id = p_sponsor and status = 'created' and created_at > now() - interval '1 hour') >= 8 then
    raise exception 'Terlalu banyak percubaan. Cuba sebentar lagi.' using errcode = '54000';
  end if;
  select count(distinct (e ->> 'orphan_id') || '|' || (e ->> 'ym')) into v_wanted from jsonb_array_elements(p_items) e;
  select jsonb_agg(jsonb_build_object('orphan_id', d.orphan_id, 'code', d.code, 'name', d.name, 'ym', d.ym, 'amount', d.amount) order by d.name, d.ym), sum(d.amount), count(*)
    into v_items, v_total, v_found
    from public.pay_due(p_sponsor) d
   where exists (select 1 from jsonb_array_elements(p_items) e where (e ->> 'orphan_id') = d.orphan_id::text and (e ->> 'ym') = d.ym);
  if v_found is distinct from v_wanted or v_found = 0 then raise exception 'Senarai bayaran telah berubah. Muat semula halaman.' using errcode = 'P0001'; end if;
  v_order := 'SCP' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
  insert into public.online_payments (sponsor_id, order_number, amount, items, channel, via, created_by)
  values (p_sponsor, v_order, v_total, v_items, p_channel, p_via, p_user) returning id into v_id;
  return jsonb_build_object('id', v_id, 'order_number', v_order, 'amount', v_total, 'name', (select name from public.sponsors where id = p_sponsor), 'email', (select email from public.sponsors where id = p_sponsor), 'phone', (select phone from public.sponsors where id = p_sponsor));
end $$;
revoke all on function public.pay_prepare(uuid, jsonb, int, text, uuid) from public, anon, authenticated;
grant execute on function public.pay_prepare(uuid, jsonb, int, text, uuid) to service_role;

-- Server function only: remember what Bayarcash answered (intent created / failed / cancelled). Never touches a paid order.
create or replace function public.online_payment_mark(p_order text, p_status text, p_intent text default null, p_url text default null, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.online_payments
     set status = case when p_status in ('pending', 'failed', 'cancelled') then p_status else status end,
         intent_id = coalesce(p_intent, intent_id), checkout_url = coalesce(p_url, checkout_url), last_error = left(p_error, 300), updated_at = now()
   where order_number = p_order and status in ('created', 'pending', 'failed', 'cancelled')
$$;
revoke all on function public.online_payment_mark(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.online_payment_mark(text, text, text, text, text) to service_role;

-- Server function only: Bayarcash confirmed a successful payment. Idempotent. Records one payment row per month paid.
create or replace function public.online_payment_settle(p_order text, p_amount numeric, p_transaction text, p_exchange_ref text default null, p_bank text default null, p_paid_at timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.online_payments;
  it jsonb;
  v_year int;
  v_month int;
  v_date date := (coalesce(p_paid_at, now()) at time zone 'Asia/Kuala_Lumpur')::date;
  v_ref text;
  v_conflict int := 0;
  v_rows int;
begin
  select * into o from public.online_payments where order_number = p_order for update;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if o.status in ('paid', 'review') then return jsonb_build_object('status', o.status, 'amount', o.amount, 'paid_at', o.paid_at); end if;

  if p_amount is null or p_amount <> o.amount then
    update public.online_payments set status = 'review', transaction_id = p_transaction, exchange_ref = p_exchange_ref, payer_bank = left(p_bank, 80), paid_at = p_paid_at, updated_at = now(),
           last_error = 'Jumlah diterima ' || coalesce(p_amount::text, '?') || ' tidak sama dengan jumlah pesanan ' || o.amount where id = o.id;
    insert into public.audit_events (action, table_name, row_id, details) values ('payment.online_review', 'sponsors', o.sponsor_id::text, jsonb_build_object('order', p_order, 'reason', 'amount'));
    return jsonb_build_object('status', 'review');
  end if;

  v_ref := left(coalesce(p_transaction, p_order), 60);
  for it in select * from jsonb_array_elements(o.items) loop
    v_year := split_part(it ->> 'ym', '-', 1)::int;
    v_month := split_part(it ->> 'ym', '-', 2)::int;
    begin
      insert into public.payments (orphan_id, sponsor_id, year, month, amount, payment_date, payment_method, reference_number, status, legacy_reference, notes)
      values ((it ->> 'orphan_id')::uuid, o.sponsor_id, v_year, v_month, (it ->> 'amount')::numeric, v_date, 'Bayarcash', v_ref, 'paid',
              'BCASH-' || o.order_number || '-' || substr(it ->> 'orphan_id', 1, 8) || '-' || (it ->> 'ym'), 'Bayaran dalam talian ' || o.order_number);
    exception when unique_violation then
      -- An unpaid masterlist month is stored as a 'cancelled' row: fill it in. Anything else means staff already recorded this month.
      update public.payments set amount = (it ->> 'amount')::numeric, payment_date = v_date, payment_method = 'Bayarcash', reference_number = v_ref, status = 'paid',
             notes = 'Bayaran dalam talian ' || o.order_number
       where orphan_id = (it ->> 'orphan_id')::uuid and sponsor_id = o.sponsor_id and year = v_year and month = v_month and status = 'cancelled';
      get diagnostics v_rows = row_count;
      if v_rows = 0 then v_conflict := v_conflict + 1; end if;
    end;
  end loop;

  update public.online_payments
     set status = case when v_conflict > 0 then 'review' else 'paid' end, transaction_id = p_transaction, exchange_ref = p_exchange_ref, payer_bank = left(p_bank, 80),
         paid_at = p_paid_at, updated_at = now(), last_error = case when v_conflict > 0 then v_conflict || ' bulan sudah direkodkan oleh staf. Semak dan pulangkan jika berganda.' end
   where id = o.id;
  insert into public.audit_events (action, table_name, row_id, details)
  values (case when v_conflict > 0 then 'payment.online_review' else 'payment.online' end, 'sponsors', o.sponsor_id::text,
          jsonb_build_object('order', p_order, 'amount', o.amount, 'months', jsonb_array_length(o.items), 'transaction', p_transaction, 'conflicts', v_conflict));
  return jsonb_build_object('status', case when v_conflict > 0 then 'review' else 'paid' end, 'amount', o.amount, 'paid_at', p_paid_at);
end $$;
revoke all on function public.online_payment_settle(text, numeric, text, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.online_payment_settle(text, numeric, text, text, text, timestamptz) to service_role;
