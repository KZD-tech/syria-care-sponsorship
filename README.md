# Syria Care Sponsorship Management

React/Vite application for managing child sponsorships, sponsors, monthly payments, staff, development reports and consent documents. Data lives in Supabase (Auth, Postgres with Row Level Security, private Storage); the frontend is hosted on Vercel.

## Local development

```sh
npm install
cp .env.example .env.local   # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Verification:

```sh
npm exec -- vitest run
npm run lint
npm run build
```

Tests use synthetic fixtures only; real records are never committed.

## Deployment (Vercel)

Vercel builds `main` automatically (`vercel.json`). Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in the Vercel project for Production and Preview, then redeploy. The anon key is public by design; Row Level Security protects the data. **Never** put the service-role key in a `VITE_` variable or in this repository.

## Database (Supabase)

See `supabase/README.md` for the live schema and migration history. Access is role-based through `public.staff_profiles` (`admin`, `staff`, `viewer`):

1. Create the user in Supabase Auth.
2. Add a row to `public.staff_profiles` with the user's UUID and role.

Sponsors can only read their own records once `sponsors.user_id` is linked to their Auth account.

## Status

- Edits made in the app are not yet written back to Supabase (they reset on refresh).
- Resend email delivery is not active yet; email screens are drafts.
- PDF templates require organisation/legal review before operational use.

Design notes and the implementation checklist are in `docs/superpowers/`.
