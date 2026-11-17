import { supabase } from './supabaseClient';

// ============================================
// AUTHENTICATION FUNCTIONS
// ============================================

export async function login(email, password) {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    // Get user profile with role
    const { data: profile, error: profileError } = await supabase
      .from('staff')
      .select('*')
      .eq('user_id', data.user.id)
      .single();

    if (profileError && profileError.code !== 'PGRST116') {
      // Check if sponsor
      const { data: sponsor, error: sponsorError } = await supabase
        .from('sponsors')
        .select('*')
        .eq('user_id', data.user.id)
        .single();

      if (sponsorError) throw sponsorError;

      return {
        success: true,
        user: data.user,
        profile: sponsor,
        role: 'sponsor',
        session: data.session,
      };
    }

    return {
      success: true,
      user: data.user,
      profile,
      role: profile?.role || 'staff',
      session: data.session,
    };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function logout() {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function getSession() {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    return session;
  } catch (error) {
    console.error('Error getting session:', error);
    return null;
  }
}

export async function getCurrentUser() {
  try {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) throw error;
    return user;
  } catch (error) {
    console.error('Error getting user:', error);
    return null;
  }
}

export async function isAuthenticated() {
  const session = await getSession();
  return !!session;
}

export async function hasRole(requiredRole) {
  const user = await getCurrentUser();
  if (!user) return false;

  const { data: staff } = await supabase
    .from('staff')
    .select('role')
    .eq('user_id', user.id)
    .single();

  return staff?.role === requiredRole;
}

// ============================================
// PASSWORD MANAGEMENT
// ============================================

export async function changePassword(newPassword) {
  try {
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function resetPassword(email) {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// USER REGISTRATION (Admin only)
// ============================================

export async function registerStaff(email, password, userData) {
  try {
    // Create auth user
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
    });

    if (authError) throw authError;

    // Create staff profile
    const { data: profile, error: profileError } = await supabase
      .from('staff')
      .insert([{
        user_id: authData.user.id,
        ...userData,
      }])
      .select()
      .single();

    if (profileError) throw profileError;

    return { success: true, user: authData.user, profile };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function registerSponsor(email, password, userData) {
  try {
    // Create auth user
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email,
      password,
    });

    if (authError) throw authError;

    // Create sponsor profile
    const { data: profile, error: profileError } = await supabase
      .from('sponsors')
      .insert([{
        user_id: authData.user.id,
        ...userData,
      }])
      .select()
      .single();

    if (profileError) throw profileError;

    return { success: true, user: authData.user, profile };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// SESSION LISTENER
// ============================================

export function onAuthStateChange(callback) {
  return supabase.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
}
