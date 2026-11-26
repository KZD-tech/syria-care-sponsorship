-- Super admins see each staff member's login email and whether they have signed in yet (auth.users is not readable from the app).
create or replace function public.staff_login_status()
returns table (user_id uuid, email text, last_sign_in_at timestamptz, accepted boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select sp.user_id, u.email::text, u.last_sign_in_at, (u.last_sign_in_at is not null)
  from public.staff_profiles sp
  join auth.users u on u.id = sp.user_id
  where (select public.staff_role()) = 'admin';
$$;
revoke all on function public.staff_login_status() from public, anon;
grant execute on function public.staff_login_status() to authenticated;
