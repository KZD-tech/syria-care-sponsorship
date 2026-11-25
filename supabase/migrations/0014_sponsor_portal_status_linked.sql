-- Staff status view now also says whether a sponsor has a linked login at all.
drop function if exists public.sponsor_portal_status();
create or replace function public.sponsor_portal_status()
returns table (sponsor_id uuid, linked boolean, invited_at timestamptz, last_sign_in_at timestamptz, banned boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.user_id is not null, s.portal_invited_at, u.last_sign_in_at, coalesce(u.banned_until > now(), false)
  from public.sponsors s
  left join auth.users u on u.id = s.user_id
  where (select public.staff_role()) is not null;
$$;
revoke all on function public.sponsor_portal_status() from public, anon;
grant execute on function public.sponsor_portal_status() to authenticated;
