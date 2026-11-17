import { supabase, TABLES } from './supabaseClient';

// ============================================
// ORPHANS OPERATIONS
// ============================================

export async function getOrphans(filters = {}) {
  try {
    let query = supabase.from(TABLES.ORPHANS).select(`
      *,
      sponsor:sponsors(id, name, email)
    `);

    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.sponsor_id) {
      query = query.eq('sponsor_id', filters.sponsor_id);
    }
    if (filters.search) {
      query = query.or(`name.ilike.%${filters.search}%,location.ilike.%${filters.search}%`);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function getOrphanById(id) {
  try {
    const { data, error } = await supabase
      .from(TABLES.ORPHANS)
      .select(`
        *,
        sponsor:sponsors(id, name, email, phone),
        reports:development_reports(*),
        consents:consents(*)
      `)
      .eq('id', id)
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function createOrphan(orphanData) {
  try {
    const { data, error } = await supabase
      .from(TABLES.ORPHANS)
      .insert([orphanData])
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function updateOrphan(id, updates) {
  try {
    const { data, error } = await supabase
      .from(TABLES.ORPHANS)
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function deleteOrphan(id) {
  try {
    const { error } = await supabase
      .from(TABLES.ORPHANS)
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// SPONSORS OPERATIONS
// ============================================

export async function getSponsors(filters = {}) {
  try {
    let query = supabase.from(TABLES.SPONSORS).select(`
      *,
      sponsored_orphans:orphans(id, name, age, status)
    `);

    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.search) {
      query = query.or(`name.ilike.%${filters.search}%,email.ilike.%${filters.search}%`);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function getSponsorById(id) {
  try {
    const { data, error } = await supabase
      .from(TABLES.SPONSORS)
      .select(`
        *,
        sponsored_orphans:orphans(*),
        payments:payments(*)
      `)
      .eq('id', id)
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function createSponsor(sponsorData) {
  try {
    const { data, error } = await supabase
      .from(TABLES.SPONSORS)
      .insert([sponsorData])
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function updateSponsor(id, updates) {
  try {
    const { data, error } = await supabase
      .from(TABLES.SPONSORS)
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// PAYMENTS OPERATIONS
// ============================================

export async function getPayments(filters = {}) {
  try {
    let query = supabase.from(TABLES.PAYMENTS).select(`
      *,
      sponsor:sponsors(id, name, email),
      orphan:orphans(id, name)
    `);

    if (filters.sponsor_id) {
      query = query.eq('sponsor_id', filters.sponsor_id);
    }
    if (filters.orphan_id) {
      query = query.eq('orphan_id', filters.orphan_id);
    }
    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.month && filters.year) {
      query = query.eq('month', filters.month).eq('year', filters.year);
    }

    const { data, error } = await query.order('year', { ascending: false }).order('month', { ascending: false });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function createPayment(paymentData) {
  try {
    const { data, error } = await supabase
      .from(TABLES.PAYMENTS)
      .insert([paymentData])
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function updatePayment(id, updates) {
  try {
    const { data, error } = await supabase
      .from(TABLES.PAYMENTS)
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function getPaymentSummary(year, month) {
  try {
    const { data, error } = await supabase
      .from(TABLES.PAYMENTS)
      .select('status, amount')
      .eq('year', year)
      .eq('month', month);

    if (error) throw error;

    const summary = {
      total: data.length,
      paid: data.filter(p => p.status === 'paid').length,
      pending: data.filter(p => p.status === 'pending').length,
      overdue: data.filter(p => p.status === 'overdue').length,
      totalAmount: data.reduce((sum, p) => sum + parseFloat(p.amount), 0),
      paidAmount: data.filter(p => p.status === 'paid').reduce((sum, p) => sum + parseFloat(p.amount), 0),
    };

    return { success: true, data: summary };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// DEVELOPMENT REPORTS OPERATIONS
// ============================================

export async function getReports(orphanId) {
  try {
    const { data, error } = await supabase
      .from(TABLES.UPDATES)
      .select('*')
      .eq('orphan_id', orphanId)
      .order('report_date', { ascending: false });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function createReport(reportData) {
  try {
    const { data, error } = await supabase
      .from(TABLES.UPDATES)
      .insert([reportData])
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// CONSENTS OPERATIONS
// ============================================

export async function getConsents(filters = {}) {
  try {
    let query = supabase.from(TABLES.CONSENTS).select(`
      *,
      orphan:orphans(id, name),
      sponsor:sponsors(id, name, email)
    `);

    if (filters.orphan_id) {
      query = query.eq('orphan_id', filters.orphan_id);
    }
    if (filters.sponsor_id) {
      query = query.eq('sponsor_id', filters.sponsor_id);
    }
    if (filters.status) {
      query = query.eq('status', filters.status);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function createConsent(consentData) {
  try {
    const { data, error } = await supabase
      .from(TABLES.CONSENTS)
      .insert([consentData])
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function updateConsent(id, updates) {
  try {
    const { data, error } = await supabase
      .from(TABLES.CONSENTS)
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// STAFF OPERATIONS
// ============================================

export async function getStaff() {
  try {
    const { data, error } = await supabase
      .from(TABLES.STAFF)
      .select('*')
      .order('created_at', { ascending: false });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function updateStaff(id, updates) {
  try {
    const { data, error } = await supabase
      .from(TABLES.STAFF)
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

// ============================================
// FILE UPLOAD OPERATIONS
// ============================================

export async function uploadFile(bucket, path, file) {
  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
      });

    if (error) throw error;
    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function getFileUrl(bucket, path) {
  try {
    const { data } = supabase.storage
      .from(bucket)
      .getPublicUrl(path);

    return { success: true, url: data.publicUrl };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

export async function deleteFile(bucket, path) {
  try {
    const { error } = await supabase.storage
      .from(bucket)
      .remove([path]);

    if (error) throw error;
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}
