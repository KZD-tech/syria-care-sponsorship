-- Sponsor type (individu / berkumpulan) and NGO area (kawasan), requested by Syria Care on 27/11/2026.

alter table public.sponsors add column if not exists sponsor_type text not null default 'individual';
alter table public.sponsors drop constraint if exists sponsors_sponsor_type_check;
alter table public.sponsors add constraint sponsors_sponsor_type_check check (sponsor_type in ('individual', 'group'));

alter table public.ngos add column if not exists area text;

-- A signed-in sponsor still edits only their contact details: the type is staff-only too.
create or replace function public.sponsors_guard_self_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if (select public.staff_role()) is not null then
    return new;
  end if;
  if new.user_id is distinct from old.user_id
     or new.monthly_amount is distinct from old.monthly_amount
     or new.status is distinct from old.status
     or new.sponsor_type is distinct from old.sponsor_type
     or new.external_key is distinct from old.external_key
     or new.legacy_email is distinct from old.legacy_email
     or new.import_notes is distinct from old.import_notes
     or new.payment_method is distinct from old.payment_method
     or new.joined_date is distinct from old.joined_date
     or new.portal_invited_at is distinct from old.portal_invited_at then
    raise exception 'Hanya admin Syria Care boleh mengubah medan ini.' using errcode = '42501';
  end if;
  return new;
end;
$$;
