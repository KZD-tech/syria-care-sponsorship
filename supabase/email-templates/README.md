# Email templates (Supabase Auth)

`invite.html` and `recovery.html` are generated from the shared design in `supabase/functions/send-email/templates.ts`:

```bash
node --experimental-strip-types scripts/build-auth-templates.mjs
```

Paste each file into Supabase: Authentication, Email Templates. Set the subject shown here.

| Template | File | Subject |
|---|---|---|
| Invite user | `invite.html` | Jemputan ke Syria Care |
| Reset password | `recovery.html` | Set semula kata laluan Syria Care |

- Sponsor and staff invitations share the "Invite user" template: it switches wording on `{{ .Data.sponsor_id }}` (sponsor) and greets by `{{ .Data.full_name }}` (staff).
- The logo is loaded from the address in `BRAND.logo`. After the move to the Syria Care domain, change it there and run the script again.
- The unused templates (Confirm sign up, Magic link, Change email, Reauthentication) are not reachable from the app, so they can stay as they are.
