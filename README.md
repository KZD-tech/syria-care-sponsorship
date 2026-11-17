# Syria Care Sponsorship Management

React/Vite prototype for managing child sponsorships, sponsors, payments, staff, development reports and digital consent documents.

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
