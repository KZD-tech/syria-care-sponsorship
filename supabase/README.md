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
- `0009_consent_requests.sql` adds digital sponsor consent. Staff create a link with `consent_create` (SECURITY DEFINER, staff only);
  the token is 244 random bits and only its SHA-256 is stored. The sponsor's page (`/tandatangan/<token>`, no login) uses only
  `consent_view` and `consent_sign` (SECURITY DEFINER, callable by `anon`); anonymous users have no table access. A link is valid for
  14 days, signs once, and can be withdrawn. The `consent_requests` snapshot keeps exactly what was shown and signed; staff can read
  rows and withdraw a pending link, nothing else (column-level grant on `status`, policy limited to `sent` -> `revoked`).
  The advisor warns that `anon` can execute these two SECURITY DEFINER functions: that is intentional.
- `0010_consent_follow_sponsor.sql` withdraws a child's pending signing links when the child's sponsor changes (trigger on
  `orphans.sponsor_id`). Signed records are never touched; the app ignores a signature made by a previous sponsor.
- `0011_sponsorship_end_details.sql` adds `end_reason` (fixed list), `effective_date` and `original_end` to `sponsorship_history`, used by
  the 'ended' row written by Henti Tajaan. A check keeps them empty on other actions (not validated against older rows).

`public.staff_role()` is intentionally callable by signed-in users: it only returns the caller's own role and is
used by every policy.

Never commit real records. Import data directly into Supabase.
- 0012: sponsors may read (never write) reports, report photos and history of their own children (`is_my_orphan`).
- 0013/0014: sponsor portal access. `sponsors.portal_invited_at`; a trigger lets a signed-in sponsor change only their contact details (never `user_id`, amount or status); `sponsor_portal_status()` (staff only).
- Edge Function `invite-sponsor` (`supabase/functions/invite-sponsor`, deploy with `supabase functions deploy invite-sponsor`): staff-only invite / resend / revoke. In Supabase Auth settings add `https://syria-care-sponsorship.vercel.app/**` to the Redirect URLs, and set a custom SMTP sender for production.
- 0015: sponsors with no records can be deleted (super admin, `delete_sponsor`); others are disabled (`set_sponsor_active`: blocks portal login and new assignments). `sponsor_usage` shows what refers to a sponsor.
- 0016: `staff_login_status()` (super admin only) gives each staff member's login email and whether they have signed in. Edge Function `invite-staff` (super admin only): invite / resend; deploy with `supabase functions deploy invite-staff` and keep `ALLOWED_ORIGINS` in step with the site domain.
- 0017: `sponsors.sponsor_type` ('individual' | 'group') and `ngos.area` (kawasan), both staff-only to change. Applied together with two data updates on the live project (not in a migration): the five NGOs were renamed to Syria Care's codes (EMAAR, ULFAH, SCS-KM, SCS-L, SATIBI) with country and area, and 64 sponsors whose names clearly describe a group or organisation (GROUP, TABUNG, FRIENDS, SAHABAT, TEAM, KELUARGA, SDN BHD, RESOURCES, MOMMIES) were marked as group. Staff can correct any sponsor on its edit form.
- Edge Function `send-reminders` (staff only): sends reminder templates through the WhatsApp Business API; returns `configured: false` until a provider is connected in `provider.ts`. See `docs/whatsapp-api.md`.
- 0018: `sponsor_notes` (internal notes and follow-ups per sponsor). Staff read; admin and staff add notes and mark follow-ups done; the text is never edited; only the super admin can delete. A sponsor with notes counts as "in use" (`sponsor_usage`, `delete_sponsor`), so it can be disabled but not deleted.
- 0019: `renewal_requests` (jawapan sambung tajaan). Staf mencipta pautan peribadi (`renewal_create`, hanya hash disimpan, sah 21 hari); penaja menjawab di `/sambung/<token>` tanpa log masuk (`renewal_view`, `renewal_respond`, sekali sahaja); staf menandakan selesai (`renewal_mark_handled`). Semua tindakan dalam `audit_events`. Penaja yang ada permintaan sambungan dikira "digunakan" (tidak boleh dipadam, boleh dinyahaktifkan).
- 0020: bayaran dalam talian (Bayarcash). `pay_links` (pautan bayar peribadi), `online_payments` (pesanan), `pay_due` (bulan belum dibayar, dikira di pelayan), `pay_link_create`/`pay_view`/`pay_due_mine`, dan `pay_prepare`/`online_payment_mark`/`online_payment_settle` yang hanya boleh dipanggil oleh `service_role`. Lihat `docs/bayarcash.md`.
- 0021: Direct Debit (e-mandat FPX Bayarcash). `direct_debits`, `direct_debit_charges`, `dd_plan`, `dd_prepare`/`dd_set`/`dd_record`/`dd_sponsor` (service_role sahaja); `pay_payload` kini membawa `debit`. Lihat `docs/bayarcash.md`.
- Edge Function `send-email` (staff only): branded reminder, signing-link and receipt emails through Resend, plus a preview mode. Templates live in `supabase/functions/send-email/templates.ts`. Without `RESEND_API_KEY` it only previews. See `docs/email-resend.md`.
