# Database notes

The live database uses the tables created by `supabase-schema.sql` plus the imported columns
(`orphans.external_id`, `sponsorship_end`, `payments.month/year`, ...). Role-based access is done with
`public.staff_profiles` and `public.staff_role()`.

Migration history:
- `0001_core_schema.sql` and `0002_remove_legacy_staff_policies.sql` were applied first. Their `create table` parts
  were skipped on the live DB (tables already existed); the role function, `staff_profiles`, report tables and policies took effect.
  Do not use 0001 to create a new project: it describes an earlier design that the live data does not follow.
- `0003_rls_live_schema.sql` replaces the remaining legacy policies, revokes anonymous access and is safe to re-run.
- `0004_security_performance.sql` pins function search paths, removes duplicate triggers/indexes, splits write policies
  per action, makes `audit_events` append-only and replaces the broken Storage policies. Safe to re-run.
- `0005_ngos.sql` adds `public.ngos` (unique `code` and `name`) and `orphans.ngo_id`. The legacy `orphans.ngo` text is kept in
  sync by trigger (sponsors read it), renaming an NGO updates its children, and an NGO with children cannot be deleted.
  Codes were seeded provisionally from the NGO names; admins edit them on the Rakan NGO page.
- `0006_payment_ledger_rpc.sql` adds `public.payment_ledger()`: the app's payment load, grouped per child and sponsor in a compact
  JSON (~220 kB instead of ~2.9 MB of rows). It is SECURITY INVOKER, so Row Level Security still decides what each caller sees.
- `0007_report_photo_limits.sql` limits the private `report-attachments` bucket to images (JPEG/PNG/WebP) of at most 5 MB.
  Development report photos are stored at `reports/<orphan_id>/<report_id>/<n>.jpg` and listed in `development_reports.photos`.
- `0008_payment_proofs.sql` adds `payments.proof_path` and the private `payment-proofs` bucket (JPEG or PDF, at most 5 MB).
  One file may serve several payments (bulk recording). Files are stored at `proofs/<uuid>.jpg|pdf`; a database check rejects
  any other path. Staff upload and read every proof; a sponsor reads only the proofs of their own payments (policy looks the
  path up in `payments`). Proofs are never overwritten; admins can delete, staff only their own unused uploads.

`public.staff_role()` is intentionally callable by signed-in users: it only returns the caller's own role and is
used by every policy.

Never commit real records. Import data directly into Supabase.
