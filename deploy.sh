#!/bin/bash

# Syria Care Sponsorship - Vercel Deployment Script
# Run this after completing Vercel login

echo "🚀 Syria Care Sponsorship - Vercel Deployment"
echo "=============================================="
echo ""

# Check if logged in
if ! vercel whoami &>/dev/null; then
    echo "❌ Not logged in to Vercel"
    echo "Please run: vercel login"
    echo "Then visit the URL shown and authorize"
    exit 1
fi

echo "✅ Logged in to Vercel"
echo ""

# Set environment variables
echo "📝 Setting environment variables..."

vercel env add VITE_SUPABASE_URL production <<< "https://wbgcclrhocrgmwumkqgs.supabase.co"
vercel env add VITE_SUPABASE_ANON_KEY production <<< "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndiZ2NjbHJob2NyZ213dW1rcWdzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTQ4OTYwNDEsImV4cCI6MjExMDQ3MjA0MX0.65JGZ1wd-DsCuikXyO4j-HBxuo4yHiKxs24rC1y0e7s"
vercel env add VITE_APP_NAME production <<< "Syria Care Sponsorship"
vercel env add VITE_APP_URL production <<< "https://syria-care-sponsorship.vercel.app"

echo "✅ Environment variables set"
echo ""

# Deploy to production
echo "🚀 Deploying to production..."
vercel --prod --yes

echo ""
echo "✅ Deployment complete!"
echo ""
echo "Next steps:"
echo "1. Run supabase-schema.sql in Supabase SQL Editor"
echo "2. Create first admin user"
echo "3. Test the deployed app"
