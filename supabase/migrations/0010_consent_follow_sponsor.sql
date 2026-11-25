-- When a child's sponsor changes (a new sponsor takes over, or the sponsor is removed), pending signing links for the
-- previous sponsor are withdrawn so they can no longer be used. Signed records are never touched.
create or replace function public.revoke_consents_on_sponsor_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.consent_requests
     set status = 'revoked'
   where orphan_id = new.id and status = 'sent' and sponsor_id is distinct from new.sponsor_id;
  return new;
end $$;

revoke all on function public.revoke_consents_on_sponsor_change() from public, anon, authenticated;

drop trigger if exists orphans_revoke_consents on public.orphans;
create trigger orphans_revoke_consents
  after update of sponsor_id on public.orphans
  for each row when (old.sponsor_id is distinct from new.sponsor_id)
  execute function public.revoke_consents_on_sponsor_change();
