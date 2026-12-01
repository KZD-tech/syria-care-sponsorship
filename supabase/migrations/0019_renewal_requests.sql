-- Renewal answers: when a contract is about to end, staff send the sponsor a private link; the sponsor says "sambung" or "tidak"
-- without an account. Staff then extend the sponsorship (or close the matter) from the app. Same safety pattern as the signing links:
-- the token is random (244 bits), only its SHA-256 is stored, and anonymous users reach the database only through renewal_view / renewal_respond.

create table if not exists public.renewal_requests (
  id            uuid primary key default gen_random_uuid(),
  sponsor_id    uuid not null references public.sponsors(id) on delete cascade,
  token_hash    text not null unique,
  status        text not null default 'sent' check (status in ('sent', 'agreed', 'declined', 'revoked')),
  snapshot      jsonb not null,                    -- what the sponsor was shown: { sponsor, children: [{ id, code, name, end_date, auto_debit, ended }] }
  expires_at    timestamptz not null,
  created_at    timestamptz not null default now(),
  created_by    uuid default auth.uid() references auth.users(id) on delete set null,
  responded_at  timestamptz,
  note          text check (note is null or char_length(note) <= 300),
  responder_agent text check (responder_agent is null or char_length(responder_agent) <= 300),
  handled_at    timestamptz,
  handled_by    uuid references auth.users(id) on delete set null,
  handled_name  text check (handled_name is null or char_length(handled_name) <= 80),
  check ((status in ('agreed', 'declined')) = (responded_at is not null))
);
create index if not exists renewal_requests_sponsor_idx on public.renewal_requests (sponsor_id, created_at desc);

alter table public.renewal_requests enable row level security;
revoke all on public.renewal_requests from anon, authenticated;
grant select (id, sponsor_id, status, snapshot, expires_at, created_at, created_by, responded_at, note, handled_at, handled_by, handled_name) on public.renewal_requests to authenticated;

drop policy if exists renewal_requests_staff_read on public.renewal_requests;
create policy renewal_requests_staff_read on public.renewal_requests for select to authenticated
  using ((select public.staff_role()) is not null);

-- Create a link (staff). Returns the plain token once. Older pending links for the sponsor are withdrawn.
create or replace function public.renewal_create(p_sponsor uuid, p_snapshot jsonb, p_days int default 21)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_id uuid;
  v_expires timestamptz;
begin
  if coalesce((select public.staff_role()), '') not in ('admin', 'staff') then
    raise exception 'Tiada kebenaran' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 60 then raise exception 'Tempoh pautan tidak sah' using errcode = '22023'; end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' or jsonb_typeof(p_snapshot -> 'children') <> 'array'
     or jsonb_array_length(p_snapshot -> 'children') not between 1 and 30 or char_length(p_snapshot::text) > 20000 then
    raise exception 'Data tidak sah' using errcode = '22023';
  end if;
  if not exists (select 1 from public.sponsors where id = p_sponsor) then raise exception 'Penaja tidak dijumpai' using errcode = 'P0002'; end if;
  update public.renewal_requests set status = 'revoked' where sponsor_id = p_sponsor and status = 'sent';
  v_expires := now() + make_interval(days => p_days);
  insert into public.renewal_requests (sponsor_id, token_hash, snapshot, expires_at)
  values (p_sponsor, encode(sha256(convert_to(v_token, 'utf8')), 'hex'), p_snapshot, v_expires)
  returning id into v_id;
  insert into public.audit_events (action, table_name, row_id, details)
  values ('renewal.link', 'sponsors', p_sponsor::text, jsonb_build_object('request', v_id, 'children', jsonb_array_length(p_snapshot -> 'children')));
  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_expires);
end $$;

-- What the sponsor's page needs. Nothing for an unknown token.
create or replace function public.renewal_view(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.renewal_requests;
  v_status text;
begin
  if p_token is null or char_length(p_token) <> 64 then return jsonb_build_object('status', 'invalid'); end if;
  select * into r from public.renewal_requests where token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex');
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  v_status := case
    when r.status = 'revoked' then 'revoked'
    when r.status = 'sent' and r.expires_at <= now() then 'expired'
    else r.status end;
  return jsonb_build_object(
    'status', v_status,
    'snapshot', case when v_status in ('sent', 'agreed', 'declined') then r.snapshot end,
    'expires_at', r.expires_at,
    'responded_at', case when v_status in ('agreed', 'declined') then r.responded_at end);
end $$;

-- Record the answer. Works once per link, only before it expires or is withdrawn.
create or replace function public.renewal_respond(p_token text, p_decision text, p_note text default null, p_agent text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex');
  v_id uuid;
  v_sponsor uuid;
  v_snapshot jsonb;
  v_at timestamptz;
  v_state text;
begin
  if char_length(coalesce(p_token, '')) <> 64 then return jsonb_build_object('status', 'invalid'); end if;
  if p_decision not in ('agree', 'decline') then return jsonb_build_object('status', 'bad_decision'); end if;
  update public.renewal_requests
     set status = case when p_decision = 'agree' then 'agreed' else 'declined' end,
         responded_at = now(), note = nullif(left(btrim(coalesce(p_note, '')), 300), ''), responder_agent = left(p_agent, 300)
   where token_hash = v_hash and status = 'sent' and expires_at > now()
   returning id, sponsor_id, snapshot, responded_at into v_id, v_sponsor, v_snapshot, v_at;
  if v_id is null then
    select case when status in ('agreed', 'declined') then 'already_answered' when status = 'revoked' then 'revoked' else 'expired' end into v_state
      from public.renewal_requests where token_hash = v_hash;
    return jsonb_build_object('status', coalesce(v_state, 'invalid'));
  end if;
  insert into public.audit_events (action, table_name, row_id, details)
  values (case when p_decision = 'agree' then 'renewal.agreed' else 'renewal.declined' end, 'sponsors', v_sponsor::text,
          jsonb_build_object('request', v_id, 'orphans', (select coalesce(jsonb_agg(c ->> 'code'), '[]'::jsonb) from jsonb_array_elements(v_snapshot -> 'children') c)));
  return jsonb_build_object('status', case when p_decision = 'agree' then 'agreed' else 'declined' end, 'responded_at', v_at);
end $$;

-- Staff mark an answer as dealt with (sponsorship extended, or deduction stopped).
create or replace function public.renewal_mark_handled(p_id uuid, p_name text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_sponsor uuid;
begin
  if coalesce((select public.staff_role()), '') not in ('admin', 'staff') then
    raise exception 'Tiada kebenaran' using errcode = '42501';
  end if;
  update public.renewal_requests set handled_at = now(), handled_by = (select auth.uid()), handled_name = left(p_name, 80)
   where id = p_id and status in ('agreed', 'declined') and handled_at is null returning sponsor_id into v_sponsor;
  if v_sponsor is null then raise exception 'Jawapan tidak dijumpai atau sudah diuruskan' using errcode = 'P0002'; end if;
  insert into public.audit_events (action, table_name, row_id, details) values ('renewal.handled', 'sponsors', v_sponsor::text, jsonb_build_object('request', p_id));
end $$;

revoke all on function public.renewal_create(uuid, jsonb, int) from public, anon, authenticated;
revoke all on function public.renewal_view(text) from public, anon, authenticated;
revoke all on function public.renewal_respond(text, text, text, text) from public, anon, authenticated;
revoke all on function public.renewal_mark_handled(uuid, text) from public, anon, authenticated;
grant execute on function public.renewal_create(uuid, jsonb, int) to authenticated;
grant execute on function public.renewal_view(text) to anon, authenticated;
grant execute on function public.renewal_respond(text, text, text, text) to anon, authenticated;
grant execute on function public.renewal_mark_handled(uuid, text) to authenticated;

-- A sponsor with renewal answers is "in use": it can be disabled but not deleted.
create or replace function public.sponsor_usage(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when (select public.staff_role()) is null then null else jsonb_build_object(
    'children', (select count(*) from public.orphans where sponsor_id = p_id),
    'payments', (select count(*) from public.payments where sponsor_id = p_id),
    'history', (select count(*) from public.sponsorship_history where sponsor_id = p_id or previous_sponsor_id = p_id),
    'consents', (select count(*) from public.consent_requests where sponsor_id = p_id) + (select count(*) from public.consents where sponsor_id = p_id),
    'notes', (select count(*) from public.sponsor_notes where sponsor_id = p_id),
    'renewals', (select count(*) from public.renewal_requests where sponsor_id = p_id)
  ) end;
$$;

create or replace function public.delete_sponsor(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u jsonb; uid uuid;
begin
  if (select public.staff_role()) is distinct from 'admin' then
    raise exception 'Hanya admin utama boleh memadam penaja.' using errcode = '42501';
  end if;
  u := public.sponsor_usage(p_id);
  if (u->>'children')::int + (u->>'payments')::int + (u->>'history')::int + (u->>'consents')::int + (u->>'notes')::int + (u->>'renewals')::int > 0 then
    raise exception 'Penaja ini mempunyai rekod dan tidak boleh dipadam. Nyahaktifkan sahaja.' using errcode = '23503';
  end if;
  select user_id into uid from public.sponsors where id = p_id;
  delete from public.sponsors where id = p_id;
  if not found then raise exception 'Penaja tidak dijumpai.' using errcode = 'P0002'; end if;
  if uid is not null and not exists (select 1 from public.staff_profiles where user_id = uid) then
    delete from auth.users where id = uid;
  end if;
  insert into public.audit_events(action, table_name, row_id) values ('sponsor.delete', 'sponsors', p_id::text);
end $$;
