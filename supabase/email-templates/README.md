# Email templates (Supabase Auth)

Paste each file into Supabase: Authentication, Email Templates. Set the subject shown here.

| Template | File | Subject |
|---|---|---|
| Invite user | `invite.html` | Jemputan ke Syria Care |
| Reset password | `recovery.html` | Set semula kata laluan Syria Care |

- Sponsor and staff invitations share the "Invite user" template: it switches wording on `{{ .Data.sponsor_id }}` (sponsor) and greets by `{{ .Data.full_name }}` (staff).
- The logo is loaded from `https://syria-care-sponsorship.vercel.app/syria-care-logo.png`. After the move to the Syria Care domain, change the address in both files.
- The unused templates (Confirm sign up, Magic link, Change email, Reauthentication) are not reachable from the app, so they can stay as they are.
