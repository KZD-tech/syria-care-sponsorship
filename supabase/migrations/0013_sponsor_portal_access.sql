-- Sponsor portal access: invitation bookkeeping, staff-only status view, and a guard so a signed-in
-- sponsor can edit only their contact details (never their login link, amount or status).

alter table public.sponsors add column if not exists portal_invited_at timestamptz;

create or replace function public.sponsors_guard_self_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Only API callers are restricted; the dashboard, migrations and the service role pass through.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if (select public.staff_role()) is not null then
    return new;
  end if;
  if new.user_id is distinct from old.user_id
     or new.monthly_amount is distinct from old.monthly_amount
     or new.status is distinct from old.status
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

drop trigger if exists sponsors_guard_self_update on public.sponsors;
create trigger sponsors_guard_self_update
  before update on public.sponsors
  for each row execute function public.sponsors_guard_self_update();

-- Staff see whether each sponsor has been invited and has signed in (auth.users is not readable from the app).
create or replace function public.sponsor_portal_status()
returns table (sponsor_id uuid, invited_at timestamptz, last_sign_in_at timestamptz, banned boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.portal_invited_at, u.last_sign_in_at, (u.banned_until is not null and u.banned_until > now())
  from public.sponsors s
  left join auth.users u on u.id = s.user_id
  where (select public.staff_role()) is not null;
$$;
revoke all on function public.sponsor_portal_status() from public, anon;
grant execute on function public.sponsor_portal_status() to authenticated;
