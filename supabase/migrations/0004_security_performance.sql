-- Security and performance hardening (from Supabase advisors + manual review). Safe to re-run.

-- 1. Legacy trigger functions: pin search_path (they only use NEW/NOW()/CURRENT_DATE).
alter function public.update_updated_at_column() set search_path = '';
alter function public.check_payment_status() set search_path = '';

-- 2. Duplicate updated_at triggers and duplicate indexes (legacy ones are kept).
drop trigger if exists orphans_updated on public.orphans;
drop trigger if exists sponsors_updated on public.sponsors;
drop index if exists public.orphans_sponsor_idx;
drop index if exists public.orphans_status_idx;

-- 3. Covering indexes for foreign keys.
create index if not exists orphans_created_by_idx on public.orphans (created_by);
create index if not exists development_reports_created_by_idx on public.development_reports (created_by);
create index if not exists sponsorship_history_created_by_idx on public.sponsorship_history (created_by);
create index if not exists sponsorship_history_previous_sponsor_idx on public.sponsorship_history (previous_sponsor_id);

-- 4. One permissive policy per action: replace FOR ALL write policies (which also matched SELECT)
--    with separate insert/update/delete policies.
do $$
declare
  t record;
  cond text;
begin
  for t in select * from (values
    ('orphans', 'orphans_staff_write', 'staff'),
    ('payments', 'payments_staff_write', 'staff'),
    ('sponsors', 'sponsors_staff_write', 'staff'),
    ('staff_profiles', 'staff_admin_write', 'admin'),
    ('yearly_orphan_totals', 'yearly_admin_write', 'admin'),
    ('monthly_sponsorship_counts', 'counts_admin_write', 'admin')
  ) as v(tbl, old_policy, who)
  loop
    cond := case t.who when 'admin' then '(select public.staff_role()) = ''admin'''
                       else '(select public.staff_role()) in (''admin'', ''staff'')' end;
    execute format('drop policy if exists %I on public.%I', t.old_policy, t.tbl);
    execute format('drop policy if exists %I on public.%I', t.tbl || '_insert', t.tbl);
    execute format('drop policy if exists %I on public.%I', t.tbl || '_update', t.tbl);
    execute format('drop policy if exists %I on public.%I', t.tbl || '_delete', t.tbl);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)', t.tbl || '_insert', t.tbl, cond);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', t.tbl || '_update', t.tbl, cond, cond);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)', t.tbl || '_delete', t.tbl, cond);
  end loop;
end $$;

-- sponsors: one UPDATE policy covering staff and the sponsor's own row (was two permissive policies).
drop policy if exists sponsors_self_update on public.sponsors;
drop policy if exists sponsors_update on public.sponsors;
create policy sponsors_update on public.sponsors for update to authenticated
  using ((select public.staff_role()) in ('admin', 'staff') or user_id = (select auth.uid()))
  with check ((select public.staff_role()) in ('admin', 'staff') or user_id = (select auth.uid()));

-- staff_profiles: admins read all through staff_self_read already; keep one SELECT policy.

-- 5. Audit log is append-only.
revoke update, delete on public.audit_events from authenticated;

-- 6. Storage: legacy policies referenced the old public.staff table (nobody could use the buckets).
drop policy if exists "Admin can manage all files" on storage.objects;
drop policy if exists "Staff can upload files" on storage.objects;
drop policy if exists "Staff can view files" on storage.objects;
drop policy if exists sc_files_staff_read on storage.objects;
drop policy if exists sc_files_staff_insert on storage.objects;
drop policy if exists sc_files_staff_update on storage.objects;
drop policy if exists sc_files_staff_delete on storage.objects;
create policy sc_files_staff_read on storage.objects for select to authenticated
  using (bucket_id in ('orphan-photos', 'consent-documents', 'report-attachments') and (select public.staff_role()) is not null);
create policy sc_files_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('orphan-photos', 'consent-documents', 'report-attachments') and (select public.staff_role()) in ('admin', 'staff'));
create policy sc_files_staff_update on storage.objects for update to authenticated
  using (bucket_id in ('orphan-photos', 'consent-documents', 'report-attachments') and (select public.staff_role()) in ('admin', 'staff'))
  with check (bucket_id in ('orphan-photos', 'consent-documents', 'report-attachments') and (select public.staff_role()) in ('admin', 'staff'));
create policy sc_files_staff_delete on storage.objects for delete to authenticated
  using (bucket_id in ('orphan-photos', 'consent-documents', 'report-attachments') and (select public.staff_role()) = 'admin');
