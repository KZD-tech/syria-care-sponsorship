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

See `supabase/README.md`. The live project already holds the imported records; access is controlled by
Row Level Security through `public.staff_profiles` (roles `admin`, `staff`, `viewer`). Create staff accounts in
Supabase Auth, then add each to `public.staff_profiles`. Never use the service-role key in the browser.
