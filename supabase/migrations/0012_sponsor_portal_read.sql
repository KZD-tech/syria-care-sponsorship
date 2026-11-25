-- Sponsor portal: a sponsor may READ (never write) the progress reports, report photos and
-- sponsorship history of the children they currently sponsor, plus their own history rows.

create or replace function public.is_my_orphan(p_orphan uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.orphans o
    join public.sponsors s on s.id = o.sponsor_id
    where o.id = p_orphan and s.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_my_orphan(uuid) from public, anon;
grant execute on function public.is_my_orphan(uuid) to authenticated;

create policy reports_sponsor_read on public.development_reports
  for select to authenticated
  using (public.is_my_orphan(orphan_id));

create policy history_sponsor_read on public.sponsorship_history
  for select to authenticated
  using (
    sponsor_id in (select s.id from public.sponsors s where s.user_id = (select auth.uid()))
    or previous_sponsor_id in (select s.id from public.sponsors s where s.user_id = (select auth.uid()))
  );

-- Report photos live under reports/<orphan uuid>/...
create policy sc_files_sponsor_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'report-attachments'
    and (storage.foldername(name))[1] = 'reports'
    and (storage.foldername(name))[2] ~ '^[0-9a-f-]{36}$'
    and public.is_my_orphan(((storage.foldername(name))[2])::uuid)
  );
