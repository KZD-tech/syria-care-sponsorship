# Pindah projek Supabase ke akaun baharu

Panduan ini memindahkan pangkalan data, pengguna log masuk dan fail Storage daripada projek lama ke projek baharu (contoh: akaun Syria Care).

**Jangan bina pangkalan data baharu dengan menjalankan fail `supabase/migrations/` dari awal.** `0001_core_schema.sql` tidak menggambarkan skema sebenar (lihat `supabase/README.md`). Guna dump dan restore.

Kunci dan kata laluan dimasukkan **sendiri oleh anda** dalam terminal atau Vercel. Jangan hantar dalam chat, emel atau commit.

## 0. Sebelum mula
- Pasang [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) dan `psql` (PostgreSQL client), dan Node 20 atau lebih baru.
- Cipta projek baharu (disyorkan wilayah **Singapore, ap-southeast-1**). Simpan kata laluan pangkalan data.
- Tetapkan jeda masa: jangan masukkan data baharu (bayaran, penaja) semasa pindahan. Beritahu staf.
- Dapatkan dua rentetan sambungan (Supabase, **Connect**, pilih **Session pooler** supaya ia berfungsi pada rangkaian tanpa IPv6):

```bash
export OLD_DB_URL='postgresql://postgres.<ref-lama>:<KATA-LALUAN-LAMA>@aws-0-ap-southeast-2.pooler.supabase.com:5432/postgres'
export NEW_DB_URL='postgresql://postgres.<ref-baharu>:<KATA-LALUAN-BAHARU>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres'
```

## 1. Dump projek lama

```bash
supabase db dump --db-url "$OLD_DB_URL" -f roles.sql --role-only
supabase db dump --db-url "$OLD_DB_URL" -f schema.sql
supabase db dump --db-url "$OLD_DB_URL" -f data.sql --use-copy --data-only
supabase db dump --db-url "$OLD_DB_URL" -f auth-data.sql --use-copy --data-only --schema auth
supabase db dump --db-url "$OLD_DB_URL" -f storage-data.sql --use-copy --data-only --schema storage
```

`auth-data.sql` mengandungi pengguna dan cincangan kata laluan, jadi **penaja dan staf tidak perlu tetapkan kata laluan semula**. `storage-data.sql` mengandungi senarai bucket dan fail (bukan kandungan fail). Simpan semua fail ini dengan selamat dan padam selepas pindahan.

## 2. Restore ke projek baharu

```bash
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file roles.sql --file schema.sql \
  --command 'SET session_replication_role = replica' \
  --file data.sql --file auth-data.sql --file storage-data.sql \
  --dbname "$NEW_DB_URL"
```

Jika ada ralat tentang objek yang sudah wujud dalam skema `auth` atau `storage` (projek baharu sudah mempunyainya), keluarkan baris `CREATE` yang berkenaan atau jalankan `auth-data.sql` dan `storage-data.sql` secara berasingan selepas langkah ini. Beritahu saya mesej ralat dan saya bantu.

Dasar (policy) pada `storage.objects` ialah sebahagian skema `storage`, jadi ia mungkin tidak ikut dipindahkan. Semak dan jika tiada, jalankan semula bahagian Storage dalam `0004_security_performance.sql`, `0007_report_photo_limits.sql` dan `0008_payment_proofs.sql` pada projek baharu.

## 3. Salin fail Storage

```bash
OLD_URL='https://<ref-lama>.supabase.co' OLD_SERVICE_KEY='...' \
NEW_URL='https://<ref-baharu>.supabase.co' NEW_SERVICE_KEY='...' \
node scripts/copy-storage.mjs
```

Kunci `service_role` ada di Supabase, **Project Settings, API Keys**. Skrip menyalin bucket `payment-proofs` dan `report-attachments` dengan laluan yang sama. Ia boleh dijalankan semula tanpa menggandakan fail.

## 4. Tetapan Authentication di projek baharu
Authentication, **URL Configuration**:
- Site URL: alamat laman (contoh `https://<domain-anda>`).
- Redirect URLs: `https://<domain-anda>/tetapkan-kata-laluan` dan alamat laman.

Authentication, **SMTP Settings**: tetapkan Resend (jika digunakan untuk emel Auth).
Authentication, **Email Templates**: tampal templat daripada `supabase/email-templates/invite.html` dan `recovery.html`.
Authentication, **Sign In / Providers**: hidupkan Email dan matikan pendaftaran sendiri ("Allow new users to sign up").
Authentication, **Password Security**: hidupkan "Prevent use of leaked passwords" jika tersedia dalam pelan.

## 5. Sambung Vercel ke projek baharu
Di Vercel, Settings, Environment Variables, kemas kini (kemudian **Redeploy**):
- `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (jenis Sensitive)
- `SUPABASE_URL` dan `SUPABASE_ANON_KEY` jika ditetapkan

Kunci ada di Supabase, Project Settings, API Keys. Fungsi Edge Supabase tidak perlu dipindahkan kerana semua fungsi berjalan di Vercel.

## 6. Semak
Selepas deploy:
1. Log masuk admin (kod OTP dihantar ke emel). Jika terkunci, di SQL Editor projek baharu jalankan `update public.otp_config set enforced = false;`.
2. Bilangan baris jadual utama (`orphans`, `sponsors`, `payments`, `staff_profiles`, `online_payments`, `direct_debits`) sama dengan projek lama.
3. Buka satu bukti bayaran dan satu gambar laporan (menguji Storage).
4. Jemput satu penaja ujian dan pastikan emel sampai.
5. Cuba satu bayaran FPX kecil dan pendaftaran Direct Debit.
6. Minta saya semak dasar RLS, fungsi dan amaran keselamatan projek baharu melalui penyambung Supabase.

## 7. Selepas yakin
- Jeda projek lama (Supabase, Settings, General, Pause) dan simpan dump selama sebulan, kemudian padam.
- Bayarcash: URL callback ialah alamat Vercel dan tidak berubah jika domain sama.
- Pautan lama yang sudah dihantar (`/bayar/...`, `/sambung/...`, `/tandatangan/...`) terus berfungsi kerana jadual tokennya ikut dipindahkan, selagi alamat laman kekal sama.
