-- Digital sponsor consent. Staff create a secure link; the sponsor signs without an account; staff see the signed record.
-- The link token is random (244 bits) and only its SHA-256 is stored. The sponsor-facing page talks to the database only
-- through consent_view / consent_sign (SECURITY DEFINER): anonymous users have no table access at all.

create table if not exists public.consent_requests (
  id          uuid primary key default gen_random_uuid(),
  orphan_id   uuid not null references public.orphans(id) on delete cascade,
  sponsor_id  uuid not null references public.sponsors(id) on delete cascade,
  token_hash  text not null unique,
  status      text not null default 'sent' check (status in ('sent', 'signed', 'revoked')),
  snapshot    jsonb not null,                       -- exactly what was shown to the sponsor and agreed to
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  created_by  uuid default auth.uid(),
  signed_at   timestamptz,
  signer_name text check (signer_name is null or char_length(signer_name) between 2 and 120),
  signature   text check (signature is null or (signature ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and char_length(signature) <= 300000)),
  signer_agent text check (signer_agent is null or char_length(signer_agent) <= 300),
  doc_hash    text,
  check ((status = 'signed') = (signed_at is not null))
);
create index if not exists consent_requests_orphan_idx on public.consent_requests (orphan_id, created_at desc);
create index if not exists consent_requests_sponsor_idx on public.consent_requests (sponsor_id);

alter table public.consent_requests enable row level security;
revoke all on public.consent_requests from anon, authenticated;
grant select on public.consent_requests to authenticated;
grant update (status) on public.consent_requests to authenticated;   -- revoke a pending link; nothing else is editable

drop policy if exists consent_requests_staff_read on public.consent_requests;
create policy consent_requests_staff_read on public.consent_requests for select to authenticated
  using ((select public.staff_role()) is not null);

-- Staff may only withdraw a link that is still pending. A signed record can never be changed.
drop policy if exists consent_requests_staff_revoke on public.consent_requests;
create policy consent_requests_staff_revoke on public.consent_requests for update to authenticated
  using ((select public.staff_role()) in ('admin', 'staff') and status = 'sent')
  with check (status = 'revoked');

-- Create a link (staff only). Returns the plain token once; only its hash is kept. Older pending links for the child are withdrawn.
create or replace function public.consent_create(p_orphan uuid, p_sponsor uuid, p_snapshot jsonb, p_days int default 14)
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
  if (select public.staff_role()) is null or (select public.staff_role()) not in ('admin', 'staff') then
    raise exception 'Tiada kebenaran' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 30 then raise exception 'Tempoh pautan tidak sah' using errcode = '22023'; end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot) <> 'object' or char_length(p_snapshot::text) > 20000 then
    raise exception 'Data dokumen tidak sah' using errcode = '22023';
  end if;
  update public.consent_requests set status = 'revoked' where orphan_id = p_orphan and status = 'sent';
  v_expires := now() + make_interval(days => p_days);
  insert into public.consent_requests (orphan_id, sponsor_id, token_hash, snapshot, expires_at)
  values (p_orphan, p_sponsor, encode(sha256(convert_to(v_token, 'utf8')), 'hex'), p_snapshot, v_expires)
  returning id into v_id;
  insert into public.audit_events (action, table_name, row_id, details)
  values ('consent.link', 'consent_requests', v_id::text, jsonb_build_object('orphan', p_orphan, 'days', p_days));
  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_expires);
end $$;

-- What the sponsor's page needs. Never returns anything for an unknown token.
create or replace function public.consent_view(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.consent_requests;
  v_status text;
begin
  if p_token is null or char_length(p_token) <> 64 then return jsonb_build_object('status', 'invalid'); end if;
  select * into r from public.consent_requests where token_hash = encode(sha256(convert_to(p_token, 'utf8')), 'hex');
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  v_status := case
    when r.status = 'revoked' then 'revoked'
    when r.status = 'sent' and r.expires_at <= now() then 'expired'
    when r.status = 'signed' and r.signed_at < now() - interval '30 days' then 'expired'
    else r.status end;
  return jsonb_build_object(
    'status', v_status,
    'snapshot', case when v_status in ('sent', 'signed') then r.snapshot end,
    'expires_at', r.expires_at,
    'signer_name', case when v_status = 'signed' then r.signer_name end,
    'signed_at', case when v_status = 'signed' then r.signed_at end,
    'signature', case when v_status = 'signed' then r.signature end);
end $$;

-- Record the signature. Works once per link, only before it expires or is withdrawn.
create or replace function public.consent_sign(p_token text, p_name text, p_signature text, p_agent text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex');
  v_id uuid;
  v_signed timestamptz;
  v_state text;
begin
  if char_length(coalesce(p_token, '')) <> 64 then return jsonb_build_object('status', 'invalid'); end if;
  if p_name is null or char_length(btrim(p_name)) not between 2 and 120 then return jsonb_build_object('status', 'bad_name'); end if;
  if p_signature is null or p_signature !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' or char_length(p_signature) > 300000 then
    return jsonb_build_object('status', 'bad_signature');
  end if;
  update public.consent_requests
     set status = 'signed', signed_at = now(), signer_name = btrim(p_name), signature = p_signature,
         signer_agent = left(p_agent, 300),
         doc_hash = encode(sha256(convert_to(snapshot::text || '|' || btrim(p_name) || '|' || now()::text, 'utf8')), 'hex')
   where token_hash = v_hash and status = 'sent' and expires_at > now()
   returning id, signed_at into v_id, v_signed;
  if v_id is null then
    select case when status = 'signed' then 'already_signed' when status = 'revoked' then 'revoked' else 'expired' end into v_state
      from public.consent_requests where token_hash = v_hash;
    return jsonb_build_object('status', coalesce(v_state, 'invalid'));
  end if;
  insert into public.audit_events (action, table_name, row_id, details)
  values ('consent.signed', 'consent_requests', v_id::text, jsonb_build_object('name', btrim(p_name)));
  return jsonb_build_object('status', 'signed', 'signed_at', v_signed);
end $$;

revoke all on function public.consent_create(uuid, uuid, jsonb, int) from public, anon, authenticated;
revoke all on function public.consent_view(text) from public, anon, authenticated;
revoke all on function public.consent_sign(text, text, text, text) from public, anon, authenticated;
grant execute on function public.consent_create(uuid, uuid, jsonb, int) to authenticated;
grant execute on function public.consent_view(text) to anon, authenticated;
grant execute on function public.consent_sign(text, text, text, text) to anon, authenticated;
