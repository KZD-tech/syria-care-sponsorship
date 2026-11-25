-- Sponsors: delete only when nothing refers to them (admin only), otherwise disable. Disabling also blocks their portal login
-- and stops new children being assigned to them. Foreign keys already protect payments, children, history and old consents.

-- Direct deletes are limited to super admins (the app uses delete_sponsor() below).
drop policy if exists sponsors_delete on public.sponsors;
create policy sponsors_delete on public.sponsors for delete to authenticated
  using ((select public.staff_role()) = 'admin');

-- Signed consent requests are evidence: they are never removed along with a sponsor.
create or replace function public.sponsors_block_delete_with_consents()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from public.consent_requests where sponsor_id = old.id) then
    raise exception 'Penaja ini mempunyai rekod surat persetujuan dan tidak boleh dipadam. Nyahaktifkan sahaja.' using errcode = '23503';
  end if;
  return old;
end $$;
drop trigger if exists sponsors_block_delete_with_consents on public.sponsors;
create trigger sponsors_block_delete_with_consents before delete on public.sponsors
  for each row execute function public.sponsors_block_delete_with_consents();

-- What refers to a sponsor (shown to staff before they choose delete or disable).
create or replace function public.sponsor_usage(p_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select case when (select public.staff_role()) is null then null else jsonb_build_object(
    'children', (select count(*) from public.orphans where sponsor_id = p_id),
    'payments', (select count(*) from public.payments where sponsor_id = p_id),
    'history', (select count(*) from public.sponsorship_history where sponsor_id = p_id or previous_sponsor_id = p_id),
    'consents', (select count(*) from public.consent_requests where sponsor_id = p_id) + (select count(*) from public.consents where sponsor_id = p_id)
  ) end;
$$;
revoke all on function public.sponsor_usage(uuid) from public, anon;
grant execute on function public.sponsor_usage(uuid) to authenticated;

create or replace function public.delete_sponsor(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u jsonb; uid uuid;
begin
  if (select public.staff_role()) is distinct from 'admin' then
    raise exception 'Hanya admin utama boleh memadam penaja.' using errcode = '42501';
  end if;
  u := public.sponsor_usage(p_id);
  if (u->>'children')::int + (u->>'payments')::int + (u->>'history')::int + (u->>'consents')::int > 0 then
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
revoke all on function public.delete_sponsor(uuid) from public, anon;
grant execute on function public.delete_sponsor(uuid) to authenticated;

create or replace function public.set_sponsor_active(p_id uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if coalesce((select public.staff_role()), '') not in ('admin', 'staff') then
    raise exception 'Anda tiada kebenaran.' using errcode = '42501';
  end if;
  update public.sponsors set status = case when p_active then 'active' else 'inactive' end where id = p_id returning user_id into uid;
  if not found then raise exception 'Penaja tidak dijumpai.' using errcode = 'P0002'; end if;
  if uid is not null then
    update auth.users set banned_until = case when p_active then null else now() + interval '100 years' end where id = uid;
  end if;
  insert into public.audit_events(action, table_name, row_id) values (case when p_active then 'sponsor.enable' else 'sponsor.disable' end, 'sponsors', p_id::text);
end $$;
revoke all on function public.set_sponsor_active(uuid, boolean) from public, anon;
grant execute on function public.set_sponsor_active(uuid, boolean) to authenticated;

-- A disabled sponsor cannot be given new children (API callers; staff tools list active sponsors only).
create or replace function public.orphans_block_inactive_sponsor()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.sponsor_id is not null and new.sponsor_id is distinct from old.sponsor_id
     and exists (select 1 from public.sponsors where id = new.sponsor_id and status <> 'active') then
    raise exception 'Penaja ini telah dinyahaktifkan. Aktifkan semula sebelum menetapkan anak.' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists orphans_block_inactive_sponsor on public.orphans;
create trigger orphans_block_inactive_sponsor before update of sponsor_id on public.orphans
  for each row execute function public.orphans_block_inactive_sponsor();
