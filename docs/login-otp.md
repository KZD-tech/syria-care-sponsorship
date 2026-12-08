# OTP emel semasa log masuk

Selepas emel + kata laluan, pengguna (staf dan penaja) memasukkan kod 6 digit yang dihantar ke emel akaun melalui Resend.

## Cara ia dikuatkuasakan
Bukan sekadar skrin. Apabila `otp_config.enforced = true`, pangkalan data menganggap sesi yang belum sahkan kod sebagai "tiada sesiapa": `staff_role()` memulangkan null dan baris penaja sendiri tidak kelihatan (semua polisi RLS, RPC dan polisi storan guna `otp_uid()`, migrasi `0022_login_otp.sql`). Kod disahkan oleh fungsi `login-otp` (Vercel `/api/login-otp`) yang menanda `session_id` JWT itu dalam `otp_sessions`. Log masuk baharu = sesi baharu = kod baharu. Muat semula halaman atau token diperbaharui tidak meminta kod lagi.

Kod: 6 digit, disimpan sebagai hash, sah 10 minit, sekali guna, 5 percubaan salah, maksimum 5 emel sejam bagi setiap akaun.

## Mengaktifkan
Prasyarat di Vercel: `RESEND_API_KEY`, `EMAIL_FROM` (dan pilihan `OTP_SECRET`, rentetan rawak panjang), kemudian redeploy dengan kod ini. Uji emel dahulu (jemput staf ujian atau "Lupa kata laluan"). Kemudian jalankan di Supabase SQL Editor:

```sql
update public.otp_config set enforced = true;
```

Untuk mematikan segera (contoh Resend bermasalah dan semua terkunci):

```sql
update public.otp_config set enforced = false;
```

Selagi `enforced = false`, tiada siapa diminta kod dan tiada apa berubah.

## Nota
- Pautan jemputan / set semula kata laluan: selepas menetapkan kata laluan, pengguna diminta kod sekali.
- Emel OTP wajib melalui Resend; tanpa `RESEND_API_KEY` fungsi membalas ralat dan pengguna tidak boleh masuk apabila OTP dikuatkuasakan.
- Kod disahkan hanya untuk sesi semasa; jangan dedahkan `SUPABASE_SERVICE_ROLE_KEY` kerana ia digunakan sebagai pepper jika `OTP_SECRET` tiada (menukar kunci itu membatalkan kod yang belum digunakan sahaja).
