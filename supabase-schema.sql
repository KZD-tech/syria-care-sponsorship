-- Syria Care Sponsorship System Database Schema
-- FIXED: Correct table creation order (sponsors before orphans)

-- Enable Row Level Security on all tables
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- ============================================
-- TABLE: sponsors (Penaja) - CREATE FIRST
-- ============================================
CREATE TABLE IF NOT EXISTS sponsors (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) UNIQUE,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  ic_number TEXT,
  address TEXT,
  occupation TEXT,
  monthly_amount DECIMAL(10,2),
  payment_method TEXT CHECK (payment_method IN ('bank_transfer', 'credit_card', 'duitnow', 'other')),
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  joined_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- TABLE: orphans (Anak Yatim) - AFTER sponsors
-- ============================================
CREATE TABLE IF NOT EXISTS orphans (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  age INTEGER,
  gender TEXT CHECK (gender IN ('Lelaki', 'Perempuan')),
  location TEXT,
  school TEXT,
  grade TEXT,
  photo_url TEXT,
  bio TEXT,
  needs TEXT[],
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'graduated')),
  sponsor_id UUID REFERENCES sponsors(id),
  sponsorship_start DATE,
  sponsorship_end DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

-- ============================================
-- TABLE: staff (Team Syria Care)
-- ============================================
CREATE TABLE IF NOT EXISTS staff (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) UNIQUE,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT,
  role TEXT DEFAULT 'staff' CHECK (role IN ('admin', 'staff', 'viewer')),
  department TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  joined_date DATE DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- TABLE: payments (Bayaran Bulanan)
-- ============================================
CREATE TABLE IF NOT EXISTS payments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  sponsor_id UUID REFERENCES sponsors(id) NOT NULL,
  orphan_id UUID REFERENCES orphans(id),
  amount DECIMAL(10,2) NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  year INTEGER NOT NULL,
  payment_date DATE,
  payment_method TEXT,
  reference_number TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue', 'cancelled')),
  receipt_url TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(sponsor_id, orphan_id, month, year)
);

-- ============================================
-- TABLE: consents (Surat Persetujuan)
-- ============================================
CREATE TABLE IF NOT EXISTS consents (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  orphan_id UUID REFERENCES orphans(id) NOT NULL,
  sponsor_id UUID REFERENCES sponsors(id) NOT NULL,
  consent_type TEXT CHECK (consent_type IN ('sponsorship', 'photo_usage', 'data_sharing')),
  document_url TEXT,
  signed_at TIMESTAMPTZ,
  signature_data TEXT,
  ip_address TEXT,
  user_agent TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'signed', 'expired', 'revoked')),
  expiry_date DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- TABLE: development_reports (Laporan Perkembangan)
-- ============================================
CREATE TABLE IF NOT EXISTS development_reports (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  orphan_id UUID REFERENCES orphans(id) NOT NULL,
  title TEXT NOT NULL,
  content TEXT,
  academic_progress TEXT,
  health_status TEXT,
  activities TEXT[],
  photos TEXT[],
  report_date DATE DEFAULT CURRENT_DATE,
  quarter INTEGER CHECK (quarter BETWEEN 1 AND 4),
  year INTEGER,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- TABLE: sponsorship_history (Sejarah Tajaan)
-- ============================================
CREATE TABLE IF NOT EXISTS sponsorship_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  orphan_id UUID REFERENCES orphans(id) NOT NULL,
  sponsor_id UUID REFERENCES sponsors(id) NOT NULL,
  action TEXT CHECK (action IN ('assigned', 'renewed', 'ended', 'transferred')),
  previous_sponsor_id UUID REFERENCES sponsors(id),
  notes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- INDEXES for performance
-- ============================================
CREATE INDEX idx_orphans_sponsor ON orphans(sponsor_id);
CREATE INDEX idx_orphans_status ON orphans(status);
CREATE INDEX idx_payments_sponsor ON payments(sponsor_id);
CREATE INDEX idx_payments_orphan ON payments(orphan_id);
CREATE INDEX idx_payments_status ON payments(status);
CREATE INDEX idx_payments_month_year ON payments(month, year);
CREATE INDEX idx_consents_orphan ON consents(orphan_id);
CREATE INDEX idx_consents_sponsor ON consents(sponsor_id);
CREATE INDEX idx_reports_orphan ON development_reports(orphan_id);
CREATE INDEX idx_history_orphan ON sponsorship_history(orphan_id);
CREATE INDEX idx_history_sponsor ON sponsorship_history(sponsor_id);

-- ============================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================

-- Enable RLS on all tables
ALTER TABLE orphans ENABLE ROW LEVEL SECURITY;
ALTER TABLE sponsors ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE development_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE sponsorship_history ENABLE ROW LEVEL SECURITY;

-- Admin can do everything
CREATE POLICY "Admins have full access to orphans" ON orphans
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

CREATE POLICY "Admins have full access to sponsors" ON sponsors
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

CREATE POLICY "Admins have full access to staff" ON staff
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

CREATE POLICY "Admins have full access to payments" ON payments
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

CREATE POLICY "Admins have full access to consents" ON consents
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

CREATE POLICY "Admins have full access to reports" ON development_reports
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

CREATE POLICY "Admins have full access to history" ON sponsorship_history
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

-- Staff can read and update (not delete)
CREATE POLICY "Staff can read orphans" ON orphans
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can update orphans" ON orphans
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can read sponsors" ON sponsors
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can read payments" ON payments
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can insert payments" ON payments
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can update payments" ON payments
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can read reports" ON development_reports
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can insert reports" ON development_reports
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can update reports" ON development_reports
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

-- Sponsors can only see their own data
CREATE POLICY "Sponsors can view own profile" ON sponsors
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Sponsors can update own profile" ON sponsors
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Sponsors can view sponsored orphans" ON orphans
  FOR SELECT USING (
    sponsor_id IN (SELECT id FROM sponsors WHERE user_id = auth.uid())
  );

CREATE POLICY "Sponsors can view own payments" ON payments
  FOR SELECT USING (
    sponsor_id IN (SELECT id FROM sponsors WHERE user_id = auth.uid())
  );

CREATE POLICY "Sponsors can view own consents" ON consents
  FOR SELECT USING (
    sponsor_id IN (SELECT id FROM sponsors WHERE user_id = auth.uid())
  );

CREATE POLICY "Sponsors can view reports of sponsored orphans" ON development_reports
  FOR SELECT USING (
    orphan_id IN (
      SELECT id FROM orphans WHERE sponsor_id IN (
        SELECT id FROM sponsors WHERE user_id = auth.uid()
      )
    )
  );

-- ============================================
-- FUNCTIONS & TRIGGERS
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply trigger to all tables with updated_at
CREATE TRIGGER update_orphans_updated_at BEFORE UPDATE ON orphans
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sponsors_updated_at BEFORE UPDATE ON sponsors
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON staff
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_consents_updated_at BEFORE UPDATE ON consents
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_reports_updated_at BEFORE UPDATE ON development_reports
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to check payment status and update
CREATE OR REPLACE FUNCTION check_payment_status()
RETURNS TRIGGER AS $$
BEGIN
  -- Auto-mark as overdue if payment_date is null and month has passed
  IF NEW.payment_date IS NULL AND NEW.status = 'pending' THEN
    IF (NEW.year < EXTRACT(YEAR FROM CURRENT_DATE)) OR
       (NEW.year = EXTRACT(YEAR FROM CURRENT_DATE) AND NEW.month < EXTRACT(MONTH FROM CURRENT_DATE)) THEN
      NEW.status = 'overdue';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER check_payment_status_trigger BEFORE INSERT OR UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION check_payment_status();

-- ============================================
-- STORAGE BUCKETS (for photos and documents)
-- ============================================

-- Create storage buckets
INSERT INTO storage.buckets (id, name, public) VALUES
  ('orphan-photos', 'orphan-photos', false),
  ('consent-documents', 'consent-documents', false),
  ('report-attachments', 'report-attachments', false)
ON CONFLICT DO NOTHING;

-- Storage policies
CREATE POLICY "Admin can manage all files" ON storage.objects
  FOR ALL USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role = 'admin')
  );

CREATE POLICY "Staff can upload files" ON storage.objects
  FOR INSERT WITH CHECK (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

CREATE POLICY "Staff can view files" ON storage.objects
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM staff WHERE staff.user_id = auth.uid() AND staff.role IN ('admin', 'staff'))
  );

-- ============================================
-- INITIAL ADMIN USER (run after first signup)
-- ============================================
-- INSERT INTO staff (user_id, name, email, role, department)
-- VALUES ('your-auth-user-id', 'Admin Syria Care', 'admin@syriacare.org', 'admin', 'Management');
