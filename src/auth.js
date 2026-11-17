// Prototype login is deliberately disabled in the published source.
// Production authentication must use Supabase Auth and server-enforced RLS.
const LOGIN_DISABLED_ERROR = 'Login prototaip dimatikan. Gunakan Supabase Auth.';

export function login() {
  return { success: false, error: LOGIN_DISABLED_ERROR };
}

export function logout() {
  // Kept as an interface for the existing frontend prototype.
}

export function getSession() {
  return null;
}

export function isAuthenticated() {
  return false;
}

export function getCurrentUser() {
  return null;
}

export function hasRole() {
  return false;
}

export function changePassword() {
  return { success: false, error: LOGIN_DISABLED_ERROR };
}

export function resetPassword() {
  return { success: false, error: LOGIN_DISABLED_ERROR };
}
