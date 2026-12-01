-- Internal notes and follow-ups on sponsors. Staff only; a note's text is never edited, only its follow-up fields change.

create table if not exists public.sponsor_notes (
  id            uuid primary key default gen_random_uuid(),
  sponsor_id    uuid not null references public.sponsors(id) on delete cascade,
  kind          text not null default 'note' check (kind in ('note', 'call', 'whatsapp', 'email', 'visit')),
  body          text not null check (char_length(btrim(body)) between 1 and 2000),
  follow_up_on  date,
  follow_up_done_at timestamptz,
  assigned_to   uuid references auth.users(id) on delete set null,
  assigned_name text check (char_length(assigned_name) <= 80),
  author_id     uuid default auth.uid() references auth.users(id) on delete set null,
  author_name   text check (char_length(author_name) <= 80),
  created_at    timestamptz not null default now()
);
create index if not exists sponsor_notes_sponsor_idx on public.sponsor_notes (sponsor_id, created_at desc);
create index if not exists sponsor_notes_open_followup_idx on public.sponsor_notes (follow_up_on) where follow_up_on is not null and follow_up_done_at is null;

alter table public.sponsor_notes enable row level security;
revoke all on public.sponsor_notes from anon;
revoke all on public.sponsor_notes from authenticated;
grant select, insert on public.sponsor_notes to authenticated;
grant update (follow_up_on, follow_up_done_at, assigned_to, assigned_name) on public.sponsor_notes to authenticated;
grant delete on public.sponsor_notes to authenticated;

create policy sponsor_notes_read on public.sponsor_notes for select to authenticated
  using ((select public.staff_role()) is not null);
create policy sponsor_notes_insert on public.sponsor_notes for insert to authenticated
  with check ((select public.staff_role()) in ('admin', 'staff') and author_id = (select auth.uid()));
create policy sponsor_notes_update on public.sponsor_notes for update to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));
create policy sponsor_notes_delete on public.sponsor_notes for delete to authenticated
  using ((select public.staff_role()) = 'admin');

-- A sponsor with notes is not "empty": it can be disabled but not deleted, like one with payments.
create or replace function public.sponsor_usage(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when (select public.staff_role()) is null then null else jsonb_build_object(
    'children', (select count(*) from public.orphans where sponsor_id = p_id),
    'payments', (select count(*) from public.payments where sponsor_id = p_id),
    'history', (select count(*) from public.sponsorship_history where sponsor_id = p_id or previous_sponsor_id = p_id),
    'consents', (select count(*) from public.consent_requests where sponsor_id = p_id) + (select count(*) from public.consents where sponsor_id = p_id),
    'notes', (select count(*) from public.sponsor_notes where sponsor_id = p_id)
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
  if (u->>'children')::int + (u->>'payments')::int + (u->>'history')::int + (u->>'consents')::int + (u->>'notes')::int > 0 then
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
