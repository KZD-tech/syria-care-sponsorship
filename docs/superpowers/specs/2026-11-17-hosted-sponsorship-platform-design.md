# Hosted Sponsorship Platform Design

Status: Approved direction, implementation pending.

## Intent

Publish the existing React sponsorship application under KZD-tech and turn the current local prototype into a secure hosted system. It must support persistent sponsorship operations, authorised staff and sponsor access, private child photographs, editable document previews, and actual consent email delivery.

## Agreed stack

- GitHub: private repository `KZD-tech/syria-care-sponsorship`.
- Vercel: React hosting, preview deployments and server-side email endpoint.
- Supabase: Postgres, authentication, private file storage and audit records.
- Resend: consent request email delivery.

## Approach and alternatives

Use the selected managed services rather than a self-hosted backend. Keep React/Vite and incrementally replace in-memory state and local authentication, avoiding an unnecessary framework rewrite. Direct frontend-only deployment is not sufficient because existing state resets and local authentication is insecure. A full rebuild is rejected as unnecessary risk and effort.

## Phase 1: private source publication

Exclude actual imported records, generated exports, local configuration and backups from Git. Publish no passwords or authentication logs. Document the application's prototype status and setup instructions. Verify tests, lint, build and remote repository visibility before reporting publication.

## Phase 2: persistent data and identity

Store sponsors, children, staff profiles, sponsorship assignments, development updates, payments, consent documents and immutable audit events in Supabase. Migrate actual records directly from the excluded local source into the private database, never into GitHub.

Replace local passwords, sponsor phone-number passwords and URL-based demo access with Supabase Auth. Resolve each sponsor to a stable server-side account association. Require login; do not ship the current authentication bypass.

Enforce Row Level Security on all exposed tables and revoke anonymous access. Staff receive only the operations required by their role. Sponsors can read and update only their authorised records. Child photographs and documents reside in private buckets with authorised retrieval, never permanent public links.

## Phase 3: document and email workflow

Admin opens a document editor populated from the selected child and sponsor. A photograph uploaded to the child profile automatically appears in the document without separate manual linking. Placeholder, image and document text use one layout that is visually verified at A4 size.

Admin may edit the document text and details before saving a draft, previewing the resulting PDF or preparing an email. The preview must match the final download. Signed/sent document snapshots are immutable and versioned; corrections create a new version. Arabic text must use a compatible embedded font. No incomplete `NONE - ...` sponsorship period may appear.

The Vercel server endpoint authorises the admin, resolves the intended consent document and sends via Resend. Only the server receives `RESEND_API_KEY`; no service-role or mail key is exposed to the browser. Record pending, sent and failed delivery separately. Do not label a preview as a sent email. A verified sender domain is required before actual production delivery; use Resend's authorised test destination for initial verification.

## Boundaries and non-goals

No real payment gateway or automated WhatsApp provider in this iteration. Preserve the existing sponsorship, ledger, status and consent rules. Electronic signature records are not represented as certified signatures; legal review remains required. Public data exposure, demo authentication and storing child images as persistent data URLs are prohibited in production.

## Verification

Test persistence after refresh, staff/sponsor row isolation, role restrictions, inactive-user access revocation, private image access, editable PDF preview and final download, duplicate payment prevention, and consent email delivery states. Exercise browser flows and inspect rendered PDF pages. Verify the hosted deployment only after all required service credentials and authorised test accounts exist.
