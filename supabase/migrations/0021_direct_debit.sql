-- Direct Debit through Bayarcash (FPX e-mandate). A sponsor signs ONE monthly mandate for the sum of their active, manually paid children.
-- Bayarcash then deducts on its own schedule; every confirmed deduction is turned into payment rows by dd_record, through the same
-- online_payment_settle used for one-off payments. Nothing here trusts a browser or a callback body: the Edge Function confirms a deduction
-- with Bayarcash's API before it calls dd_record.

alter table public.online_payments drop constraint if exists online_payments_via_check;
alter table public.online_payments add constraint online_payments_via_check check (via in ('portal', 'link', 'debit'));

create table if not exists public.direct_debits (
  id            uuid primary key default gen_random_uuid(),
  sponsor_id    uuid not null references public.sponsors(id) on delete cascade,
  order_number  text not null unique,            -- 'SCD' + 14 hex, sent to Bayarcash as the enrolment's order number
  amount        numeric(10, 2) not null check (amount between 5 and 30000),
  via           text not null check (via in ('portal', 'link')),
  status        text not null default 'created' check (status in ('created', 'waiting', 'active', 'failed', 'ended')),
  mandate_id    text,
  checkout_url  text,
  bank_status   text,                             -- what Bayarcash last said about the mandate, for staff
  last_error    text,
  created_by    uuid default auth.uid() references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  approved_at   timestamptz
);
create index if not exists direct_debits_sponsor_idx on public.direct_debits (sponsor_id, created_at desc);
create index if not exists direct_debits_mandate_idx on public.direct_debits (mandate_id) where mandate_id is not null;
alter table public.direct_debits enable row level security;
revoke all on public.direct_debits from anon, authenticated;
grant select (id, sponsor_id, order_number, amount, via, status, mandate_id, bank_status, last_error, created_at, updated_at, approved_at) on public.direct_debits to authenticated;
drop policy if exists direct_debits_staff_read on public.direct_debits;
create policy direct_debits_staff_read on public.direct_debits for select to authenticated using ((select public.staff_role()) is not null);
drop policy if exists direct_debits_own_read on public.direct_debits;
create policy direct_debits_own_read on public.direct_debits for select to authenticated
  using (sponsor_id in (select s.id from public.sponsors s where s.user_id = (select auth.uid())));

-- One row per deduction Bayarcash reported, so a repeated callback never records twice.
create table if not exists public.direct_debit_charges (
  id             uuid primary key default gen_random_uuid(),
  transaction_id text not null unique,
  mandate_id     text,
  sponsor_id     uuid references public.sponsors(id) on delete cascade,
  amount         numeric(10, 2),
  outcome        text not null check (outcome in ('paid', 'failed', 'review')),
  order_number   text,
  created_at     timestamptz not null default now()
);
alter table public.direct_debit_charges enable row level security;
revoke all on public.direct_debit_charges from anon, authenticated;
grant select on public.direct_debit_charges to authenticated;
drop policy if exists direct_debit_charges_staff_read on public.direct_debit_charges;
create policy direct_debit_charges_staff_read on public.direct_debit_charges for select to authenticated using ((select public.staff_role()) is not null);

-- What one monthly mandate would cover: the sponsor's children that are not paid from the fund and whose contract has not ended.
create or replace function public.dd_plan(p_sponsor uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Asia/Kuala_Lumpur')::date as d),
  o as (
    select c.id, c.name, c.sc_code,
           coalesce(nullif(c.monthly_amount, 0), (select min(p.amount) from public.payments p where p.orphan_id = c.id and p.amount > 0), 300) as amt
      from public.orphans c cross join today
     where c.sponsor_id = p_sponsor
       and c.status is distinct from 'tabung_yatim'
       and upper(coalesce(c.source_status, '')) not like '%TABUNG%'
       and c.sponsorship_end is not null and c.sponsorship_end >= today.d
  )
  select jsonb_build_object(
    'amount', coalesce((select sum(amt) from o), 0),
    'children', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'code', sc_code, 'amount', amt) order by name) from o), '[]'::jsonb))
$$;
revoke all on function public.dd_plan(uuid) from public, anon, authenticated;

-- The pay page and the portal both carry this: the plan, whether an ID number is already on file, and the latest mandate.
create or replace function public.pay_payload(p_sponsor uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sponsor', (select jsonb_build_object('name', s.name) from public.sponsors s where s.id = p_sponsor),
    'due', coalesce((select jsonb_agg(jsonb_build_object('orphan_id', d.orphan_id, 'code', d.code, 'name', d.name, 'ym', d.ym, 'amount', d.amount, 'overdue', d.overdue)) from public.pay_due(p_sponsor) d), '[]'::jsonb),
    'debit', public.dd_plan(p_sponsor) || jsonb_build_object(
      'has_id', coalesce((select length(regexp_replace(coalesce(s.ic_number, ''), '\D', '', 'g')) = 12 from public.sponsors s where s.id = p_sponsor), false),
      'mandate', (select jsonb_build_object('status', m.status, 'amount', m.amount, 'created_at', m.created_at) from public.direct_debits m where m.sponsor_id = p_sponsor order by m.created_at desc limit 1)))
$$;
revoke all on function public.pay_payload(uuid) from public, anon, authenticated;

-- Server function only: create the enrolment record. Refuses when a mandate is already waiting or active.
create or replace function public.dd_prepare(p_sponsor uuid, p_via text, p_user uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan jsonb := public.dd_plan(p_sponsor);
  v_amount numeric := (v_plan ->> 'amount')::numeric;
  v_order text;
begin
  if p_via not in ('portal', 'link') then raise exception 'Kaedah tidak sah' using errcode = '22023'; end if;
  if exists (select 1 from public.direct_debits where sponsor_id = p_sponsor and status in ('waiting', 'active')) then
    raise exception 'Anda sudah mempunyai mandat Direct Debit. Hubungi Syria Care jika perlu mengubahnya.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.direct_debits where sponsor_id = p_sponsor and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Terlalu banyak percubaan. Cuba lagi sebentar lagi.' using errcode = '54000';
  end if;
  if v_amount < 5 or v_amount > 30000 then
    raise exception 'Tiada tajaan aktif untuk didaftarkan, atau jumlahnya di luar had RM5 hingga RM30,000.' using errcode = 'P0001';
  end if;
  v_order := 'SCD' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));
  insert into public.direct_debits (sponsor_id, order_number, amount, via, created_by) values (p_sponsor, v_order, v_amount, p_via, p_user);
  return jsonb_build_object('order_number', v_order, 'amount', v_amount);
end $$;
revoke all on function public.dd_prepare(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.dd_prepare(uuid, text, uuid) to service_role;

-- Server function only: move a mandate along. Found by order number (our enrolment) or by Bayarcash's mandate id (later callbacks).
-- Never moves an ended mandate back, and never turns an active one back into 'waiting'.
create or replace function public.dd_set(p_order text, p_mandate text, p_status text, p_url text default null, p_bank text default null, p_error text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.direct_debits;
  v_new text;
begin
  select * into m from public.direct_debits
   where (p_order is not null and order_number = p_order) or (p_mandate is not null and mandate_id = p_mandate)
   order by (order_number = p_order) desc nulls last, created_at desc limit 1 for update;
  if not found then return jsonb_build_object('status', 'unknown'); end if;
  if p_status not in ('waiting', 'active', 'failed', 'ended') then raise exception 'Status tidak sah' using errcode = '22023'; end if;
  v_new := case
    when m.status = 'ended' then 'ended'
    when p_status = 'waiting' and m.status in ('active') then 'active'
    when p_status = 'failed' and m.status in ('waiting', 'active') then m.status   -- a failed re-attempt does not undo an approved mandate
    else p_status end;
  update public.direct_debits
     set status = v_new, mandate_id = coalesce(p_mandate, mandate_id), checkout_url = coalesce(p_url, checkout_url), bank_status = coalesce(left(p_bank, 120), bank_status),
         last_error = case when p_error is null then last_error else left(p_error, 900) end, updated_at = now(),
         approved_at = case when v_new = 'active' and approved_at is null then now() else approved_at end
   where id = m.id;
  if v_new is distinct from m.status then
    insert into public.audit_events (action, table_name, row_id, details) values ('debit.mandate', 'sponsors', m.sponsor_id::text, jsonb_build_object('order', m.order_number, 'from', m.status, 'to', v_new));
  end if;
  return jsonb_build_object('status', v_new, 'sponsor_id', m.sponsor_id);
end $$;
revoke all on function public.dd_set(text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.dd_set(text, text, text, text, text, text) to service_role;

-- Server function only: a deduction was confirmed by Bayarcash's API. Idempotent per transaction id.
-- A successful deduction is matched to the oldest unpaid months of the sponsor; it must add up to the amount exactly, otherwise it is kept for staff
-- to sort out ('review'). The money has already left the payer's account, so it is always recorded somewhere.
create or replace function public.dd_record(p_transaction text, p_mandate text, p_amount numeric, p_success boolean, p_exchange_ref text default null, p_bank text default null, p_paid_at timestamptz default now())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.direct_debits;
  c public.direct_debit_charges;
  v_order text := 'SCT' || upper(substr(md5(coalesce(p_transaction, '')), 1, 14));
  v_items jsonb := '[]'::jsonb;
  v_sum numeric := 0;
  d record;
  v_result jsonb;
begin
  if coalesce(p_transaction, '') = '' then return jsonb_build_object('status', 'unknown'); end if;
  select * into m from public.direct_debits where mandate_id = p_mandate order by created_at desc limit 1;
  if not found then return jsonb_build_object('status', 'unknown'); end if;

  select * into c from public.direct_debit_charges where transaction_id = p_transaction;
  if found then return jsonb_build_object('status', c.outcome, 'amount', c.amount); end if;

  if not p_success then
    insert into public.direct_debit_charges (transaction_id, mandate_id, sponsor_id, amount, outcome) values (p_transaction, p_mandate, m.sponsor_id, p_amount, 'failed');
    insert into public.audit_events (action, table_name, row_id, details) values ('debit.failed', 'sponsors', m.sponsor_id::text, jsonb_build_object('mandate', p_mandate, 'amount', p_amount, 'transaction', p_transaction));
    return jsonb_build_object('status', 'failed', 'amount', p_amount);
  end if;

  -- a deduction proves the mandate is live
  perform public.dd_set(null, p_mandate, 'active');

  for d in select * from public.pay_due(m.sponsor_id) order by ym, name loop
    exit when v_sum + d.amount > p_amount;
    v_items := v_items || jsonb_build_array(jsonb_build_object('orphan_id', d.orphan_id, 'code', d.code, 'name', d.name, 'ym', d.ym, 'amount', d.amount));
    v_sum := v_sum + d.amount;
  end loop;

  if jsonb_array_length(v_items) > 0 and v_sum = p_amount then
    insert into public.online_payments (sponsor_id, order_number, amount, items, channel, via, status) values (m.sponsor_id, v_order, p_amount, v_items, 3, 'debit', 'created');
    v_result := public.online_payment_settle(v_order, p_amount, p_transaction, p_exchange_ref, p_bank, p_paid_at);
    insert into public.direct_debit_charges (transaction_id, mandate_id, sponsor_id, amount, outcome, order_number)
    values (p_transaction, p_mandate, m.sponsor_id, p_amount, case when v_result ->> 'status' = 'paid' then 'paid' else 'review' end, v_order);
    return v_result;
  end if;

  -- Does not match the months owed (nothing due, or a different total): keep it visible for staff, with no payment rows made.
  insert into public.online_payments (sponsor_id, order_number, amount, items, channel, via, status, transaction_id, exchange_ref, payer_bank, paid_at, last_error)
  values (m.sponsor_id, v_order, p_amount, '[]'::jsonb, 3, 'debit', 'review', p_transaction, p_exchange_ref, left(p_bank, 80), p_paid_at,
          'Potongan Direct Debit RM ' || p_amount || ' tidak sepadan dengan bulan yang tertunggak. Semak dan rekodkan secara manual.');
  insert into public.direct_debit_charges (transaction_id, mandate_id, sponsor_id, amount, outcome, order_number) values (p_transaction, p_mandate, m.sponsor_id, p_amount, 'review', v_order);
  insert into public.audit_events (action, table_name, row_id, details) values ('payment.online_review', 'sponsors', m.sponsor_id::text, jsonb_build_object('order', v_order, 'reason', 'debit_mismatch', 'amount', p_amount));
  return jsonb_build_object('status', 'review', 'amount', p_amount);
end $$;
revoke all on function public.dd_record(text, text, numeric, boolean, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.dd_record(text, text, numeric, boolean, text, text, timestamptz) to service_role;

-- Server function only: which sponsor a mandate belongs to (the Edge Function needs it to look the sponsor up).
create or replace function public.dd_sponsor(p_mandate text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select sponsor_id from public.direct_debits where mandate_id = p_mandate order by created_at desc limit 1 $$;
revoke all on function public.dd_sponsor(text) from public, anon, authenticated;
grant execute on function public.dd_sponsor(text) to service_role;
