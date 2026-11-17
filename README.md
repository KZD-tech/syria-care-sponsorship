# Syria Care Sponsorship Management

React/Vite prototype for managing child sponsorships, sponsors, payments, staff, development reports and digital consent documents.

## Quick Start

### 1. Supabase Setup
1. Go to https://supabase.com/dashboard
2. Create new project: `syria-care-sponsorship`
3. Copy Project URL and anon key
4. Run `supabase-schema.sql` in SQL Editor

### 2. Local Development
```sh
npm install
cp .env.example .env
# Edit .env with your Supabase credentials
npm run dev
```

### 3. Deploy to Vercel
```sh
vercel login
./deploy.sh
```

## Project Structure

```
├── src/
│   ├── supabaseClient.js    # Supabase configuration
│   ├── auth.js              # Authentication functions
│   ├── db.js                # Database operations
│   └── ...
├── supabase-schema.sql      # Database schema + RLS
├── vercel.json              # Vercel config
├── .env.example             # Environment template
├── deploy.sh                # Deployment script
└── SETUP_GUIDE.md           # Detailed setup guide
```

## Status

This repository contains the frontend prototype and domain tests. It is not yet a production system.

- Application changes are held in memory and reset on refresh.
- Real imported child/sponsor records are intentionally excluded from Git.
- Supabase authentication, persistent data and private media are being integrated.
- Resend email delivery is not active yet; current email screens are drafts.
- PDF templates require organisation/legal review before operational use.

## Local development

```sh
npm install
npm run dev
```

Verification:

```sh
npm exec -- vitest run
npm run lint
npm run build
```

Tests that depend on the excluded `src/data.js` require the authorised local data fixture. The hosted implementation will use protected Supabase records instead.

## Planned hosted architecture

- GitHub: private source control
- Vercel: frontend hosting and server-side mail endpoint
- Supabase: Auth, Postgres, RLS and private Storage
- Resend: consent email delivery

Design and implementation checklist are in `docs/superpowers/`. No credentials are required or included for the frontend prototype.

## Database setup (Supabase)

1. In the Supabase SQL Editor, run in order: `0000_archive_legacy_tables.sql` (renames old legacy tables to `*_legacy`, no data deleted), `0001_core_schema.sql` (schema + RLS) and `0002_remove_legacy_staff_policies.sql`. All three are safe to re-run.
2. Generate the import files locally from the authorised CSV exports (output is git-ignored):

   ```sh
   python3 scripts/build_import_sql.py MASTERLIST.csv REPORT.csv
   ```

3. Run `private-data/import/01_sponsors_orphans.sql`, `02_payments.sql`, then `03_report.sql` in the SQL Editor. They are idempotent.
4. Create staff accounts in Supabase Auth, then add each to `public.staff_profiles` with a role (`admin`, `staff` or `viewer`). Never use the service-role key in the browser.
