// Regenerates the Supabase sign-in email templates from the shared design in supabase/functions/send-email/templates.ts:
//   node --experimental-strip-types scripts/build-auth-templates.mjs
// Then paste the files into Supabase: Authentication, Email Templates (see supabase/email-templates/README.md).
import { writeFileSync } from 'node:fs';
import { authInviteEmail, authRecoveryEmail } from '../supabase/functions/send-email/templates.ts';

writeFileSync(new URL('../supabase/email-templates/invite.html', import.meta.url), authInviteEmail().html);
writeFileSync(new URL('../supabase/email-templates/recovery.html', import.meta.url), authRecoveryEmail().html);
console.log('invite.html and recovery.html written');
