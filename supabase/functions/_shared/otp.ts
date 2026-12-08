// For functions that identify the caller with the service role (so the database policies do not apply): has this session entered its email code?
// Always true while OTP is not enforced (public.otp_config.enforced = false).
// deno-lint-ignore no-explicit-any
export async function otpVerified(admin: any, jwt: string, userId: string): Promise<boolean> {
  const { data: cfg } = await admin.from('otp_config').select('enforced').limit(1).maybeSingle();
  if (!cfg?.enforced) return true;
  let sessionId = '';
  try { sessionId = JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id ?? ''; } catch { /* not a JWT */ }
  if (!sessionId) return false;
  const { data } = await admin.from('otp_sessions').select('session_id').eq('session_id', sessionId).eq('user_id', userId).maybeSingle();
  return Boolean(data);
}
