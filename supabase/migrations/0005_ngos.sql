-- NGO partners as their own table, each with a unique code. Safe to re-run.
create table if not exists public.ngos (
  id             uuid primary key default gen_random_uuid(),
  code           text not null,
  name           text not null,
  full_name      text,
  country        text,
  contact_person text,
  phone          text,
  email          text,
  notes          text,
  active         boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint ngos_code_key unique (code),
  constraint ngos_name_key unique (name),
  constraint ngos_code_format check (code ~ '^[A-Z0-9][A-Z0-9_-]{0,19}$')
);
drop trigger if exists ngos_updated on public.ngos;
create trigger ngos_updated before update on public.ngos for each row execute function public.set_updated_at();

-- Seed from the NGO names already on the children (provisional code = name; edit later in the app).
insert into public.ngos (code, name)
select distinct upper(btrim(ngo)), upper(btrim(ngo)) from public.orphans
where nullif(btrim(ngo), '') is not null and upper(btrim(ngo)) ~ '^[A-Z0-9][A-Z0-9_-]{0,19}$'
on conflict do nothing;

-- Children reference the NGO by id; an NGO with children cannot be deleted.
alter table public.orphans add column if not exists ngo_id uuid references public.ngos(id) on delete restrict;
create index if not exists orphans_ngo_id_idx on public.orphans (ngo_id);

-- Keep the legacy orphans.ngo text in step with ngo_id (sponsors read the name from it; CSV imports may send only the name or code).
create or replace function public.sync_orphan_ngo() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ngo_id is null and nullif(btrim(new.ngo), '') is not null then
    select n.id, n.name into new.ngo_id, new.ngo from public.ngos n
    where n.name = upper(btrim(new.ngo)) or n.code = upper(btrim(new.ngo)) limit 1;
  elsif new.ngo_id is not null then
    select n.name into new.ngo from public.ngos n where n.id = new.ngo_id;
  end if;
  return new;
end $$;
drop trigger if exists orphans_sync_ngo on public.orphans;
create trigger orphans_sync_ngo before insert or update of ngo_id, ngo on public.orphans for each row execute function public.sync_orphan_ngo();

-- Link existing children (runs after the sync trigger exists, so their text is normalised too).
update public.orphans o set ngo_id = n.id from public.ngos n where o.ngo_id is null and upper(btrim(o.ngo)) = n.name;

create or replace function public.propagate_ngo_name() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.orphans set ngo = new.name where ngo_id = new.id and ngo is distinct from new.name;
  return new;
end $$;
drop trigger if exists ngos_propagate_name on public.ngos;
create trigger ngos_propagate_name after update of name on public.ngos for each row execute function public.propagate_ngo_name();

-- Access: every staff role reads; only admins change NGOs.
alter table public.ngos enable row level security;
revoke all on public.ngos from anon;
grant select, insert, update, delete on public.ngos to authenticated;
drop policy if exists ngos_staff_read on public.ngos;
drop policy if exists ngos_insert on public.ngos;
drop policy if exists ngos_update on public.ngos;
drop policy if exists ngos_delete on public.ngos;
create policy ngos_staff_read on public.ngos for select to authenticated using ((select public.staff_role()) is not null);
create policy ngos_insert on public.ngos for insert to authenticated with check ((select public.staff_role()) = 'admin');
create policy ngos_update on public.ngos for update to authenticated using ((select public.staff_role()) = 'admin') with check ((select public.staff_role()) = 'admin');
create policy ngos_delete on public.ngos for delete to authenticated using ((select public.staff_role()) = 'admin');
