# Syria Care Sponsorship System - Setup Guide

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm or yarn
- Supabase account (https://supabase.com)
- Vercel account (https://vercel.com)
- GitHub account

---

## 📦 Supabase Setup

### 1. Create New Project
1. Go to https://supabase.com/dashboard
2. Click "New Project"
3. Fill in:
   - **Name:** syria-care-sponsorship
   - **Database Password:** (generate strong password)
   - **Region:** Southeast Asia (Singapore)
4. Wait for project to be ready (~2 minutes)

### 2. Get API Credentials
1. Go to **Project Settings** → **API**
2. Copy these values:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public** key → `VITE_SUPABASE_ANON_KEY`
   - **service_role** key (keep secret, for admin operations)

### 3. Run Database Schema
1. Go to **SQL Editor** in Supabase dashboard
2. Create new query
3. Copy entire contents of `supabase-schema.sql`
4. Paste and click **Run**
5. Verify tables created in **Table Editor**

### 4. Setup Authentication
1. Go to **Authentication** → **Providers**
2. Enable **Email** provider
3. Configure email templates (optional):
   - Confirmation email
   - Password reset
   - Magic link

### 5. Setup Storage Buckets
1. Go to **Storage**
2. Verify buckets created:
   - `orphan-photos`
   - `consent-documents`
   - `report-attachments`
3. Set permissions (RLS policies already in schema)

### 6. Create First Admin User
```sql
-- After signing up through your app, run this in SQL Editor:
INSERT INTO staff (user_id, name, email, role, department)
VALUES (
  'paste-auth-user-id-here',
  'Admin Syria Care',
  'admin@syriacare.org',
  'admin',
  'Management'
);
```

---

## 🌐 Vercel Deployment

### 1. Install Vercel CLI
```bash
npm install -g vercel
```

### 2. Login to Vercel
```bash
vercel login
```

### 3. Deploy Project
```bash
cd /Users/im/syria-care-sponsorship
vercel
```

Follow prompts:
- **Set up and deploy?** Yes
- **Which scope?** Your account
- **Link to existing project?** No
- **Project name:** syria-care-sponsorship
- **Directory:** ./
- **Override settings?** No

### 4. Add Environment Variables
```bash
vercel env add VITE_SUPABASE_URL
# Paste your Supabase URL when prompted

vercel env add VITE_SUPABASE_ANON_KEY
# Paste your Supabase anon key when prompted
```

Or via Vercel Dashboard:
1. Go to your project → **Settings** → **Environment Variables**
2. Add:
   - `VITE_SUPABASE_URL` = your_supabase_url
   - `VITE_SUPABASE_ANON_KEY` = your_supabase_anon_key
3. Select environments: Production, Preview, Development

### 5. Redeploy with Environment Variables
```bash
vercel --prod
```

---

## 🔧 Local Development

### 1. Clone Repository
```bash
git clone https://github.com/KZD-tech/syria-care-sponsorship.git
cd syria-care-sponsorship
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Setup Environment Variables
```bash
cp .env.example .env
```

Edit `.env`:
```env
VITE_SUPABASE_URL=https://xxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGc...
VITE_APP_NAME=Syria Care Sponsorship
VITE_APP_URL=http://localhost:5173
```

### 4. Run Development Server
```bash
npm run dev
```

Open http://localhost:5173

### 5. Run Tests
```bash
npm exec -- vitest run
```

### 6. Build for Production
```bash
npm run build
```

---

## 📁 Project Structure

```
syria-care-sponsorship/
├── src/
│   ├── supabaseClient.js    # Supabase configuration
│   ├── auth.js              # Authentication functions
│   ├── db.js                # Database operations
│   ├── App.jsx              # Main app component
│   ├── LoginPage.jsx        # Login interface
│   └── ...
├── public/
│   └── syria-care-logo.png
├── supabase-schema.sql      # Database schema
├── vercel.json              # Vercel configuration
├── .env.example             # Environment template
└── package.json
```

---

## 🔐 Security Notes

### Row Level Security (RLS)
- ✅ Enabled on all tables
- ✅ Admin: Full access
- ✅ Staff: Read/Update (no delete)
- ✅ Sponsor: Own data only

### Storage Security
- ✅ Private buckets
- ✅ RLS policies enforced
- ✅ Signed URLs for temporary access

### Authentication
- ✅ Email/password auth
- ✅ Secure session management
- ✅ Password reset flow
- ✅ Role-based access control

---

## 🎯 Next Steps

### Immediate
- [ ] Setup Supabase project
- [ ] Run database schema
- [ ] Deploy to Vercel
- [ ] Add environment variables
- [ ] Create first admin user
- [ ] Test authentication flow

### Short-term
- [ ] Migrate prototype data to Supabase
- [ ] Update all components to use real data
- [ ] Implement file upload for photos
- [ ] Setup email notifications (Resend)
- [ ] Add consent PDF generation

### Long-term
- [ ] Payment gateway integration
- [ ] SMS reminders
- [ ] Mobile app (React Native)
- [ ] Advanced reporting dashboard
- [ ] Multi-language support

---

## 🆘 Troubleshooting

### Supabase Connection Error
```
Error: Missing Supabase environment variables
```
**Solution:** Check `.env` file exists and has correct values

### RLS Policy Error
```
Error: new row violates row-level security policy
```
**Solution:** Verify user has correct role in `staff` or `sponsors` table

### Vercel Build Error
```
Error: Cannot find module '@supabase/supabase-js'
```
**Solution:** Run `npm install` and redeploy

### Storage Upload Error
```
Error: The resource was not found
```
**Solution:** Verify storage buckets created in Supabase dashboard

---

## 📞 Support

For issues or questions:
- **GitHub Issues:** https://github.com/KZD-tech/syria-care-sponsorship/issues
- **Email:** admin@syriacare.org

---

## 📄 License

Private - Syria Care Organization
