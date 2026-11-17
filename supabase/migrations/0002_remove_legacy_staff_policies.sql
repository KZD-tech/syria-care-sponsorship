-- Fixes: "infinite recursion detected in policy for relation staff".
-- supabase-schema.sql (legacy) added RLS policies on sponsors/orphans/staff that query the
-- legacy public.staff table, and its "Admins have full access to staff" policy queries staff
-- from inside itself. This app uses public.staff_profiles + public.staff_role() instead
-- (see 0001_core_schema.sql), so the legacy policies are removed.
-- Non-destructive: only policies are dropped; no tables or rows are touched.
do $$
declare
  p record;
begin
  for p in
    select * from (values
      ('orphans',  'Admins have full access to orphans'),
      ('orphans',  'Staff can read orphans'),
      ('orphans',  'Staff can update orphans'),
      ('orphans',  'Sponsors can view sponsored orphans'),
      ('sponsors', 'Admins have full access to sponsors'),
      ('sponsors', 'Staff can read sponsors'),
      ('sponsors', 'Sponsors can view own profile'),
      ('sponsors', 'Sponsors can update own profile'),
      ('staff',    'Admins have full access to staff')
    ) as t(tbl, pol)
  loop
    if to_regclass('public.' || p.tbl) is not null then
      execute format('drop policy if exists %I on public.%I', p.pol, p.tbl);
    end if;
  end loop;
end $$;
