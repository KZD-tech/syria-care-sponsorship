# Hosted Sponsorship Platform Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task with independent spec and quality review. Steps use checkbox syntax for tracking.

**Goal:** Publish the source privately and evolve the React prototype into a secure hosted sponsorship system using GitHub, Vercel, Supabase and Resend.

**Architecture:** Keep the React/Vite frontend. Replace local authentication and in-memory records through focused Supabase adapters, preserving the domain logic and UI. A Vercel server endpoint performs authorised Resend delivery. Sensitive source fixtures remain local-only and are migrated directly to Supabase.

**Tech Stack:** React 19, Vite 8, Vitest, Supabase Postgres/Auth/Storage/RLS, Vercel, Resend.

**Spec:** docs/superpowers/specs/2026-11-17-hosted-sponsorship-platform-design.md

## Global Constraints

- Never commit actual child or sponsor data, API keys, passwords or local configuration.
- Require authentication for hosted records; remove the frontend authentication bypass.
- Enforce authorization through RLS and server checks, not UI visibility.
- Store photographs and documents in private storage, never public buckets.
- Preserve existing business rules and verify real output, not button clicks.

## Review Focus

- Anonymous visitor: no child, sponsor, staff or payment records accessible.
- Sponsor session: only own profile and assigned children visible and mutable within granted rights.
- Edited document: preview and downloaded PDF match; images and Arabic glyphs render without overlap.
- Failed email: failure is visible and does not mark a document sent.
- Local actual data: remains excluded from all tracked files and source history.

### Task 1: Private source publication (current approved step)

**Files:**
- Modify: `.gitignore`, `README.md`
- Modify: `src/auth.js`, `src/LoginPage.jsx`
- Create: documentation under `docs/`
- Verify: `src/data.test.js` and complete test suite

- [ ] Exclude sensitive imported source records, backups, output, environment files and service local metadata before `git init`.
- [ ] Remove password-bearing debug logs and hardcoded demo passwords; document prototype-only authentication.
- [ ] Run `npm exec -- vitest run`, `npm run lint`, `npm run build`.
- [ ] Scan tracked paths and staged content for excluded data and known demo credentials.
- [ ] Create a private GitHub repository under KZD-tech, commit and push `main`.
- [ ] Read back the GitHub visibility, branch and commit; verify excluded files are absent remotely.

### Task 2: Data mapping and protected migration

**Files:**
- Create: `supabase/migrations/` schema and constrained relationship tables
- Create: local-only migration tooling outside tracked source
- Test: `supabase/tests/`

- [ ] Write failing fixture tests for stable child and sponsor IDs, assignment relationships, ledger records, staff roles and document versions.
- [ ] Implement normalised tables and one-way mapping from existing camelCase records.
- [ ] Reconcile imported record counts and relationships locally without logging personal data.
- [ ] Apply to an authenticated Supabase project and read back only aggregate counts.
- [ ] Commit only generic schema, tests and documentation.

### Task 3: Authentication and authorization

**Files:**
- Create: `src/lib/supabase.js`, auth/profile services and protected session UI
- Modify: `src/App.jsx`, `src/LoginPage.jsx`
- Create: role and RLS integration tests

- [ ] Write failing tests for signed-out access, staff role, own-sponsor access, another sponsor's record and deactivated staff.
- [ ] Replace local password auth with Supabase sessions and profile/role lookup; require login.
- [ ] Enable RLS, revoke anonymous access and write least-privilege policies for each operation.
- [ ] Run RLS tests and browser allow/deny cases using authorised test accounts.
- [ ] Commit and verify full tests, lint and build.

### Task 4: Persistent sponsorship operations and private media

**Files:**
- Create: focused record/mutation services
- Modify: app state handlers, child photo controls and consent/development actions
- Test: persistence and authorization tests

- [ ] Write failing tests for refresh persistence, assignment history, payment uniqueness, staff changes and own-sponsor updates.
- [ ] Connect each mutation to its authorised service and update UI only after confirmed success.
- [ ] Configure private photo/document buckets, size/type restrictions and role-scoped storage policies.
- [ ] Verify a real private image upload and authorised retrieval without a public URL.
- [ ] Commit and run full verification.

### Task 5: Editable PDF draft and preview

**Files:**
- Modify: `src/profilePdf.js` and profile document UI
- Create: document model and rendering tests
- Preserve: local source record exclusion

- [ ] Add failing layout/model tests for separate photo/agreement regions, missing contract dates, empty sponsor details and Arabic text.
- [ ] Build admin-editable document fields and a preview from the exact same data/model used for download.
- [ ] Render the uploaded photograph inside its reserved frame, use an Arabic-capable embedded font and paginate overflowing text.
- [ ] Download the PDF, extract text and inspect rendered pages with vision; test edited content appears in both preview and download.
- [ ] Commit and run full verification.

### Task 6: Authorised Resend delivery and Vercel deployment

**Files:**
- Create: `api/send-consent.js`, `vercel.json`, `.env.example`
- Modify: consent email preparation and delivery UI
- Create: endpoint validation and delivery-state tests

- [ ] Write failing endpoint tests for anonymous callers, sponsor callers, invalid recipients, missing server configuration and Resend failures.
- [ ] Implement session validation, document/recipient lookup, server-only Resend delivery and persistent pending/sent/failed status.
- [ ] Configure authorised service credentials in Vercel, never in Git or the frontend.
- [ ] Send only to an authorised test destination, read back the delivery state and provider response.
- [ ] Connect GitHub main to Vercel, deploy, verify production login and allow/deny flows and rendered PDF output.
- [ ] Commit and verify remote repository/deployment state.

## Execution note

The user selected immediate execution of the approved direction. Task 1 is being completed first at their explicit request to push to GitHub before the remaining service setup.
