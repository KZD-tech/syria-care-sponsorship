-- Aligns access rules with the LIVE schema (orphans/sponsors/payments with imported columns).
-- Roles come from public.staff_profiles via public.staff_role() (created in 0001).
-- Safe to re-run. Drops only policies and the empty, superseded monthly_payments table.

-- 1. Remove every existing policy on the legacy-shaped tables, then recreate them.
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
           where schemaname = 'public'
             and tablename in ('payments', 'consents', 'development_reports', 'sponsorship_history', 'staff')
  loop
    execute format('drop policy if exists %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

-- 2. payments: staff read; admin/staff write; a sponsor reads only their own payments.
create policy payments_staff_read on public.payments for select to authenticated
  using ((select public.staff_role()) is not null
         or sponsor_id in (select id from public.sponsors where user_id = (select auth.uid())));
create policy payments_staff_write on public.payments for all to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));

-- 3. Tables the app does not use yet: admin/staff only (sponsors see nothing for now).
create policy consents_staff_all on public.consents for all to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));
create policy reports_staff_all on public.development_reports for all to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));
create policy history_staff_all on public.sponsorship_history for all to authenticated
  using ((select public.staff_role()) in ('admin', 'staff'))
  with check ((select public.staff_role()) in ('admin', 'staff'));
create policy legacy_staff_admin_only on public.staff for all to authenticated
  using ((select public.staff_role()) = 'admin') with check ((select public.staff_role()) = 'admin');

-- 4. Remove anonymous access and dangerous privileges everywhere in public.
revoke all on all tables in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- 5. monthly_payments (from the first design) is empty and superseded by public.payments.
do $$
begin
  if to_regclass('public.monthly_payments') is not null
     and not exists (select 1 from public.monthly_payments) then
    drop table public.monthly_payments;
  end if;
end $$;

-- 6. Supabase helper that should not be callable through the REST API.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;
