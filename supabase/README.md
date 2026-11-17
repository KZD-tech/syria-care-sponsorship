# Database notes

The live database uses the tables created by `supabase-schema.sql` plus the imported columns
(`orphans.external_id`, `sponsorship_end`, `payments.month/year`, ...). Role-based access is done with
`public.staff_profiles` and `public.staff_role()`.

Migration history:
- `0001_core_schema.sql` and `0002_remove_legacy_staff_policies.sql` were applied first. Their `create table` parts
  were skipped on the live DB (tables already existed); the role function, `staff_profiles`, report tables and policies took effect.
  Do not use 0001 to create a new project: it describes an earlier design that the live data does not follow.
- `0003_rls_live_schema.sql` replaces the remaining legacy policies, revokes anonymous access and is safe to re-run.

Never commit real records. Import data directly into Supabase.
